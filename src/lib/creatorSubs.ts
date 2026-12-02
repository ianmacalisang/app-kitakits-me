import type { Payload } from 'payload'

import type { CreatorSubscription } from '@/payload-types'

// Platform's share of each creator-subscription payment, applied to the
// amount left after app-store fees — surfaced on the Creator Hub so the
// split is transparent rather than implied.
export const PLATFORM_FEE_PERCENT = 20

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
