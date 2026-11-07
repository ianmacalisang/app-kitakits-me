'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { updateTheme } from '@/actions/users'

import { ChangePasswordForm } from './forms'
import { ChevronDownIcon, LockIcon, MoonIcon, SunIcon } from './icons'
import { SegmentedControl, SettingsRow } from './SettingsSection'

type Theme = 'light' | 'dark'

const THEMES = [
  { value: 'light', label: 'Light', icon: SunIcon },
  { value: 'dark', label: 'Dark', icon: MoonIcon },
] as const

const applyTheme = (theme: 'light' | 'dark' | 'system') => {
  document.documentElement.classList.toggle(
    'dark',
    theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches),
  )
  document.documentElement.setAttribute('data-theme', theme)
}

export function AppearanceSettings({ initial }: { initial: 'light' | 'dark' | 'system' }) {
  const router = useRouter()
  const [theme, setTheme] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const choose = (next: Theme) => {
    const prev = theme
    setTheme(next)
    setError(null)
    applyTheme(next)
    startTransition(async () => {
      const res = await updateTheme(next)
      if (res?.error) {
        setTheme(prev)
        applyTheme(prev)
        setError(res.error)
        return
      }
      // Re-render the layout so the nav menu's theme picker matches.
      router.refresh()
    })
  }

  return (
    <SettingsRow
      icon={theme === 'dark' ? MoonIcon : SunIcon}
      title="Theme"
      description={
        error ? <span className="text-red-600">{error}</span> : 'Choose how Kitakits looks to you.'
      }
    >
      <SegmentedControl
        label="Theme"
        value={theme === 'system' ? null : theme}
        options={THEMES}
        onChangeAction={choose}
        disabled={pending}
      />
    </SettingsRow>
  )
}

export function PasswordSettings() {
  const [open, setOpen] = useState(false)

  return (
    <SettingsRow
      icon={LockIcon}
      title="Password"
      description="Update the password you use to log in."
      action={
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="change-password-panel"
          className="flex items-center gap-1 rounded-full bg-black/5 px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-black/10"
        >
          {open ? 'Cancel' : 'Change'}
          <ChevronDownIcon
            className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          />
        </button>
      }
    >
      {open && (
        <div id="change-password-panel">
          <ChangePasswordForm />
        </div>
      )}
    </SettingsRow>
  )
}
