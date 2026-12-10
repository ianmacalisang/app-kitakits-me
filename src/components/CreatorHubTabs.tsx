'use client'

import type { ReactNode } from 'react'

import { CREATOR_HUB_TABS, type CreatorHubTab } from '@/lib/tabs'

import { CardIcon, SettingsIcon, TrendingUpIcon, WalletIcon } from './icons'
import { useUrlTab } from './useUrlTab'

const TABS = [
  { id: 'overview', label: 'Overview', icon: TrendingUpIcon },
  { id: 'payouts', label: 'Payouts', icon: WalletIcon },
  { id: 'billing', label: 'Billing', icon: CardIcon },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
] as const

type Tab = CreatorHubTab

// Creator Hub segmented control — same sliding-thumb pattern as
// SettingsTabs/ProfileTabs. ?tab= persists the selection across refreshes.
export function CreatorHubTabs({
  overview,
  payouts,
  billing,
  settings,
  initialTab,
  badges,
}: {
  overview: ReactNode
  payouts: ReactNode
  billing: ReactNode
  settings: ReactNode
  initialTab?: Tab
  /** Per-tab count pill and/or attention dot. */
  badges?: Partial<Record<Tab, { count?: number; alert?: boolean }>>
}) {
  const [tab, setTab] = useUrlTab(CREATOR_HUB_TABS, 'overview', initialTab)
  const panels: Record<Tab, ReactNode> = { overview, payouts, billing, settings }
  const activeIndex = TABS.findIndex((t) => t.id === tab)

  return (
    <div>
      <div className="chrome-float max-sm:sticky max-sm:top-[var(--chrome-clearance)] max-sm:z-30">
        <div
          className="glass bleed-x relative flex rounded-full p-1"
          role="tablist"
          aria-label="Creator Hub"
        >
          {/* Sliding thumb — equal flex-1 tabs, so each step is 100% of the
              thumb's own width (width inline since tab count varies). */}
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 rounded-full bg-gradient-to-br from-accent-500 to-accent-600 shadow-md shadow-accent-600/30 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
            style={{
              width: `calc(${100 / TABS.length}% - 0.125rem)`,
              transform: `translateX(${activeIndex * 100}%)`,
            }}
          />
          {TABS.map(({ id, label, icon: Icon }) => {
            const badge = badges?.[id]
            const selected = tab === id
            return (
              <button
                key={id}
                role="tab"
                id={`creator-hub-tab-${id}`}
                aria-selected={selected}
                aria-controls={`creator-hub-panel-${id}`}
                onClick={() => setTab(id)}
                className={`relative z-10 flex min-h-9 min-w-0 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-full px-1 py-2 text-xs font-semibold transition-colors duration-300 sm:text-sm ${
                  selected ? 'text-white' : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                {/* Labels always show — on the narrowest phones the icon
                    drops instead, since icon-only tabs are hard to read. */}
                <span className="relative hidden min-[400px]:inline">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="relative min-w-0">
                  <span className="block truncate">{label}</span>
                  {badge?.alert && (
                    <span
                      className="absolute -right-2 -top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500"
                      aria-label="Needs attention"
                    />
                  )}
                </span>
                {badge?.count ? (
                  <span
                    className={`hidden rounded-full px-1.5 text-[10px] font-bold tabular-nums sm:inline ${
                      selected ? 'bg-white/20 text-white' : 'bg-black/[0.06] text-neutral-500 dark:bg-white/10'
                    }`}
                  >
                    {badge.count}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>

      {/* Panels stay mounted so form state survives tab switches */}
      {TABS.map(({ id }) => (
        <div
          key={id}
          role="tabpanel"
          id={`creator-hub-panel-${id}`}
          aria-labelledby={`creator-hub-tab-${id}`}
          hidden={tab !== id}
          className="mt-4 flex flex-col gap-4"
        >
          {panels[id]}
        </div>
      ))}
    </div>
  )
}
