import { sql } from '@payloadcms/db-postgres'
import { unstable_cache } from 'next/cache'
import type { Payload, Where } from 'payload'

import type { CreatorSubscription, User } from '@/payload-types'

import { drizzleOf } from './db'
import { getPayloadClient } from './payload'

// Platform's share of each creator-subscription payment, applied to the
// amount left after app-store fees — surfaced on the Creator Hub so the
// split is transparent rather than implied.
export const PLATFORM_FEE_PERCENT = 1.5

// Monthly payout cadence — estimate lands on the 1st of the following month
// (or next month's 1st when called near period end). Used for the "next
// payout" card; the actual run is still admin-initiated.
export const nextPayoutDate = (now = new Date()): Date =>
  new Date(now.getFullYear(), now.getMonth() + 1, 1)

const relId = (value: unknown): number | null => {
  if (typeof value === 'number') return value
  if (typeof value === 'object' && value !== null) {
    const id = Number((value as { id: number | string }).id)
    return Number.isInteger(id) ? id : null
  }
  return null
}

// Does the viewer hold a paid-through subscription to this creator?
export const isSubscribedToCreator = async (
  payload: Payload,
  subscriberId: number,
  creatorId: number,
): Promise<boolean> => {
  const rel = await payload.count({
    collection: 'creator-subscriptions',
    where: {
      and: [
        { subscriber: { equals: subscriberId } },
        { creator: { equals: creatorId } },
        { status: { in: ['active', 'canceled', 'past_due'] } },
        { expiresAt: { greater_than: new Date().toISOString() } },
      ],
    },
  })
  return rel.totalDocs > 0
}

export interface CreatorEarnings {
  activeSubscribers: number
  grossMonthly: number
  netMonthly: number
}

// Monthly recurring figures for the creator dashboard — gross is what fans
// pay, net applies the platform fee to it. (Store fees come off the top
// before either figure in reality; the hub copy explains the split.)
export const creatorEarnings = async (
  payload: Payload,
  creatorId: number,
): Promise<CreatorEarnings> => {
  const subs = await payload.find({
    collection: 'creator-subscriptions',
    where: {
      and: [
        { creator: { equals: creatorId } },
        { status: { in: ['active', 'canceled'] } },
        { expiresAt: { greater_than: new Date().toISOString() } },
      ],
    },
    limit: 2000,
    depth: 0,
    pagination: false,
  })
  const grossMonthly = subs.docs.reduce(
    (sum: number, sub: CreatorSubscription) => sum + (sub.pricePoint ?? 0),
    0,
  )
  return {
    activeSubscribers: subs.totalDocs,
    grossMonthly,
    netMonthly: Math.round(grossMonthly * (1 - PLATFORM_FEE_PERCENT / 100) * 100) / 100,
  }
}

