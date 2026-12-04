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
}: {
  overview: ReactNode
  payouts: ReactNode
  billing: ReactNode
  settings: ReactNode
  initialTab?: Tab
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
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              role="tab"
              id={`creator-hub-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`creator-hub-panel-${id}`}
              onClick={() => setTab(id)}
              className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-sm font-semibold transition-colors duration-300 ${
                tab === id ? 'text-white' : 'text-neutral-500 hover:text-neutral-700'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden min-[400px]:inline sm:inline">{label}</span>
            </button>
          ))}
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
          className="mt-5 flex flex-col gap-5"
        >
          {panels[id]}
        </div>
      ))}
    </div>
  )
}
