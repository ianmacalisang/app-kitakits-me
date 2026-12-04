'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { syncPlatformSubscription } from '@/actions/subscription'
import { CheckIcon, SparklesIcon, StarIcon } from '@/components/icons'
import { useSubscription } from '@/components/useSubscription'

// Platform-subscription purchase panel — the Suki/Alamat cards users buy via
// store IAP inside the Capacitor shell. Rendered on the Creator Hub upsell
// and in Settings. On web it degrades to an explanation (digital goods must
// go through IAP).

const TIERS = [
  {
    tier: 'suki' as const,
    name: 'Suki',
    price: '₱49',
    blurb: 'Support the platform and unlock creator tools.',
    perks: [
      'Supporter badge on your profile',
      'Unlocks the Kitakits Creators program',
      'Early access to new features',
    ],
  },
  {
    tier: 'alamat' as const,
    name: 'Alamat',
    price: '₱99',
    blurb: 'Everything in Suki, plus extras.',
    recommended: true,
    perks: [
      'Everything in Suki',
      'Priority access to new perks',
      'The biggest contribution to keeping the lights on',
    ],
  },
]

export function PaywallSheet({ viewerId }: { viewerId: number }) {
  const router = useRouter()
  const { isNative, purchaseProduct, restorePurchases } = useSubscription(viewerId)
  const [error, setError] = useState<string | null>(null)
  const [pendingTier, setPendingTier] = useState<string | null>(null)
  const [restoring, setRestoring] = useState(false)
  const [, startTransition] = useTransition()

  const buy = (productId: string, tier: string) => {
    setError(null)
    setPendingTier(tier)
    startTransition(async () => {
      const result = await purchaseProduct(productId)
      if (result === 'cancelled') {
        setPendingTier(null)
        return
      }
      if (!result) {
        setError("The purchase didn't go through — please try again.")
        setPendingTier(null)
        return
      }
      const res = await syncPlatformSubscription(productId)
      setPendingTier(null)
      if (res.error) {
        setError(res.error)
        return
      }
      router.refresh()
    })
  }

  const restore = () => {
    setRestoring(true)
    startTransition(async () => {
      const ok = await restorePurchases()
      setRestoring(false)
      if (ok) router.refresh()
    })
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {TIERS.map(({ tier, name, price, blurb, perks, recommended }) => (
        <div
          key={tier}
          className={
            recommended
              ? 'bleed-x relative flex flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-accent-700 via-accent-900 to-accent-950 p-5 text-white shadow-lg shadow-accent-950/20'
              : 'glass bleed-x relative flex flex-col rounded-3xl p-5'
          }
        >
          {recommended && (
            <span
              className="pointer-events-none absolute -right-14 -top-16 h-44 w-44 rounded-full bg-white/10 blur-3xl"
              aria-hidden="true"
            />
          )}
          <div className="relative flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${
                recommended
                  ? 'bg-white/10 text-white ring-white/25'
                  : 'bg-accent-500/10 text-accent-700 ring-accent-500/20 dark:text-accent-300'
              }`}
            >
              {tier === 'alamat' ? (
                <StarIcon className="h-3 w-3" />
              ) : (
                <SparklesIcon className="h-3 w-3" />
              )}
              {name}
            </span>
            {recommended && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-900">
                Recommended
              </span>
            )}
          </div>
          <p className="relative mt-3 flex items-baseline gap-1.5">
            <span
              className={`text-3xl font-bold tracking-tight tabular-nums ${
                recommended ? 'text-white' : 'text-neutral-900 dark:text-neutral-50'
              }`}
            >
              {price}
            </span>
            <span className={`text-sm ${recommended ? 'text-white/60' : 'text-neutral-500'}`}>
              /month
            </span>
          </p>
          <p className={`relative mt-1 text-xs ${recommended ? 'text-white/60' : 'text-neutral-500'}`}>
            {blurb}
          </p>
          <ul className="relative mt-4 flex-1 space-y-1.5">
            {perks.map((perk) => (
              <li
                key={perk}
                className={`flex items-start gap-2 text-xs leading-relaxed ${
                  recommended ? 'text-white/80' : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <CheckIcon
                  className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                    recommended ? 'text-emerald-300' : 'text-accent-600'
                  }`}
                />
                {perk}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => buy(`kitakits_${tier}_monthly`, tier)}
            disabled={!isNative || pendingTier !== null}
            className={
              recommended
                ? 'relative mt-5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-accent-900 shadow-md transition hover:bg-white/90 active:scale-[0.98] disabled:opacity-50'
                : 'btn-primary relative mt-5 rounded-full px-5 py-2.5 text-sm disabled:opacity-50'
            }
          >
            {pendingTier === tier ? 'Processing…' : `Subscribe — ${price}/mo`}
          </button>
        </div>
      ))}
      <div className="sm:col-span-2">
        {!isNative && (
          <p className="text-xs leading-relaxed text-neutral-500">
            Subscriptions are purchased inside the Kitakits app (iOS/Android) — digital goods
            go through store billing.
          </p>
        )}
        {isNative && (
          <button
            type="button"
            onClick={restore}
            disabled={restoring}
            className="text-xs font-medium text-neutral-500 underline-offset-2 hover:underline"
          >
            {restoring ? 'Restoring…' : 'Restore purchases'}
          </button>
        )}
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>
    </div>
  )
}
