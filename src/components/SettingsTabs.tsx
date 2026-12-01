'use client'

import type { ReactNode } from 'react'

import { SETTINGS_TABS, type SettingsTab } from '@/lib/tabs'

import { LockIcon, SettingsIcon, UserIcon } from './icons'
import { useUrlTab } from './useUrlTab'

const TABS = [
  { id: 'profile', label: 'Profile', icon: UserIcon },
  { id: 'privacy', label: 'Privacy', icon: LockIcon },
  { id: 'account', label: 'Account', icon: SettingsIcon },
] as const

type Tab = SettingsTab

const THUMB_POSITION: Record<Tab, string> = {
  profile: 'translate-x-0',
  privacy: 'translate-x-full',
  account: 'translate-x-[200%]',
}

export function SettingsTabs({
  profile,
  privacy,
  account,
  initialTab,
}: {
  profile: ReactNode
  privacy: ReactNode
  account: ReactNode
  initialTab?: Tab
}) {
  // ?tab= persists the selection across refreshes.
  const [tab, setTab] = useUrlTab(SETTINGS_TABS, 'profile', initialTab)
  const panels: Record<Tab, ReactNode> = { profile, privacy, account }

  return (
    <div>
      {/* Sticky on mobile — pins under the header (--chrome-clearance) and
          floats rounded at the screen top while the chrome auto-hides,
          same as HomeTabs/ProfileTabs. */}
      <div className="chrome-float max-sm:sticky max-sm:top-[var(--chrome-clearance)] max-sm:z-30">
        <div className="glass bleed-x relative flex rounded-full p-1" role="tablist" aria-label="Settings">
        {/* Sliding gradient thumb — same pattern as HomeTabs / ProfileTabs */}
        <span
          aria-hidden
          className={`absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full bg-gradient-to-br from-accent-500 to-accent-600 shadow-md shadow-accent-600/30 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out ${THUMB_POSITION[tab]}`}
        />
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            id={`settings-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`settings-panel-${id}`}
            onClick={() => setTab(id)}
            className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-sm font-semibold transition-colors duration-300 ${
              tab === id ? 'text-white' : 'text-neutral-500 hover:text-neutral-700'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
        </div>
      </div>

      {/* Panels stay mounted so form state survives tab switches */}
      {TABS.map(({ id }) => (
        <div
          key={id}
          role="tabpanel"
          id={`settings-panel-${id}`}
          aria-labelledby={`settings-tab-${id}`}
          hidden={tab !== id}
          className="mt-5 flex flex-col gap-6"
        >
          {panels[id]}
        </div>
      ))}
    </div>
  )
}