// Fan ids currently subscribed to a creator — the live-push audience for
// subscriber-only posts (followers who haven't paid shouldn't get the ping).
export const subscriberFanIds = async (
  payload: Payload,
  creatorId: number,
): Promise<number[]> => {
  const subs = await payload.find({
    collection: 'creator-subscriptions',
    where: {
      and: [
        { creator: { equals: creatorId } },
        { status: { in: ['active', 'canceled', 'past_due'] } },
        { expiresAt: { greater_than: new Date().toISOString() } },
      ],
    },
    limit: 2000,
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  return subs.docs
    .map((sub) => relId(sub.subscriber))
    .filter((id): id is number => id !== null)
}

// Fan billing records for the dashboard's Billing tab — every sub row the
// creator has (including ended ones), newest first. One row per subscriber
// since renewals update in place, so this is billing state per fan rather
// than a transaction ledger.
export const creatorBillingHistory = async (
  payload: Payload,
  creatorId: number,
  limit = 50,
) => {
  const subs = await payload.find({
    collection: 'creator-subscriptions',
    where: { creator: { equals: creatorId } },
    sort: '-createdAt',
    limit,
    depth: 1,
    pagination: false,
  })
  return subs.docs
    .map((sub: CreatorSubscription) => {
      const subscriber = sub.subscriber
      const id = relId(subscriber)
      if (id === null || typeof subscriber !== 'object') return null
      return {
        id: sub.id,
        subscriberId: id,
        name: subscriber.name,
        username: subscriber.username,
        pricePoint: sub.pricePoint,
        status: sub.status,
        since: sub.createdAt,
        expiresAt: sub.expiresAt,
        source: sub.source,
      }
    })
    .filter((s): s is NonNullable<typeof s> => s !== null)
}

// Rows for the creator dashboard's payout-history table.
export const creatorPayoutHistory = async (payload: Payload, creatorId: number) => {
  const payouts = await payload.find({
    collection: 'creator-payouts',
    where: { creator: { equals: creatorId } },
    sort: '-periodEnd',
    limit: 24,
    depth: 0,
    pagination: false,
  })
  return payouts.docs
}

// Count of posts a creator has gated behind subscriptions — rendered on the
// locked gate as "N subscriber-only kwento" for non-subscribers. Runs with
// overrideAccess so the count itself is the only thing that leaks.
export const lockedPostCount = async (payload: Payload, creatorId: number): Promise<number> => {
  const posts = await payload.count({
    collection: 'posts',
    where: {
      and: [{ author: { equals: creatorId } }, { visibility: { equals: 'subscribers' } }],
    },
    overrideAccess: true,
  })
  return posts.totalDocs
}

// Posting cadence of subscriber-only posts — feeds the dashboard's insights
// ("you haven't posted for subscribers in a while").
export const lockedPostActivity = async (
  payload: Payload,
  creatorId: number,
): Promise<{ last30d: number; lastAt: string | null }> => {
  const base: Where[] = [
    { author: { equals: creatorId } },
    { visibility: { equals: 'subscribers' } },
  ]
  const [recent, latest] = await Promise.all([
    payload.count({
      collection: 'posts',
      where: {
        and: [
          ...base,
          { createdAt: { greater_than: new Date(Date.now() - 30 * DAY_MS).toISOString() } },
        ],
      },
      overrideAccess: true,
    }),
    payload.find({
      collection: 'posts',
      where: { and: base },
      sort: '-createdAt',
      limit: 1,
      depth: 0,
      pagination: false,
      select: { createdAt: true },
      overrideAccess: true,
    }),
  ])
  return { last30d: recent.totalDocs, lastAt: latest.docs[0]?.createdAt ?? null }
}

// Recent subscribers for the creator dashboard — id + username only.
export const recentSubscribers = async (payload: Payload, creatorId: number, limit = 10) => {
  const subs = await payload.find({
    collection: 'creator-subscriptions',
    where: {
      and: [
        { creator: { equals: creatorId } },
        { status: { in: ['active', 'canceled', 'past_due'] } },
        { expiresAt: { greater_than: new Date().toISOString() } },
      ],
    },
    sort: '-createdAt',
    limit,
    depth: 1,
    pagination: false,
  })
  return subs.docs
    .map((sub: CreatorSubscription) => {
      const subscriber = sub.subscriber
      const id = relId(subscriber)
      if (id === null || typeof subscriber !== 'object') return null
      return {
        id,
        name: subscriber.name,
        username: subscriber.username,
        expiresAt: sub.expiresAt,
        status: sub.status,
      }
    })
    .filter((s): s is NonNullable<typeof s> => s !== null)
}

export interface PayoutDestination {
  method: 'gcash' | 'maya' | 'bank'
  accountName: string
  accountNumber: string
  bankName: string | null
  /** All fields a disbursement provider needs are present. */
  isComplete: boolean
}

// Structured payout destination off the user doc — the hub's readiness
// checklist and the payout-row snapshot both read through this.
export const payoutDestination = (
  user: Pick<User, 'creator'> | null | undefined,
): PayoutDestination | null => {
  const c = user?.creator
  if (!c) return null
  const method = c.payoutMethod
  if (method !== 'gcash' && method !== 'maya' && method !== 'bank') return null

  const accountName = c.payoutAccountName?.trim() ?? ''
  const accountNumber = c.payoutAccountNumber?.trim() ?? ''
  const bankName = method === 'bank' ? (c.payoutBankName ?? null) : null

  return {
    method,
    accountName,
    accountNumber,
    bankName,
    isComplete:
      Boolean(accountName) && Boolean(accountNumber) && (method !== 'bank' || Boolean(bankName)),
  }
}

export interface CreatorAnalytics {
  /** Granting subs created in the last 30 days. */
  newSubscribers30d: number
  /** Subs whose access window closed in the last 30 days. */
  churned30d: number
  /** New-sub counts per week, oldest → newest, for the growth chart. */
  weeklyNewSubs: number[]
  /** Subs whose access window closed in each week bucket (same buckets). */
  weeklyChurned: number[]
  /** Labels for the chart buckets — "Nov 3" style week starts. */
  weeklyLabels: string[]
  engagement: {
    likes: number
    comments: number
    saves: number
    shares: number
  }
  audience: {
    followers: number
    profileViewers: number
    profileViews: number
  }
  /** Sum of payout rows marked paid. */
  lifetimePaid: number
  /** Sum of payout rows still pending or processing. */
  pendingPayout: number
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const GROWTH_WEEKS = 12

// Single aggregation pass for the dashboard — subs engagement/audience/
// payout figures in one call so the page's Promise.all stays flat.
export const creatorAnalytics = async (
  payload: Payload,
  creatorId: number,
): Promise<CreatorAnalytics> => {
  const now = Date.now()
  const thirtyDaysAgo = now - 30 * DAY_MS

  const [subs, payouts, engagement, audience] = await Promise.all([
    payload.find({
      collection: 'creator-subscriptions',
      where: { creator: { equals: creatorId } },
      limit: 2000,
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'creator-payouts',
      where: { creator: { equals: creatorId } },
      limit: 200,
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
    creatorEngagement(payload, creatorId),
    creatorAudience(payload, creatorId),
  ])

  // Bucket every sub (any status — the chart tracks signups, not retention)
  // into GROWTH_WEEKS weekly windows ending this week.
  const weekStart = now - (GROWTH_WEEKS - 1) * WEEK_MS
  const weeklyNewSubs = new Array<number>(GROWTH_WEEKS).fill(0)
  const weeklyChurned = new Array<number>(GROWTH_WEEKS).fill(0)
  const weeklyLabels = new Array<string>(GROWTH_WEEKS).fill('')
  for (let i = 0; i < GROWTH_WEEKS; i++) {
    weeklyLabels[i] = new Date(weekStart + i * WEEK_MS).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    })
  }

  let newSubscribers30d = 0
  let churned30d = 0
  for (const sub of subs.docs) {
    const created = new Date(sub.createdAt).getTime()
    if (created >= weekStart) {
      weeklyNewSubs[Math.floor((created - weekStart) / WEEK_MS)] += 1
    }
    if (created >= thirtyDaysAgo) newSubscribers30d += 1
    const expires = new Date(sub.expiresAt).getTime()
    if (expires < now && expires >= thirtyDaysAgo) churned30d += 1
    if (expires < now && expires >= weekStart) {
      weeklyChurned[Math.floor((expires - weekStart) / WEEK_MS)] += 1
    }
  }

  let lifetimePaid = 0
  let pendingPayout = 0
  for (const payout of payouts.docs) {
    if (payout.status === 'paid' || (!payout.status && payout.paidAt)) {
      lifetimePaid += payout.amount
    } else if (payout.status === 'pending' || payout.status === 'processing') {
      pendingPayout += payout.amount
    }
  }

  return {
    newSubscribers30d,
    churned30d,
    weeklyNewSubs,
    weeklyChurned,
    weeklyLabels,
    engagement,
    audience,
    lifetimePaid,
    pendingPayout,
  }
}

export interface CreatorProgramStats {
  creators: number
  supporters: number
  totalPaidOut: number
}

// Platform-wide aggregates for the Creator Hub upsell's social-proof strip —
// counts only, no identities. Cached for an hour since it's marketing copy,
// not a live dashboard.
export const creatorProgramStats = unstable_cache(
  async (): Promise<CreatorProgramStats> => {
    const payload = await getPayloadClient()
    const nowIso = new Date().toISOString()
    const supporterWhere: Where[] = [
      { 'subscription.status': { in: ['active', 'canceled', 'past_due'] } },
      { 'subscription.expiresAt': { greater_than: nowIso } },
    ]
    const db = drizzleOf(payload)

    const [creators, supporters, totalPaidOut] = await Promise.all([
      payload.count({
        collection: 'users',
        where: { and: [...supporterWhere, { 'creator.enabled': { equals: true } }] },
        overrideAccess: true,
      }),
      payload.count({
        collection: 'users',
        where: { and: supporterWhere },
        overrideAccess: true,
      }),
      db
        ? (
            db.execute(sql`
              SELECT COALESCE(SUM(amount), 0)::float AS total
              FROM creator_payouts
              WHERE status = 'paid'
            `) as Promise<{ rows: { total: number }[] }>
          ).then((r) => r.rows[0]?.total ?? 0)
        : payload
            .find({
              collection: 'creator-payouts',
              where: { status: { equals: 'paid' } },
              limit: 5000,
              depth: 0,
              pagination: false,
              overrideAccess: true,
            })
            .then((r) => r.docs.reduce((sum, p) => sum + (p.amount ?? 0), 0)),
    ])

    return { creators: creators.totalDocs, supporters: supporters.totalDocs, totalPaidOut }
  },
  ['creator-program-stats'],
  { revalidate: 3600 },
)

// Total engagement across the creator's posts — denormalized counters summed
// in SQL so the dashboard doesn't hydrate hundreds of post docs.
export const creatorEngagement = async (
  payload: Payload,
  creatorId: number,
): Promise<CreatorAnalytics['engagement']> => {
  const empty = { likes: 0, comments: 0, saves: 0, shares: 0 }
  const db = drizzleOf(payload)
  if (db) {
    const result = (await db.execute(sql`
      SELECT
        COALESCE(SUM(like_count), 0)::int AS likes,
        COALESCE(SUM(comment_count), 0)::int AS comments,
        COALESCE(SUM(save_count), 0)::int AS saves,
        COALESCE(SUM(share_count), 0)::int AS shares
      FROM posts
      WHERE author_id = ${creatorId}
    `)) as { rows: { likes: number; comments: number; saves: number; shares: number }[] }
    return result.rows[0] ?? empty
  }

  const posts = await payload.find({
    collection: 'posts',
    where: { author: { equals: creatorId } },
    limit: 1000,
    depth: 0,
    pagination: false,
    select: { likeCount: true, commentCount: true, saveCount: true, shareCount: true },
    overrideAccess: true,
  })
  return posts.docs.reduce(
    (acc, post) => ({
      likes: acc.likes + (post.likeCount ?? 0),
      comments: acc.comments + (post.commentCount ?? 0),
      saves: acc.saves + (post.saveCount ?? 0),
      shares: acc.shares + (post.shareCount ?? 0),
    }),
    empty,
  )
}

// Follower count + profile-view totals — profile_views rows are per
// (viewer, viewed) pair, so row count is unique viewers and view_count the
// total; individual viewers are never exposed here, only aggregates.
export const creatorAudience = async (
  payload: Payload,
  creatorId: number,
): Promise<CreatorAnalytics['audience']> => {
  const db = drizzleOf(payload)
  const [followers, views] = await Promise.all([
    payload.count({
      collection: 'follows',
      where: { following: { equals: creatorId } },
      overrideAccess: true,
    }),
    db
      ? (db.execute(sql`
          SELECT COUNT(*)::int AS viewers, COALESCE(SUM(view_count), 0)::int AS views
          FROM profile_views
          WHERE viewed_id = ${creatorId}
        `) as Promise<{ rows: { viewers: number; views: number }[] }>)
      : Promise.resolve(null),
  ])

  if (views) {
    return {
      followers: followers.totalDocs,
      profileViewers: views.rows[0]?.viewers ?? 0,
      profileViews: views.rows[0]?.views ?? 0,
    }
  }

  const rows = await payload.find({
    collection: 'profile-views',
    where: { viewed: { equals: creatorId } },
    limit: 5000,
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  return {
    followers: followers.totalDocs,
    profileViewers: rows.totalDocs,
    profileViews: rows.docs.reduce((sum, row) => sum + (row.viewCount ?? 0), 0),
  }
}
