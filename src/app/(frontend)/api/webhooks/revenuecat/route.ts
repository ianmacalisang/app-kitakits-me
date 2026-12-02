import { NextResponse, type NextRequest } from 'next/server'

import { getPayloadClient } from '@/lib/payload'
import type { User } from '@/payload-types'

export const runtime = 'nodejs'

// RevenueCat server-to-server webhook — configure the URL as
// https://<app>/api/webhooks/revenuecat and set the shared secret as the
// Authorization header value in the RC dashboard.
//
// Product-id routing:
//   kitakits_suki_* / kitakits_alamat_*  → users.subscription (platform tier)
//   kitakits_creator_*                   → creator-subscriptions (fan subs)
//
// Fan-sub rows are keyed to RC by `revenuecatTransactionId` =
// original_transaction_id, captured at purchase time — renewals of one
// subscription share that id, which is what disambiguates creators charging
// the same price point.

type RcEvent = {
  type?: string
  app_user_id?: string
  product_id?: string
  transaction_id?: string
  original_transaction_id?: string
  expiration_at_ms?: number
  store?: string
}

const expiryFrom = (event: RcEvent): string | null =>
  typeof event.expiration_at_ms === 'number' && event.expiration_at_ms > 0
    ? new Date(event.expiration_at_ms).toISOString()
    : null

// Maps an RC event type onto our status vocabulary. Renewals and fresh
// purchases both land on 'active'; 'canceled'/'past_due' keep granting until
// the expiry timestamp passes.
const statusFor = (type: string | undefined): 'active' | 'canceled' | 'past_due' | 'expired' => {
  switch (type) {
    case 'CANCELLATION':
      return 'canceled'
    case 'BILLING_ISSUE':
      return 'past_due'
    case 'EXPIRATION':
      return 'expired'
    default:
      return 'active'
  }
}

const priceFromProduct = (productId: string): number | null => {
  const match = /^kitakits_creator_(\d+)$/.exec(productId)
  return match ? Number(match[1]) : null
}

const findUserByAppUserId = async (
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  appUserId: string,
): Promise<User | null> => {
  const asNumber = Number(appUserId)
  if (Number.isInteger(asNumber) && asNumber > 0) {
    const doc = await payload.findByID({
      collection: 'users',
      id: asNumber,
      depth: 0,
      overrideAccess: true,
    }).catch(() => null)
    if (doc) return doc as User
  }
  // RC anonymous ids and aliased ids land here — matched by the stored id.
  const found = await payload.find({
    collection: 'users',
    where: { 'subscription.revenuecatAppUserId': { equals: appUserId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return (found.docs[0] as User | undefined) ?? null
}

export async function POST(req: NextRequest) {
  const secret = process.env.REVENUECAT_WEBHOOK_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 503 })
  }
  if (req.headers.get('authorization') !== secret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: { api_version?: string; event?: RcEvent }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const event = body.event
  if (!event?.type || !event.app_user_id) return NextResponse.json({ ok: true })

  // Lifecycle events we don't model yet (transfers, product changes, grace
  // period entry) are acknowledged and skipped.
  const handled = ['INITIAL_PURCHASE', 'RENEWAL', 'CANCELLATION', 'EXPIRATION', 'BILLING_ISSUE', 'UNCANCELLATION']
  if (!handled.includes(event.type)) return NextResponse.json({ ok: true })

  const payload = await getPayloadClient()
  const productId = event.product_id ?? ''
  const status = statusFor(event.type)
  const expiresAt = expiryFrom(event)

  if (productId.startsWith('kitakits_creator_')) {
    // Fan subscription — resolve the row written at purchase time. Events
    // that arrive before subscribeToCreator lands can't identify the creator
    // (same-priced creators share a product id) and are skipped; the client
    // sync path is authoritative for first-write.
    const txn = event.original_transaction_id ?? event.transaction_id ?? null
    const appUserId = event.app_user_id
    const user = await findUserByAppUserId(payload, appUserId)
    if (!user) return NextResponse.json({ ok: true })

    const found = await payload.find({
      collection: 'creator-subscriptions',
      where: {
        and: [
          { subscriber: { equals: user.id } },
          txn ? { revenuecatTransactionId: { equals: txn } } : { productId: { equals: productId } },
        ],
      },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const row = found.docs[0]
    if (!row) {
      payload.logger.warn({ event }, 'Creator-subscription webhook: no matching row')
      return NextResponse.json({ ok: true })
    }

    const creatorId = typeof row.creator === 'object' ? row.creator.id : row.creator
    const creator = await payload.findByID({
      collection: 'users',
      id: creatorId,
      depth: 0,
      overrideAccess: true,
    })
    const creatorActive =
      Boolean(creator.creator?.enabled) &&
      creator.subscription?.expiresAt &&
      new Date(creator.subscription.expiresAt).getTime() > Date.now() &&
      ['active', 'canceled', 'past_due'].includes(creator.subscription?.status ?? '')
    if (event.type === 'RENEWAL' && !creatorActive) {
      // Lapsed creators can't bill fans — flag for an admin refund review
      // instead of silently extending the paid window.
      payload.logger.warn(
        { creatorId, subscriberId: user.id },
        'Creator-subscription renewal for a suspended creator — needs review',
      )
    }

    await payload.update({
      collection: 'creator-subscriptions',
      id: row.id,
      data: {
        status,
        ...(expiresAt ? { expiresAt } : {}),
        ...(priceFromProduct(productId) !== null && event.type !== 'RENEWAL'
          ? { pricePoint: priceFromProduct(productId)! }
          : {}),
      },
      overrideAccess: true,
    })
    return NextResponse.json({ ok: true })
  }

  const tier = productId.startsWith('kitakits_alamat_')
    ? 'alamat'
    : productId.startsWith('kitakits_suki_')
      ? 'suki'
      : null
  if (!tier) return NextResponse.json({ ok: true })

  const user = await findUserByAppUserId(payload, event.app_user_id)
  if (!user) return NextResponse.json({ ok: true })

  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      subscription: {
        ...user.subscription,
        tier,
        status,
        ...(expiresAt ? { expiresAt } : {}),
        source: 'revenuecat',
        revenuecatAppUserId: event.app_user_id,
      },
    },
    overrideAccess: true,
  })
  return NextResponse.json({ ok: true })
}
