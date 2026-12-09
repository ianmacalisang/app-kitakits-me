'use client'

import { useState } from 'react'

import {
  BookmarkIcon,
  CheckIcon,
  CommentIcon,
  HandIcon,
  HeartIcon,
  LockIcon,
  MoonIcon,
  QuoteIcon,
  SearchIcon,
  ShareIcon,
  SunIcon,
  UsersIcon,
} from './icons'

// Working like button for the Overview page's mock post — toggles heart
// fill and bumps the count, mirroring the real post card's rail.
export function DemoLikeButton() {
  const [liked, setLiked] = useState(false)
  return (
    <div className="mt-3 flex items-center gap-4 border-t border-black/5 pt-3 text-sm font-medium text-neutral-500">
      <button
        type="button"
        onClick={() => setLiked((v) => !v)}
        aria-pressed={liked}
        className={`flex items-center gap-1.5 transition-colors ${
          liked ? 'text-rose-500' : 'hover:text-rose-500'
        }`}
      >
        <HeartIcon filled={liked} className="h-5 w-5" />
        {24 + (liked ? 1 : 0)}
      </button>
      <span className="flex items-center gap-1.5">
        <CommentIcon className="h-5 w-5" /> 6
      </span>
      <span className="flex items-center gap-1.5">
        <ShareIcon className="h-5 w-5" /> 3
      </span>
      <BookmarkIcon className="ml-auto h-5 w-5" />
    </div>
  )
}

const AUDIENCES = [
  {
    id: 'public',
    icon: UsersIcon,
    label: 'Public',
    note: 'Visible sa lahat — kahit sa logged-out visitors at search engines.',
  },
  {
    id: 'followers',
    icon: UsersIcon,
    label: 'Followers',
    note: 'Lalabas lang sa mga taong nag-follow sa’yo.',
  },
  {
    id: 'mutuals',
    icon: LockIcon,
    label: 'Mutuals',
    note: 'Followers mo na fina-follow mo rin — ang closest circle mo.',
  },
] as const

// Audience picker for the Privacy page — the pills actually switch the
// mock post's visibility chip and caption.
export function VisibilityDemo() {
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]['id']>('followers')
  const active = AUDIENCES.find((a) => a.id === audience) ?? AUDIENCES[1]
  const ActiveIcon = active.icon

  return (
    <div className="glass rounded-2xl p-4">
      <div
        role="group"
        aria-label="Post audience"
        className="flex w-fit rounded-full bg-black/5 p-0.5"
      >
        {AUDIENCES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setAudience(id)}
            aria-pressed={audience === id}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              audience === id ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3 rounded-xl border border-neutral-200/60 bg-white/70 p-3">
        <div className="flex items-center gap-2">
          <span className="h-6 w-6 rounded-full bg-gradient-to-br from-accent-400 to-accent-600" />
          <span className="h-1.5 w-16 rounded-full bg-neutral-300" />
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-accent-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-700 ring-1 ring-inset ring-accent-500/20">
            <ActiveIcon className="h-2.5 w-2.5" />
            {active.label}
          </span>
        </div>
        <div className="mt-2 space-y-1">
          <span className="block h-1.5 w-full rounded-full bg-neutral-200" />
          <span className="block h-1.5 w-2/3 rounded-full bg-neutral-200" />
        </div>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-neutral-500">{active.note}</p>
    </div>
  )
}

const TOGGLES = [
  { id: 'privateProfile', icon: LockIcon, label: 'Private profile', defaultOn: false },
  {
    id: 'testimonialReview',
    icon: QuoteIcon,
    label: 'Approve testimonials first',
    defaultOn: true,
  },
  { id: 'discoverable', icon: SearchIcon, label: 'Lumabas sa search', defaultOn: true },
] as const

