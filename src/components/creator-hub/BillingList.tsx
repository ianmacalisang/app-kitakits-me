'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { SearchIcon } from '@/components/icons'

export interface BillingRow {
  id: number
  name?: string | null
  username: string
  pricePoint: number
  status: string
  since: string
  expiresAt: string
  source?: string | null
}

// Fan subscription statuses → chip copy. Non-expired rows append the
// expiry/renewal date after the label.
const STYLES: Record<string, { label: string; className: string }> = {
  active: {
    label: 'Renews',
    className: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-400',
  },
  canceled: {
    label: 'Ends',
    className: 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400',
  },
  past_due: {
    label: 'Retry',
    className: 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400',
  },
  expired: {
    label: 'Ended',
    className: 'bg-black/[0.04] text-neutral-500 ring-black/5',
  },
}

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'canceled', label: 'Ending' },
  { id: 'past_due', label: 'Past due' },
  { id: 'expired', label: 'Ended' },
] as const

type Filter = (typeof FILTERS)[number]['id']

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// Creator Hub › Billing — status filter chips + name search over the fan
// subscription rows the page already loaded.
export function BillingList({ rows }: { rows: BillingRow[] }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length }
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1
    return c
  }, [rows])

  const q = query.trim().toLowerCase()
  const visible = rows.filter(
    (r) =>
      (filter === 'all' || r.status === filter) &&
      (!q || r.username.toLowerCase().includes(q) || r.name?.toLowerCase().includes(q)),
  )

  if (rows.length === 0) {
    return (
      <div className="glass bleed-x rounded-3xl p-5 text-sm text-neutral-500">
        No subscriber billings yet — rows appear here as fans subscribe.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="bleed-x no-scrollbar flex gap-1.5 overflow-x-auto px-3 sm:px-0">
          {FILTERS.filter((f) => f.id === 'all' || counts[f.id]).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              aria-pressed={filter === id}
              className={`inline-flex min-h-8 shrink-0 touch-manipulation items-center gap-1.5 rounded-full px-3 text-xs font-semibold ring-1 ring-inset transition ${
                filter === id
                  ? 'bg-accent-500/10 text-accent-700 ring-accent-500/40 dark:text-accent-300'
                  : 'bg-black/[0.03] text-neutral-500 ring-black/5 hover:text-neutral-700 dark:bg-white/5'
              }`}
            >
              {label}
              <span className="tabular-nums opacity-70">{counts[id] ?? 0}</span>
            </button>
          ))}
        </div>
        <label className="relative block sm:w-56">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search subscribers"
            aria-label="Search subscribers"
            className="w-full rounded-full bg-black/[0.03] py-2 pl-8 pr-3 text-xs text-neutral-800 ring-1 ring-inset ring-black/5 placeholder:text-neutral-400 focus:outline-none focus:ring-accent-500/40 dark:bg-white/5 dark:text-neutral-100 dark:ring-white/10"
          />
        </label>
      </div>

      {visible.length > 0 ? (
        <div className="glass bleed-x divide-y divide-black/5 overflow-hidden rounded-3xl">
          {visible.map((row) => {
            const style = STYLES[row.status] ?? STYLES.expired
            return (
              <div
                key={row.id}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-black/[0.02] sm:px-5 dark:hover:bg-white/[0.03]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent-500/15 to-accent-500/5 text-xs font-bold text-accent-600 ring-1 ring-inset ring-accent-500/15 dark:text-accent-400">
                  {(row.name || row.username || '?').charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/profile/${row.username}`}
                    className="block truncate text-sm font-medium text-neutral-800 hover:underline"
                  >
                    {row.name || `@${row.username}`}
                  </Link>
                  <span className="block truncate text-xs text-neutral-500">
                    Since {shortDate(row.since)}
                    {row.source === 'manual' ? ' · manual' : ''}
                  </span>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2.5">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${style.className}`}
                  >
                    {STYLES[row.status]?.label ?? row.status}
                    {row.status !== 'expired' && ` · ${shortDate(row.expiresAt)}`}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-neutral-900">
                    ₱{row.pricePoint}/mo
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="glass bleed-x rounded-3xl p-5 text-sm text-neutral-500">
          No subscribers match this filter.
        </div>
      )}
    </div>
  )
}
