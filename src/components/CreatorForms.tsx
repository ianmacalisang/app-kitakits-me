'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import {
  disableCreator,
  enableCreator,
  updateCreatorSettings,
  updatePayoutDetails,
} from '@/actions/subscription'
import { CREATOR_PRICE_POINTS } from '@/lib/subscription'

// Creator Hub forms — the enable flow for supporters flipping their profile
// into a Subscription Profile, and the settings panel for active creators.
// Server actions do the eligibility checks; these just round-trip the form.

const PRICES = CREATOR_PRICE_POINTS.map((p) => ({ value: p, label: `₱${p}` }))

const PAYOUT_METHODS = [
  { value: 'gcash', label: 'GCash' },
  { value: 'maya', label: 'Maya' },
  { value: 'bank', label: 'Bank transfer' },
] as const

const PITCH_MAX = 500

function PriceTiles({
  value,
  onChange,
}: {
  value: number
  onChange: (next: number) => void
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {PRICES.map(({ value: v, label }) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`rounded-2xl px-3 py-3 text-center ring-1 ring-inset transition-all ${
            value === v
              ? 'bg-accent-500/10 text-accent-700 ring-accent-500/40 dark:text-accent-300'
              : 'bg-black/[0.03] text-neutral-500 ring-black/5 hover:text-neutral-700 dark:bg-white/5 dark:text-neutral-400'
          }`}
        >
          <span className="block text-base font-bold tabular-nums">{label}</span>
          <span className="mt-0.5 block text-[11px] font-medium uppercase tracking-wide text-neutral-400">
            per month
          </span>
        </button>
      ))}
    </div>
  )
}

function PitchField({
  value,
  onChange,
  optional,
}: {
  value: string
  onChange: (next: string) => void
  optional?: boolean
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-xs font-medium text-neutral-600 dark:text-neutral-400">
        <span>
          Pitch to supporters{' '}
          {optional && <span className="font-normal text-neutral-400">(optional)</span>}
        </span>
        <span className="font-normal tabular-nums text-neutral-400">
          {value.length}/{PITCH_MAX}
        </span>
      </span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={PITCH_MAX}
        rows={3}
        placeholder="What do subscribers get?"
        className="mt-1.5 w-full rounded-2xl bg-black/[0.03] px-3.5 py-2.5 text-sm text-neutral-800 ring-1 ring-inset ring-black/5 placeholder:text-neutral-400 focus:outline-none focus:ring-accent-500/40 dark:bg-white/5 dark:text-neutral-100 dark:ring-white/10"
      />
    </label>
  )
}

export function PayoutDetailsForm({
  initialMethod,
  initialDetails,
}: {
  initialMethod: string
  initialDetails: string
}) {
  const router = useRouter()
  const [method, setMethod] = useState<string>(initialMethod || 'gcash')
  const [details, setDetails] = useState(initialDetails)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  const save = () => {
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const res = await updatePayoutDetails(method, details)
      if (res.error) {
        setError(res.error)
        return
      }
      setSaved(true)
      router.refresh()
    })
  }

  return (
    <div className="glass rounded-3xl p-5">
      <p className="text-xs leading-relaxed text-neutral-500">
        Where we send your monthly payout. Only you and platform admins can see this.
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {PAYOUT_METHODS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            onClick={() => setMethod(value)}
            className={`rounded-2xl px-3 py-3 text-center ring-1 ring-inset transition-all ${
              method === value
                ? 'bg-accent-500/10 text-accent-700 ring-accent-500/40 dark:text-accent-300'
                : 'bg-black/[0.03] text-neutral-500 ring-black/5 hover:text-neutral-700 dark:bg-white/5 dark:text-neutral-400'
            }`}
          >
            <span className="block text-sm font-semibold">{label}</span>
          </button>
        ))}
      </div>

      <label className="mt-4 block">
        <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
          Account details
        </span>
        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={300}
          rows={2}
          placeholder={
            method === 'bank'
              ? 'Bank name · account name · account number'
              : 'Mobile number and account name'
          }
          className="mt-1.5 w-full rounded-2xl bg-black/[0.03] px-3.5 py-2.5 text-sm text-neutral-800 ring-1 ring-inset ring-black/5 placeholder:text-neutral-400 focus:outline-none focus:ring-accent-500/40 dark:bg-white/5 dark:text-neutral-100 dark:ring-white/10"
        />
      </label>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {saved && <p className="mt-2 text-sm text-accent-600">Saved.</p>}
      <button
        type="button"
        onClick={save}
        disabled={pending}
        className="btn-primary mt-4 w-full rounded-full px-6 py-2.5 text-sm sm:w-auto"
      >
        {pending ? 'Saving…' : 'Save payout details'}
      </button>
    </div>
  )
}

