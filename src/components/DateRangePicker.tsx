'use client'

import { useState } from 'react'

import { ChevronLeftIcon, ChevronRightIcon } from './icons'

const key = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const parse = (k: string) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

// Compact month-grid range picker — replaces the native input[type=date]
// (which renders oversized on iOS) for the feed date filter. The first tap
// sets From, the second sets To — picking an earlier day restarts the
// range, picking the same day twice selects a single day. Apply commits
// both bounds at once (the feed refetches once, not per tap); Clear wipes.
export function DateRangePicker({
  from,
  to,
  onApplyAction,
  onClearAction,
}: {
  // YYYY-MM-DD strings ('' = unset), matching the ?from=/?to= URL params.
  from: string
  to: string
  onApplyAction: (from: string, to: string) => void
  onClearAction: () => void
}) {
  const [draftFrom, setDraftFrom] = useState(from)
  const [draftTo, setDraftTo] = useState(to)
  const [month, setMonth] = useState(() => {
    const base = from ? parse(from) : new Date()
    return new Date(base.getFullYear(), base.getMonth(), 1)
  })

  const year = month.getFullYear()
  const monthIdx = month.getMonth()
  const lead = new Date(year, monthIdx, 1).getDay()
  const days = new Date(year, monthIdx + 1, 0).getDate()
  const todayKey = key(new Date())

  const pick = (k: string) => {
    if (!draftFrom || draftTo) {
      setDraftFrom(k)
      setDraftTo('')
    } else if (k < draftFrom) {
      setDraftFrom(k)
    } else {
      setDraftTo(k)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between px-1 pb-1.5">
        <p className="text-xs font-semibold text-neutral-700">
          {month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </p>
        <div className="flex gap-0.5">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setMonth(new Date(year, monthIdx - 1, 1))}
            className="flex h-6 w-6 items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-white/70 hover:text-neutral-800"
          >
            <ChevronLeftIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setMonth(new Date(year, monthIdx + 1, 1))}
            className="flex h-6 w-6 items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-white/70 hover:text-neutral-800"
          >
            <ChevronRightIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-0.5 px-0.5">
        {WEEKDAYS.map((d) => (
          <span
            key={d}
            className="py-0.5 text-center text-[9px] font-semibold uppercase text-neutral-400"
          >
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const k = key(new Date(year, monthIdx, i + 1))
          const isEnd = k === draftFrom || k === draftTo
          const inRange = Boolean(draftFrom && draftTo && k > draftFrom && k < draftTo)
          return (
            <button
              key={k}
              type="button"
              aria-pressed={isEnd}
              onClick={() => pick(k)}
              className={`flex h-7 items-center justify-center rounded-full text-[11px] font-medium transition-colors active:scale-95 ${
                isEnd
                  ? 'bg-accent-600 text-white'
                  : inRange
                    ? 'bg-accent-500/15 text-accent-800'
                    : `text-neutral-600 hover:bg-accent-500/15 ${k === todayKey ? 'ring-1 ring-inset ring-accent-500/40' : ''}`
              }`}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex gap-1.5 px-0.5">
        <button
          type="button"
          onClick={onClearAction}
          className="flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-neutral-500 transition-colors hover:bg-white/70 hover:text-neutral-800"
        >
          Clear
        </button>
        <button
          type="button"
          disabled={!draftFrom}
          onClick={() => onApplyAction(draftFrom, draftTo)}
          className="btn-primary flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold disabled:opacity-50"
        >
          Apply
        </button>
      </div>
    </div>
  )
}
