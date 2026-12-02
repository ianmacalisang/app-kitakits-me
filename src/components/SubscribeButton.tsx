'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { subscribeToCreator } from '@/actions/subscription'
import { useSubscription } from '@/components/useSubscription'
import { StarIcon } from '@/components/icons'

// Fan-facing subscribe button on a creator's profile. Inside the Capacitor
// shell it runs the store purchase then credits the row server-side; on web
// it explains where to subscribe (IAP is required for digital goods, so web
// checkout isn't offered).
export function SubscribeButton({
  viewerId,
  creatorId,
  creatorUsername,
  pricePoint,
  initialSubscribed,
  inverse = false,
}: {
  viewerId: number
  creatorId: number
  creatorUsername: string
  pricePoint: number
  initialSubscribed: boolean
  // Renders a light-on-dark variant for the dark CreatorGate card.
  inverse?: boolean
}) {
  const router = useRouter()
  const { isNative, purchaseProduct } = useSubscription(viewerId)
  const [subscribed, setSubscribed] = useState(initialSubscribed)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  if (subscribed) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${
          inverse
            ? 'bg-white/10 text-white ring-white/25'
            : 'bg-accent-500/10 text-accent-700 ring-accent-500/20 dark:text-accent-300'
        }`}
      >
        <StarIcon className="h-3.5 w-3.5" />
        Subscribed
      </span>
    )
  }

  const subscribe = () => {
    if (!isNative) {
      setError('Subscriptions are purchased in the Kitakits app (iOS or Android).')
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await purchaseProduct(`kitakits_creator_${pricePoint}`)
      if (result === 'cancelled') return
      if (!result) {
        setError("The purchase didn't go through — please try again.")
        return
      }
      const res = await subscribeToCreator(
        creatorId,
        `kitakits_creator_${pricePoint}`,
        result.originalTransactionId ?? '',
      )
      if (res.error) {
        setError(res.error)
        return
      }
      setSubscribed(true)
      router.refresh()
    })
  }

  return (
    <span className={`inline-flex flex-col gap-1 ${inverse ? 'items-end text-right' : 'items-start'}`}>
      <button
        type="button"
        onClick={subscribe}
        disabled={pending}
        className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-sm ${
          inverse
            ? 'bg-white font-semibold text-accent-900 shadow-md transition hover:bg-white/90 active:scale-[0.98] disabled:opacity-50'
            : 'btn-primary'
        }`}
      >
        <StarIcon className="h-4 w-4" />
        {pending ? 'Processing…' : `Subscribe · ₱${pricePoint}/mo`}
      </button>
      {error && (
        <span className={`text-xs ${inverse ? 'text-red-300' : 'text-red-600'}`}>{error}</span>
      )}
      <span className="sr-only">Subscribe to @{creatorUsername}</span>
    </span>
  )
}
