'use client'

import { useState } from 'react'

import { ChevronRightIcon, TrendingUpIcon } from '@/components/icons'
import { CREATOR_PRICE_POINTS, PAYOUT_MINIMUM_PHP } from '@/lib/subscription'

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`

const MAX_SUBS = 500

// Interactive "how much could I earn" estimate for the Creator Hub upsell.
// feePercent comes from the server page — creatorSubs.ts pulls in drizzle and
// can't be imported client-side.
export function EarningsCalculator({
  feePercent,
  initialPrice = CREATOR_PRICE_POINTS[1],
  initialSubs = 25,
  ctaHref = '#plans',
  ctaLabel = 'I-unlock ang Creator tools',
}: {
  feePercent: number
  initialPrice?: number
  initialSubs?: number
  ctaHref?: string
  ctaLabel?: string
}) {
  const [price, setPrice] = useState<number>(initialPrice)
  const [subs, setSubs] = useState(Math.min(MAX_SUBS, Math.max(1, Math.round(initialSubs))))

  const gross = price * subs
  const fee = Math.round(gross * feePercent) / 100
  const net = Math.round((gross - fee) * 100) / 100
  const fill = ((subs - 1) / (MAX_SUBS - 1)) * 100

  return (
    <div className="glass bleed-x overflow-hidden rounded-3xl">
      <div className="grid gap-6 p-5 sm:grid-cols-2 sm:p-6">
        <div className="flex flex-col gap-5">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              Presyo mo kada buwan
            </span>
            <div className="grid grid-cols-3 gap-2">
              {CREATOR_PRICE_POINTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPrice(p)}
                  aria-pressed={price === p}
                  className={`rounded-2xl px-3 py-3 text-center text-base font-bold tabular-nums ring-1 ring-inset transition-all ${
                    price === p
                      ? 'bg-accent-500/10 text-accent-700 ring-accent-500/40 dark:text-accent-300'
                      : 'bg-black/[0.03] text-neutral-500 ring-black/5 hover:text-neutral-700 dark:bg-white/5 dark:text-neutral-400'
                  }`}
                >
                  ₱{p}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="mb-1.5 flex items-baseline justify-between text-xs font-medium text-neutral-600 dark:text-neutral-400">
              Ilang subscribers
              <span className="text-lg font-bold tabular-nums text-neutral-900">{subs}</span>
            </span>
            <input
              type="range"
              min={1}
              max={MAX_SUBS}
              value={subs}
              onChange={(e) => setSubs(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full accent-accent-600"
              style={{
                background: `linear-gradient(to right, var(--color-accent-500) ${fill}%, rgb(0 0 0 / 0.08) ${fill}%)`,
              }}
            />
            <span className="mt-1 flex justify-between text-[10px] font-medium text-neutral-400">
              <span>1</span>
              <span>{MAX_SUBS}</span>
            </span>
          </label>
        </div>

        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-accent-600 via-accent-900 to-accent-950 p-5 text-white shadow-lg shadow-accent-950/20">
          <span
            className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/10 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-white/60">
              <TrendingUpIcon className="h-3.5 w-3.5" />
              Tantiyang kita kada buwan
            </span>
            <p className="mt-3 text-4xl font-bold tracking-tight tabular-nums" aria-live="polite">
              {peso(net)}
            </p>
            <p className="mt-1 text-sm text-white/60">≈ {peso(net * 12)} kada taon</p>
          </div>
          <dl className="relative mt-5 space-y-1.5 border-t border-white/10 pt-4 text-xs text-white/70">
            <div className="flex justify-between">
              <dt>
                {subs} × ₱{price}
              </dt>
              <dd className="tabular-nums">{peso(gross)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Platform fee ({feePercent}%)</dt>
              <dd className="tabular-nums">−{peso(fee)}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/5 px-5 py-4 sm:px-6">
        <p className="min-w-0 flex-1 basis-56 text-[11px] leading-relaxed text-neutral-500">
          Estimate lang bago ang app store fees. Monthly ang payout once umabot ng{' '}
          {peso(PAYOUT_MINIMUM_PHP)}.
        </p>
        <a
          href={ctaHref}
          className="btn-primary group inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm"
        >
          {ctaLabel}
          <ChevronRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </a>
      </div>
    </div>
  )
}