export function CreatorEnableForm() {
  const router = useRouter()
  const [pricePoint, setPricePoint] = useState<number>(49)
  const [pitch, setPitch] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const submit = () => {
    setError(null)
    startTransition(async () => {
      const res = await enableCreator(pricePoint, pitch)
      if (res.error) {
        setError(res.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="glass rounded-3xl p-5">
      <p className="text-xs leading-relaxed text-neutral-500">
        Pick the monthly price fans pay to subscribe. You can change it later — existing
        subscribers keep the price they joined at.
      </p>

      <div className="mt-4">
        <span className="mb-1.5 block text-xs font-medium text-neutral-600 dark:text-neutral-400">
          Monthly price
        </span>
        <PriceTiles value={pricePoint} onChange={setPricePoint} />
      </div>

      <div className="mt-4">
        <PitchField value={pitch} onChange={setPitch} optional />
      </div>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      <button
        type="button"
        onClick={submit}
        disabled={pending}
        className="btn-primary mt-4 w-full rounded-full px-6 py-2.5 text-sm sm:w-auto"
      >
        {pending ? 'Enabling…' : 'Enable Creator Mode'}
      </button>
    </div>
  )
}

export function CreatorSettingsForm({
  initialPricePoint,
  initialPitch,
}: {
  initialPricePoint: number
  initialPitch: string
}) {
  const router = useRouter()
  const [pricePoint, setPricePoint] = useState<number>(initialPricePoint)
  const [pitch, setPitch] = useState(initialPitch)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()
  const [disabling, startDisable] = useTransition()

  const save = () => {
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const res = await updateCreatorSettings(pricePoint, pitch)
      if (res.error) {
        setError(res.error)
        return
      }
      setSaved(true)
      router.refresh()
    })
  }

  const disable = () => {
    if (!confirm('Disable your subscription profile? Subscriber-only posts stay locked to fans.')) {
      return
    }
    startDisable(async () => {
      const res = await disableCreator()
      if (res.error) setError(res.error)
      router.refresh()
    })
  }

  return (
    <div className="glass rounded-3xl p-5">
      <div>
        <span className="mb-1.5 block text-xs font-medium text-neutral-600 dark:text-neutral-400">
          Monthly price
        </span>
        <PriceTiles value={pricePoint} onChange={setPricePoint} />
      </div>
      <p className="mt-2 text-xs text-neutral-500">
        New subscribers pay the new price; existing subscribers keep theirs until they
        resubscribe.
      </p>

      <div className="mt-4">
        <PitchField value={pitch} onChange={setPitch} />
      </div>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {saved && <p className="mt-2 text-sm text-accent-600">Saved.</p>}
      <div className="mt-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="btn-primary rounded-full px-6 py-2.5 text-sm"
        >
          {pending ? 'Saving…' : 'Save changes'}
        </button>
        <button
          type="button"
          onClick={disable}
          disabled={disabling}
          className="text-xs font-medium text-neutral-400 underline-offset-2 hover:text-red-600 hover:underline"
        >
          {disabling ? 'Disabling…' : 'Disable creator mode'}
        </button>
      </div>
    </div>
  )
}
