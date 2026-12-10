'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'

import {
  disableCreator,
  enableCreator,
  updateCreatorCover,
  updateCreatorSettings,
  updatePayoutDestination,
} from '@/actions/subscription'
import { compressImage, isMaybeImage } from '@/lib/image'
import { CREATOR_PRICE_POINTS, PH_BANKS, PAYOUT_METHOD_LABELS } from '@/lib/subscription'

import { ImageIcon } from './icons'
import { Spinner } from './Spinner'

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

const inputClass =
  'mt-1.5 w-full rounded-2xl bg-black/[0.03] px-3.5 py-2.5 text-sm text-neutral-800 ring-1 ring-inset ring-black/5 placeholder:text-neutral-400 focus:outline-none focus:ring-accent-500/40 dark:bg-white/5 dark:text-neutral-100 dark:ring-white/10'

const fieldLabelClass =
  'text-xs font-medium text-neutral-600 dark:text-neutral-400'

const maskAccount = (n: string) =>
  n.length > 4 ? `•••• ${n.slice(-4)}` : n

export function PayoutDestinationForm({
  initialMethod,
  initialAccountName,
  initialAccountNumber,
  initialBankName,
  initiallyComplete,
}: {
  initialMethod: string
  initialAccountName: string
  initialAccountNumber: string
  initialBankName: string | null
  initiallyComplete: boolean
}) {
  const router = useRouter()
  const [method, setMethod] = useState<string>(initialMethod || 'gcash')
  const [accountName, setAccountName] = useState(initialAccountName)
  const [accountNumber, setAccountNumber] = useState(initialAccountNumber)
  const [bankName, setBankName] = useState(initialBankName ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  const complete =
    Boolean(accountName.trim()) &&
    Boolean(accountNumber.trim()) &&
    (method !== 'bank' || Boolean(bankName))

  // Baseline for the dirty check — moves forward after each successful save.
  const [savedValues, setSavedValues] = useState({
    method: initialMethod || 'gcash',
    accountName: initialAccountName,
    accountNumber: initialAccountNumber,
    bankName: initialBankName ?? '',
  })
  const dirty =
    method !== savedValues.method ||
    accountName.trim() !== savedValues.accountName.trim() ||
    accountNumber.trim() !== savedValues.accountNumber.trim() ||
    (method === 'bank' && bankName !== savedValues.bankName)
  const ready = initiallyComplete || (saved && complete)

  const save = () => {
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const res = await updatePayoutDestination({ method, accountName, accountNumber, bankName })
      if (res.error) {
        setError(res.error)
        return
      }
      setSaved(true)
      setSavedValues({ method, accountName, accountNumber, bankName })
      router.refresh()
    })
  }

  return (
    <div className="glass bleed-x divide-y divide-black/5 overflow-hidden rounded-2xl sm:rounded-3xl dark:divide-white/10">
      <div className="p-4 sm:p-5">
        <FieldHeading
          title="Payout method"
          hint="Where we send your monthly payout. Only you and platform admins can see this."
          action={
            <span
              className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${
                ready
                  ? 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-400'
                  : 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400'
              }`}
            >
              {ready ? 'Ready' : 'Not set'}
            </span>
          }
        />
        <div className="mt-3 grid grid-cols-3 gap-2">
          {PAYOUT_METHODS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => setMethod(value)}
              aria-pressed={method === value}
              className={`min-h-11 rounded-2xl px-2 text-center ring-1 ring-inset transition-all ${
                method === value
                  ? 'bg-accent-500/10 text-accent-700 ring-accent-500/40 dark:text-accent-300'
                  : 'bg-black/[0.03] text-neutral-500 ring-black/5 hover:text-neutral-700 dark:bg-white/5 dark:text-neutral-400'
              }`}
            >
              <span className="block text-sm font-semibold">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={fieldLabelClass}>Account name</span>
          <input
            type="text"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            maxLength={100}
            placeholder="Name registered on the account"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className={fieldLabelClass}>
            {method === 'bank' ? 'Account number' : 'Mobile number'}
          </span>
          <input
            type={method === 'bank' ? 'text' : 'tel'}
            inputMode="numeric"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            maxLength={50}
            placeholder={method === 'bank' ? 'e.g. 0012 3456 7890' : 'e.g. 0917 123 4567'}
            className={inputClass}
          />
        </label>
      </div>

      {method === 'bank' && (
        <label className="mt-3 block">
          <span className={fieldLabelClass}>Bank</span>
          <select
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            className={inputClass}
          >
            <option value="">Choose your bank…</option>
            {PH_BANKS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}

      </div>

      {/* Save bar */}
      <div className="flex flex-col gap-2 bg-black/[0.015] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:bg-white/[0.02]">
        <p
          className={`min-w-0 truncate text-xs ${error ? 'text-red-600' : dirty ? 'font-medium text-amber-700 dark:text-amber-400' : 'text-neutral-500'}`}
          aria-live="polite"
        >
          {error ??
            (dirty
              ? 'You have unsaved changes'
              : savedValues.accountNumber
                ? `On file: ${PAYOUT_METHOD_LABELS[savedValues.method] ?? savedValues.method} · ${maskAccount(savedValues.accountNumber)}${
                    savedValues.method === 'bank' && savedValues.bankName
                      ? ` · ${PH_BANKS.find((b) => b.value === savedValues.bankName)?.label ?? savedValues.bankName}`
                      : ''
                  }`
                : 'No payout destination yet')}
        </p>
        <button
          type="button"
          onClick={save}
          disabled={pending || !dirty}
          className="btn-primary w-full shrink-0 rounded-full px-6 py-2.5 text-sm disabled:opacity-50 sm:w-auto"
        >
          {pending ? 'Saving…' : 'Save destination'}
        </button>
      </div>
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
    <div className="glass bleed-x rounded-2xl p-4 sm:rounded-3xl sm:p-5">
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
  initialCoverUrl,
}: {
  initialPricePoint: number
  initialPitch: string
  initialCoverUrl?: string
}) {
  const router = useRouter()
  const coverInputRef = useRef<HTMLInputElement>(null)
  const [pricePoint, setPricePoint] = useState<number>(initialPricePoint)
  const [pitch, setPitch] = useState(initialPitch)
  const [cover, setCover] = useState<string | null>(initialCoverUrl ?? null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()
  const [coverPending, startCover] = useTransition()

  const uploadCover = (file: File | null | undefined) => {
    if (!file || !isMaybeImage(file)) return
    setError(null)
    startCover(async () => {
      const compressed = await compressImage(file, { maxSize: 1600 })
      if (!compressed || compressed.type.startsWith('image/hei')) {
        setError('This photo format is not supported — save as JPEG or PNG first.')
        return
      }
      const formData = new FormData()
      formData.set('cover', compressed)
      const res = await updateCreatorCover(formData)
      if (res.error) {
        setError(res.error)
        return
      }
      const previous = cover
      setCover(URL.createObjectURL(compressed))
      if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous)
      router.refresh()
    })
  }

  const removeCover = () => {
    setError(null)
    startCover(async () => {
      const formData = new FormData()
      formData.set('remove', '1')
      const res = await updateCreatorCover(formData)
      if (res.error) {
        setError(res.error)
        return
      }
      if (cover?.startsWith('blob:')) URL.revokeObjectURL(cover)
      setCover(null)
      router.refresh()
    })
  }

  // Baseline for the dirty check — moves forward after each successful save.
  const [savedValues, setSavedValues] = useState({ pricePoint: initialPricePoint, pitch: initialPitch })
  const dirty = pricePoint !== savedValues.pricePoint || pitch.trim() !== savedValues.pitch.trim()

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
      setSavedValues({ pricePoint, pitch })
      router.refresh()
    })
  }

  return (
    <div className="glass bleed-x divide-y divide-black/5 overflow-hidden rounded-2xl sm:rounded-3xl dark:divide-white/10">
      {/* Cover */}
      <div className="p-4 sm:p-5">
        <FieldHeading
          title="Creator card cover"
          hint="Background of the locked card non-subscribers see on your profile."
          action={
            cover && (
              <button
                type="button"
                onClick={removeCover}
                disabled={coverPending}
                className="min-h-8 shrink-0 rounded-full px-2.5 text-xs font-medium text-neutral-400 transition hover:bg-red-500/10 hover:text-red-600"
              >
                Remove
              </button>
            )
          }
        />
        <button
          type="button"
          onClick={() => coverInputRef.current?.click()}
          disabled={coverPending}
          className="group relative mt-3 block aspect-[3/1] w-full overflow-hidden rounded-2xl ring-1 ring-inset ring-black/5 transition hover:ring-accent-500/40 dark:ring-white/10"
        >
          {cover ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- blob preview + CDN URL */}
              <img src={cover} alt="" className="h-full w-full object-cover" />
              {/* Always visible on touch screens; hover-reveal from sm up */}
              <span className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur transition sm:opacity-0 sm:group-hover:opacity-100">
                {coverPending ? (
                  <Spinner className="h-3.5 w-3.5 text-white" />
                ) : (
                  <ImageIcon className="h-3.5 w-3.5" />
                )}
                Change
              </span>
            </>
          ) : (
            <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-black/[0.03] text-xs font-semibold text-neutral-500 dark:bg-white/5 dark:text-neutral-400">
              {coverPending ? (
                <Spinner className="h-5 w-5" />
              ) : (
                <ImageIcon className="h-5 w-5 text-neutral-400" />
              )}
              {coverPending ? 'Uploading…' : 'Add cover photo'}
            </span>
          )}
        </button>
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            uploadCover(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>

      {/* Price */}
      <div className="p-4 sm:p-5">
        <FieldHeading
          title="Monthly price"
          hint="New subscribers pay the new price; existing ones keep theirs until they resubscribe."
        />
        <div className="mt-3">
          <PriceTiles value={pricePoint} onChange={setPricePoint} />
        </div>
      </div>

      {/* Pitch */}
      <div className="p-4 sm:p-5">
        <PitchField value={pitch} onChange={setPitch} />
        <p className="mt-1.5 text-xs text-neutral-500">
          Shown on your locked posts and creator card — tell fans what they get.
        </p>
      </div>

      {/* Save bar */}
      <div className="flex flex-col gap-2 bg-black/[0.015] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:bg-white/[0.02]">
        <p
          className={`text-xs ${error ? 'text-red-600' : dirty ? 'font-medium text-amber-700 dark:text-amber-400' : 'text-neutral-500'}`}
          aria-live="polite"
        >
          {error ?? (dirty ? 'You have unsaved changes' : saved ? 'All changes saved' : 'Up to date')}
        </p>
        <button
          type="button"
          onClick={save}
          disabled={pending || !dirty}
          className="btn-primary w-full rounded-full px-6 py-2.5 text-sm disabled:opacity-50 sm:w-auto"
        >
          {pending ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </div>
  )
}

function FieldHeading({
  title,
  hint,
  action,
}: {
  title: string
  hint: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-neutral-800">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-neutral-500">{hint}</p>
      </div>
      {action}
    </div>
  )
}

// Danger-zone action, kept apart from the everyday settings form. Two-step
// inline confirm instead of window.confirm, which renders as a bare system
// dialog inside the Capacitor shell.
export function DisableCreatorButton() {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [disabling, startDisable] = useTransition()

  const disable = () => {
    setError(null)
    startDisable(async () => {
      const res = await disableCreator()
      if (res.error) {
        setError(res.error)
        return
      }
      router.refresh()
    })
  }

  const base =
    'inline-flex flex-1 items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50 sm:flex-none'

  return (
    <div className="flex w-full shrink-0 flex-col gap-1.5 sm:w-auto sm:items-end">
      {confirming ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={disabling}
            className={`${base} bg-black/[0.05] text-neutral-700 hover:bg-black/[0.08] dark:bg-white/10 dark:text-neutral-200`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={disable}
            disabled={disabling}
            className={`${base} bg-red-600 text-white shadow-sm shadow-red-600/25 hover:bg-red-700`}
          >
            {disabling ? 'Disabling…' : 'Yes, disable'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={`${base} bg-red-500/10 text-red-600 hover:bg-red-500/15 dark:text-red-400`}
        >
          Disable creator mode
        </button>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