// Working switches for the Privacy page — flip them to see the controls
// the real settings screen exposes.
export function PrivacyToggles() {
  const [on, setOn] = useState<Record<string, boolean>>(
    Object.fromEntries(TOGGLES.map((t) => [t.id, t.defaultOn])),
  )

  return (
    <div className="glass divide-y divide-black/5 rounded-2xl">
      {TOGGLES.map(({ id, icon: Icon, label }) => (
        <div key={id} className="flex items-center gap-3 px-4 py-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-500/10 text-accent-600">
            <Icon className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 text-sm font-medium text-neutral-700">{label}</span>
          <button
            type="button"
            role="switch"
            aria-checked={on[id]}
            aria-label={label}
            onClick={() => setOn((s) => ({ ...s, [id]: !s[id] }))}
            className={`flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors ${
              on[id] ? 'bg-accent-500' : 'bg-neutral-300'
            }`}
          >
            <span
              className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
                on[id] ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      ))}
    </div>
  )
}

// Knock flow for the Hangouts page — knock, wait for the host, then
// you're in. Resets after a moment so it can be replayed.
export function KnockDemo() {
  const [state, setState] = useState<'idle' | 'waiting' | 'in'>('idle')

  const knock = () => {
    setState('waiting')
    setTimeout(() => {
      setState('in')
      setTimeout(() => setState('idle'), 2600)
    }, 1400)
  }

  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-accent-400 to-accent-600 text-white">
          <HandIcon className="h-4 w-4" />
          {state === 'waiting' && (
            <span className="absolute inset-0 animate-ping rounded-full bg-accent-400/60" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-neutral-800">
            {state === 'idle' && 'Host room — “Tambayan ni Ate Kim”'}
            {state === 'waiting' && 'Knocking…'}
            {state === 'in' && 'Pasok ka na!'}
          </span>
          <span className="block text-xs text-neutral-500">
            {state === 'idle' && '6 mutuals inside · live'}
            {state === 'waiting' && 'Waiting for the host to let you in'}
            {state === 'in' && 'Welcome sa tambayan — naka-mic ka na'}
          </span>
        </span>
        <button
          type="button"
          onClick={knock}
          disabled={state !== 'idle'}
          className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
            state === 'in'
              ? 'bg-emerald-500/15 text-emerald-700'
              : 'btn-primary disabled:opacity-60'
          }`}
        >
          {state === 'idle' && 'Knock'}
          {state === 'waiting' && 'Waiting…'}
          {state === 'in' && (
            <span className="inline-flex items-center gap-1">
              <CheckIcon className="h-3.5 w-3.5" /> Inside
            </span>
          )}
        </button>
      </div>
    </div>
  )
}

// Light/dark preview for the Features page — the segmented control
// actually flips the mini surface.
export function ThemeDemo() {
  const [dark, setDark] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex rounded-full bg-black/5 p-0.5" role="group" aria-label="Theme">
        <button
          type="button"
          onClick={() => setDark(false)}
          aria-pressed={!dark}
          className={`flex flex-1 items-center justify-center rounded-full py-1 transition-colors ${
            dark ? 'text-neutral-400' : 'bg-white text-accent-600 shadow-sm'
          }`}
        >
          <SunIcon className="h-2.5 w-2.5" />
        </button>
        <button
          type="button"
          onClick={() => setDark(true)}
          aria-pressed={dark}
          className={`flex flex-1 items-center justify-center rounded-full py-1 transition-colors ${
            dark ? 'bg-neutral-800 text-amber-300 shadow-sm' : 'text-neutral-400'
          }`}
        >
          <MoonIcon className="h-2.5 w-2.5" />
        </button>
      </div>
      <div
        className={`rounded-lg border p-1.5 transition-colors ${
          dark ? 'border-neutral-700 bg-neutral-800' : 'border-neutral-200/60 bg-white/90'
        }`}
      >
        <span
          className={`block h-1.5 w-5 rounded-full ${dark ? 'bg-neutral-500' : 'bg-neutral-300'}`}
        />
        <span
          className={`mt-1 block h-1.5 w-8 rounded-full ${dark ? 'bg-neutral-600' : 'bg-neutral-200'}`}
        />
        <span
          className={`mt-1 block h-1.5 w-6 rounded-full ${dark ? 'bg-neutral-600' : 'bg-neutral-200'}`}
        />
      </div>
    </div>
  )
}
