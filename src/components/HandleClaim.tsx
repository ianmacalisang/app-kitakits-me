'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useState } from 'react'

import { checkUsername } from '@/actions/auth'

import { CheckIcon, ChevronRightIcon, XIcon } from './icons'
import { Spinner } from './Spinner'

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,30}$/

type Status = 'idle' | 'invalid' | 'checking' | 'available' | 'taken'

// Live @handle claim box on the landing page — same debounced availability
// check as the register form (checkUsername is already rate-limited). A
// valid handle rides into /register?username= so it lands prefilled. The
// submit button sits inside the pill so the claim reads as one action;
// `tone="dark"` restyles it for the solid-gradient closing card.
export function HandleClaim({
  tone = 'light',
  className = '',
}: {
  tone?: 'light' | 'dark'
  className?: string
}) {
  const router = useRouter()
  const hintId = useId()
  const [value, setValue] = useState('')
  const [checked, setChecked] = useState<{ username: string; available: boolean } | null>(null)

  const trimmed = value.trim().replace(/^@/, '')
  const dark = tone === 'dark'

  useEffect(() => {
    if (!USERNAME_PATTERN.test(trimmed)) return
    const timer = setTimeout(() => {
      void checkUsername(trimmed)
        .then((available) => setChecked({ username: trimmed, available }))
        .catch(() => {})
    }, 400)
    return () => clearTimeout(timer)
  }, [trimmed])

  const status: Status = !trimmed
    ? 'idle'
    : !USERNAME_PATTERN.test(trimmed)
      ? 'invalid'
      : checked?.username === trimmed
        ? checked.available
          ? 'available'
          : 'taken'
        : 'checking'

  const hint = {
    idle: 'Libre forever · Isang minuto lang · Walang credit card',
    invalid: 'Letters, numbers, at underscores lang (3–30).',
    checking: 'Chine-check pa…',
    available: `@${trimmed} is available — kuhanin mo na bago maunahan!`,
    taken: `@${trimmed} is taken na — try another.`,
  }[status]

  const bad = status === 'taken' || status === 'invalid'
  const hintClass = dark
    ? bad
      ? 'text-red-100'
      : status === 'available'
        ? 'font-semibold text-white'
        : 'text-white/70'
    : bad
      ? 'text-red-600'
      : status === 'available'
        ? 'font-semibold text-emerald-600'
        : 'text-neutral-500'

  const claim = () =>
    router.push(
      status === 'taken' || !USERNAME_PATTERN.test(trimmed)
        ? '/register'
        : `/register?username=${encodeURIComponent(trimmed)}`,
    )

  return (
    <form
      className={`mx-auto w-full max-w-md ${className}`}
      onSubmit={(e) => {
        e.preventDefault()
        claim()
      }}
    >
      <div
        className={`flex items-center gap-1 rounded-full border p-1.5 pl-5 shadow-lg backdrop-blur-sm transition-all focus-within:ring-4 ${
          dark
            ? 'border-white/30 bg-white shadow-black/20 focus-within:ring-white/25'
            : `bg-white/90 shadow-accent-900/10 focus-within:ring-accent-500/15 ${
                bad
                  ? 'border-red-300/70'
                  : status === 'available'
                    ? 'border-emerald-400/70'
                    : 'border-neutral-200/80 focus-within:border-accent-400/60'
              }`
        }`}
      >
        <span className="text-base font-semibold text-neutral-400">@</span>
        <input
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setChecked(null)
          }}
          placeholder="yourname"
          aria-label="Choose your handle"
          aria-invalid={bad}
          aria-describedby={hintId}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={31}
          className="min-w-0 flex-1 bg-transparent py-2 text-base font-semibold text-neutral-800 outline-none placeholder:font-normal placeholder:text-neutral-400"
        />
        {status === 'checking' && <Spinner className="h-4 w-4 shrink-0 text-neutral-400" />}
        {status === 'available' && (
          <CheckIcon className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
        )}
        {status === 'taken' && <XIcon className="h-4 w-4 shrink-0 text-red-500" aria-hidden />}
        <button
          type="submit"
          className="btn-primary group flex shrink-0 items-center gap-1 rounded-full px-4 py-2.5 text-sm sm:px-5"
        >
          {status === 'available' ? 'Claim na' : 'Sumali'}
          <ChevronRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
      <p id={hintId} aria-live="polite" className={`mt-2.5 text-center text-xs ${hintClass}`}>
        {hint}
      </p>
    </form>
  )
}
