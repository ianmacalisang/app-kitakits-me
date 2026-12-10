'use client'

import { useState, type ReactNode } from 'react'

import { XIcon } from '@/components/icons'
import { CREATOR_SETUP_DISMISSED_COOKIE } from '@/lib/subscription'

// Wraps the Creator Hub setup guide with a close button. Dismissal is stored
// in a cookie so the server skips rendering it on later visits.
export function DismissibleSetup({ label, children }: { label: string; children: ReactNode }) {
  const [hidden, setHidden] = useState(false)
  if (hidden) return null

  const dismiss = () => {
    document.cookie = `${CREATOR_SETUP_DISMISSED_COOKIE}=1; path=/; max-age=31536000; samesite=lax`
    setHidden(true)
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{label}</h2>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Hide setup guide"
          className="-my-1.5 -mr-1 inline-flex min-h-8 touch-manipulation items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-neutral-400 transition hover:bg-black/[0.04] hover:text-neutral-600 active:bg-black/[0.06] dark:hover:bg-white/5"
        >
          Hide
          <XIcon className="h-3 w-3" />
        </button>
      </div>
      {children}
    </section>
  )
}
