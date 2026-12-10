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

// Minimum accrued net for a payout to run — below it the balance rolls into
// the next period, which is what the readiness checklist on the hub reports.
export const PAYOUT_MINIMUM_PHP = 500

// Set when a creator hides the Creator Hub setup guide — read server-side so
// the dismissed card never flashes on load.
export const CREATOR_SETUP_DISMISSED_COOKIE = 'kk_creator_setup_dismissed'

// PH bank choices for creator.payoutBankName — values mirror the select in
// Users.ts so the form, page, and admin render the same labels. Kept here
// (not creatorSubs.ts) because client components import this module.
export const PH_BANKS = [
  { value: 'bdo', label: 'BDO Unibank' },
  { value: 'bpi', label: 'Bank of the Philippine Islands' },
  { value: 'metrobank', label: 'Metrobank' },
  { value: 'unionbank', label: 'UnionBank' },
  { value: 'security_bank', label: 'Security Bank' },
  { value: 'rcbc', label: 'RCBC' },
  { value: 'landbank', label: 'LANDBANK' },
  { value: 'pnb', label: 'PNB' },
  { value: 'chinabank', label: 'Chinabank' },
  { value: 'other', label: 'Other bank' },
] as const

export const PAYOUT_METHOD_LABELS: Record<string, string> = {
  gcash: 'GCash',
  maya: 'Maya',
  bank: 'Bank transfer',
  other: 'Other',
}

export const bankLabel = (value: string | null | undefined): string | null => {
  if (!value) return null
  return PH_BANKS.find((b) => b.value === value)?.label ?? value
}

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
