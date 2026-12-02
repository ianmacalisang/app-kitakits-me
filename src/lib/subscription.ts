import type { User } from '@/payload-types'

// Platform subscription tiers — the names reuse the app's Filipino level
// vocabulary (src/lib/levels.ts). Suki is the cosmetics/patronage tier,
// Alamat adds feature perks; an active sub of either kind unlocks the
// Kitakits Creators program.
export type SubscriptionTier = 'none' | 'suki' | 'alamat'

export const SUBSCRIPTION_TIERS: { value: Exclude<SubscriptionTier, 'none'>; label: string }[] = [
  { value: 'suki', label: 'Suki' },
  { value: 'alamat', label: 'Alamat' },
]

// Statuses that still grant perks — canceled and past_due keep working while
// the paid-through window is open.
const GRANTING_STATUSES = ['active', 'canceled', 'past_due']

export const tierOf = (user: Pick<User, 'subscription'> | null | undefined): SubscriptionTier => {
  const tier = user?.subscription?.tier
  return tier === 'suki' || tier === 'alamat' ? tier : 'none'
}

export const isActiveSupporter = (
  user: Pick<User, 'subscription'> | null | undefined,
): boolean => {
  const sub = user?.subscription
  if (!sub?.status || !GRANTING_STATUSES.includes(sub.status)) return false
  if (!sub.expiresAt) return false
  return new Date(sub.expiresAt).getTime() > Date.now()
}

// Fan price points a creator may charge — each maps to a fixed IAP product
// (kitakits_creator_<price>) since stores need predefined SKUs.
export const CREATOR_PRICE_POINTS = [49, 99, 199] as const
export type CreatorPricePoint = (typeof CREATOR_PRICE_POINTS)[number]

export const isCreator = (user: Pick<User, 'creator' | 'subscription'> | null | undefined): boolean =>
  Boolean(user?.creator?.enabled) && isActiveSupporter(user)

export const creatorPricePoint = (
  user: Pick<User, 'creator'> | null | undefined,
): CreatorPricePoint => {
  const value = Number(user?.creator?.pricePoint)
  return (CREATOR_PRICE_POINTS as readonly number[]).includes(value)
    ? (value as CreatorPricePoint)
    : 49
}
