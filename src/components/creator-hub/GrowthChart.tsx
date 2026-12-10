'use client'

import { useState } from 'react'

import { formatCount } from '@/lib/format'

// Diverging weekly bars — new subscribers rise above the baseline, ended
// ones drop below it, both on one scale so the net trend reads at a glance.
// Tap (or hover) a week to read its exact numbers in the footer — hover-only
// tooltips don't work on touch screens.
export function GrowthChart({
  data,
  churned,
  labels,
}: {
  data: number[]
  churned: number[]
  labels: string[]
}) {
  const [selected, setSelected] = useState<number | null>(null)
  const max = Math.max(...data, ...churned, 1)
  const totalNew = data.reduce((a, b) => a + b, 0)
  const totalChurned = churned.reduce((a, b) => a + b, 0)
  const net = totalNew - totalChurned

  return (
    <div className="glass bleed-x rounded-2xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-neutral-800">Subscriber growth</p>
          <p className="mt-0.5 text-xs text-neutral-500">Last 12 weeks</p>
        </div>
        <div className="shrink-0 text-right">
          <p
            className={`text-lg font-bold leading-tight tabular-nums ${net >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}
          >
            {net >= 0 ? '+' : '−'}
            {formatCount(Math.abs(net))} net
          </p>
          <p className="text-[11px] text-neutral-500">
            +{formatCount(totalNew)} · −{formatCount(totalChurned)}
          </p>
        </div>
      </div>

      <div className="mt-4 flex gap-1 sm:gap-1.5" onMouseLeave={() => setSelected(null)}>
        {data.map((count, i) => {
          const active = selected === i
          const dimmed = selected !== null && !active
          return (
            <button
              key={i}
              type="button"
              onClick={() => setSelected(i)}
              onMouseEnter={() => setSelected(i)}
              aria-pressed={active}
              aria-label={`Week of ${labels[i]}: ${count} new, ${churned[i]} ended`}
              className={`flex flex-1 touch-manipulation flex-col transition-opacity ${dimmed ? 'opacity-40' : ''}`}
            >
              <span className="flex h-20 w-full flex-col justify-end">
                <span
                  className={`block w-full rounded-t-md bg-gradient-to-t from-accent-500/25 ${active ? 'to-accent-500/90' : 'to-accent-500/60'}`}
                  style={{ height: `${Math.max((count / max) * 100, count ? 6 : 2)}%` }}
                />
              </span>
              <span className="block h-px w-full bg-black/10 dark:bg-white/15" />
              <span className="block h-8 w-full">
                <span
                  className="block w-full rounded-b-md bg-gradient-to-b from-red-400/50 to-red-400/20"
                  style={{ height: `${(churned[i] / max) * 250}%`, maxHeight: '100%' }}
                />
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-2 flex justify-between text-[10px] font-medium text-neutral-400">
        <span>{labels[0]}</span>
        <span>{labels[Math.floor(labels.length / 2)]}</span>
        <span>{labels[labels.length - 1]}</span>
      </div>

      {/* Footer: selected week's numbers, or the legend */}
      <div className="mt-3 flex min-h-6 items-center border-t border-black/5 pt-3 text-xs dark:border-white/10">
        {selected !== null ? (
          <p className="text-neutral-600 dark:text-neutral-300">
            <span className="font-semibold text-neutral-800">Week of {labels[selected]}</span>
            {' · '}
            <span className="font-semibold text-accent-600 dark:text-accent-400">
              +{data[selected]} new
            </span>
            {' · '}
            <span className="font-semibold text-red-500">−{churned[selected]} ended</span>
          </p>
        ) : (
          <div className="flex items-center gap-4 text-[11px] font-medium text-neutral-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-accent-500/60" /> New
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-red-400/50" /> Ended
            </span>
            <span className="text-neutral-400">Tap a week for details</span>
          </div>
        )}
      </div>
    </div>
  )
}
