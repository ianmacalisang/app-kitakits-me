'use server'

import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/lib/auth'
import { prepareImageFile } from '@/lib/imageFile'
import { getPayloadClient } from '@/lib/payload'
import {
  CREATOR_PRICE_POINTS,
  PH_BANKS,
  PAYOUT_METHOD_LABELS,
  bankLabel,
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
type PayoutMethod = (typeof PAYOUT_METHODS)[number]

// PH mobile numbers for e-wallet payouts: 09XXXXXXXXX or +639XXXXXXXXX.
const PH_MOBILE = /^(?:\+?63|0)9\d{9}$/
const BANK_ACCOUNT = /^\d{4,20}$/

export interface PayoutDestinationInput {
  method: string
  accountName: string
  accountNumber: string
  bankName?: string
}

// Where the monthly payout goes — structured fields (name + number + bank)
// because a disbursement provider can't parse the old free-form details.
export async function updatePayoutDestination(
  input: PayoutDestinationInput,
): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const current = await payload.findByID({ collection: 'users', id: user.id, depth: 0 })
  if (!isCreator(current)) return { error: 'Creator tools are not enabled on this account.' }

  const method = input.method as PayoutMethod
  if (!(PAYOUT_METHODS as readonly string[]).includes(method)) {
    return { error: 'Pick a valid payout method.' }
  }

  const accountName = input.accountName.trim().slice(0, 100)
  const accountNumber = input.accountNumber.trim().replace(/\s+/g, '').slice(0, 50)
  const bankName = method === 'bank' ? (input.bankName ?? '').trim() : ''

  if (accountName.length < 2) return { error: 'Add the name on the account.' }
  if (method === 'bank') {
    if (!bankName || !PH_BANKS.some((b) => b.value === bankName)) {
      return { error: 'Pick your bank.' }
    }
    if (!BANK_ACCOUNT.test(accountNumber)) {
      return { error: 'Enter a valid bank account number.' }
    }
  } else if (!PH_MOBILE.test(accountNumber)) {
    return { error: `Enter the ${PAYOUT_METHOD_LABELS[method]} mobile number (e.g. 0917 123 4567).` }
  }

  // Human-readable mirror for the legacy payoutDetails column admins may
  // still read — the structured fields above are the source of truth.
  const summary =
    method === 'bank'
      ? `${bankLabel(bankName)} · ${accountNumber} · ${accountName}`
      : `${PAYOUT_METHOD_LABELS[method]} ${accountNumber} under ${accountName}`

  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      creator: {
        ...current.creator,
        payoutMethod: method,
        payoutAccountName: accountName,
        payoutAccountNumber: accountNumber,
        payoutBankName:
          (method === 'bank' ? bankName : undefined) as
            | 'bdo'
            | 'bpi'
            | 'metrobank'
            | 'unionbank'
            | 'security_bank'
            | 'rcbc'
            | 'landbank'
            | 'pnb'
            | 'chinabank'
            | 'other'
            | undefined,
        payoutDetails: summary.slice(0, 300),
      },
    },
    overrideAccess: true,
  })
  return { success: true }
}

// Creator-card background on the profile's locked gate — uploads like
// avatar/cover (media row, then the relationship id onto the user doc).
export async function updateCreatorCover(formData: FormData): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const current = await payload.findByID({ collection: 'users', id: user.id, depth: 0 })
  if (!isCreator(current)) return { error: 'Creator tools are not enabled on this account.' }

  let coverImageId: number | null | undefined
  const file = formData.get('cover')
  if (file instanceof File && file.size > 0) {
    const prepared = await prepareImageFile(file)
    if (!prepared) return { error: 'That photo format is not supported.' }
    const media = await payload.create({
      collection: 'media',
      data: { alt: `${user.username} creator card` },
      file: prepared,
      user,
      overrideAccess: false,
    })
    coverImageId = media.id
  } else if (formData.get('remove')) {
    coverImageId = null
  } else {
    return { error: 'No image provided.' }
  }

  await payload.update({
    collection: 'users',
    id: user.id,
    data: { creator: { ...current.creator, coverImage: coverImageId } },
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
