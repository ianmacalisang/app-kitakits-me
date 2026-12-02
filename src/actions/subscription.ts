'use server'

import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/lib/auth'
import { getPayloadClient } from '@/lib/payload'
import {
  CREATOR_PRICE_POINTS,
  isActiveSupporter,
  isCreator,
  type SubscriptionTier,
} from '@/lib/subscription'

export interface FormState {
  error?: string
  success?: boolean
}

// RevenueCat's server API is the source of truth a client can't forge — the
// app reports a purchase, we confirm it exists and is unexpired before
// crediting anything.
const RcSubscriptions = async (appUserId: string) => {
  const apiKey = process.env.REVENUECAT_API_KEY
  if (!apiKey) return null

  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${appUserId}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    cache: 'no-store',
  })
  if (!res.ok) return null

  const body = (await res.json()) as {
    subscriber?: {
      subscriptions?: Record<
        string,
        { expires_date?: string; billing_issues_detected_at?: string | null }
      >
      entitlements?: Record<string, { expires_date?: string }>
    }
  }
  return body.subscriber?.subscriptions ?? null
}

// A product is crediting when RC shows an unexpired expires_date.
const verifiedExpiry = (
  subscriptions: Record<string, { expires_date?: string }> | null,
  productId: string,
): string | null => {
  const expires = subscriptions?.[productId]?.expires_date
  if (!expires) return null
  const at = new Date(expires).getTime()
  return Number.isNaN(at) || at <= Date.now() ? null : new Date(at).toISOString()
}

// Called right after a successful platform-tier purchase in the native shell —
// the RC webhook also updates the row, but that round-trip is async and the
// UI needs the tier now.
export async function syncPlatformSubscription(productId: string): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const tier: SubscriptionTier = productId.startsWith('kitakits_alamat_')
    ? 'alamat'
    : productId.startsWith('kitakits_suki_')
      ? 'suki'
      : 'none'
  if (tier === 'none') return { error: 'Unknown product.' }

  const subscriptions = await RcSubscriptions(String(user.id))
  if (subscriptions === null) return { error: 'Purchases are not configured on the server.' }

  const expiresAt = verifiedExpiry(subscriptions, productId)
  if (!expiresAt) return { error: 'That purchase could not be verified.' }

  const payload = await getPayloadClient()
  const current = await payload.findByID({ collection: 'users', id: user.id, depth: 0 })
  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      subscription: {
        ...current.subscription,
        tier,
        status: 'active',
        expiresAt,
        source: 'revenuecat',
        revenuecatAppUserId: String(user.id),
      },
    },
    overrideAccess: true,
  })
  return { success: true }
}

// Credits a fan subscription after the store confirms payment. The
// originalTransactionId the SDK returns is stored so RC renewal webhooks can
// find this row (same-priced creators share product ids).
export async function subscribeToCreator(
  creatorId: number,
  productId: string,
  originalTransactionId: string,
): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (!Number.isInteger(creatorId) || creatorId === user.id) {
    return { error: 'Invalid creator.' }
  }

  const priceMatch = /^kitakits_creator_(\d+)$/.exec(productId)
  if (!priceMatch) return { error: 'Unknown product.' }
  const pricePoint = Number(priceMatch[1])

  const payload = await getPayloadClient()
  const creator = await payload
    .findByID({ collection: 'users', id: creatorId, depth: 0 })
    .catch(() => null)
  if (!creator || !isCreator(creator)) {
    return { error: 'This creator is not accepting subscribers.' }
  }

  const subscriptions = await RcSubscriptions(String(user.id))
  if (subscriptions === null) return { error: 'Purchases are not configured on the server.' }

  const expiresAt = verifiedExpiry(subscriptions, productId)
  if (!expiresAt) return { error: 'That purchase could not be verified.' }

  const existing = await payload.find({
    collection: 'creator-subscriptions',
    where: {
      and: [{ subscriber: { equals: user.id } }, { creator: { equals: creatorId } }],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const row = existing.docs[0]

  const data = {
    subscriber: user.id,
    creator: creatorId,
    status: 'active' as const,
    pricePoint,
    expiresAt,
    source: 'revenuecat' as const,
    productId,
    revenuecatTransactionId: originalTransactionId || undefined,
  }
  if (row) {
    await payload.update({
      collection: 'creator-subscriptions',
      id: row.id,
      data,
      overrideAccess: true,
    })
  } else {
    await payload.create({ collection: 'creator-subscriptions', data, overrideAccess: true })
  }
  return { success: true }
}

export async function enableCreator(pricePoint: number, pitch: string): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const current = await payload.findByID({ collection: 'users', id: user.id, depth: 0 })
  if (!isActiveSupporter(current)) {
    return { error: 'Creator tools need an active Suki or Alamat subscription.' }
  }
  if (!(CREATOR_PRICE_POINTS as readonly number[]).includes(pricePoint)) {
    return { error: 'Pick a valid monthly price.' }
  }

  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      creator: {
        ...current.creator,
        enabled: true,
        pricePoint: String(pricePoint) as '49' | '99' | '199',
        pitch: pitch.trim().slice(0, 500) || undefined,
        enabledAt: current.creator?.enabledAt ?? new Date().toISOString(),
      },
    },
    overrideAccess: true,
  })

  // Award the 'creator' badge when one is seeded — the unique (user, badge)
  // index makes re-grants a no-op.
  const badge = await payload.find({
    collection: 'badges',
    where: { slug: { equals: 'creator' } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const badgeId = badge.docs[0]?.id
  if (badgeId) {
    await payload
      .create({
        collection: 'user-badges',
        data: { user: user.id, badge: badgeId },
        overrideAccess: true,
      })
      .catch(() => null)
  }
  return { success: true }
}

export async function updateCreatorSettings(
  pricePoint: number,
  pitch: string,
): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const current = await payload.findByID({ collection: 'users', id: user.id, depth: 0 })
  if (!isCreator(current)) return { error: 'Creator tools are not enabled on this account.' }
  if (!(CREATOR_PRICE_POINTS as readonly number[]).includes(pricePoint)) {
    return { error: 'Pick a valid monthly price.' }
  }

  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      creator: {
        ...current.creator,
        pricePoint: String(pricePoint) as '49' | '99' | '199',
        pitch: pitch.trim().slice(0, 500) || undefined,
      },
    },
    overrideAccess: true,
  })
  return { success: true }
}

const PAYOUT_METHODS = ['gcash', 'maya', 'bank'] as const

// Where the monthly payout goes — free-form because GCash/Maya are just a
// mobile number while banks need name + bank + account no.
export async function updatePayoutDetails(
  method: string,
  details: string,
): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const current = await payload.findByID({ collection: 'users', id: user.id, depth: 0 })
  if (!isCreator(current)) return { error: 'Creator tools are not enabled on this account.' }
  if (!(PAYOUT_METHODS as readonly string[]).includes(method)) {
    return { error: 'Pick a valid payout method.' }
  }
  const trimmed = details.trim().slice(0, 300)
  if (!trimmed) return { error: 'Add your account name and number.' }

  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      creator: {
        ...current.creator,
        payoutMethod: method as (typeof PAYOUT_METHODS)[number],
        payoutDetails: trimmed,
      },
    },
    overrideAccess: true,
  })
  return { success: true }
}

export async function disableCreator(): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const current = await payload.findByID({ collection: 'users', id: user.id, depth: 0 })
  await payload.update({
    collection: 'users',
    id: user.id,
    data: { creator: { ...current.creator, enabled: false } },
    overrideAccess: true,
  })
  return { success: true }
}
