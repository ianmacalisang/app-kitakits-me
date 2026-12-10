'use client'

import { useEffect, useState } from 'react'

import { ChevronRightIcon, SparklesIcon } from '@/components/icons'

// Mobile-only floating CTA for the Creator Hub upsell. Sits just above the
// bottom dock and hides once the target plans section is on screen so it
// never covers the purchase buttons.
export function StickySubscribeCta({ targetId, label }: { targetId: string; label: string }) {
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    const target = document.getElementById(targetId)
    if (!target) return
    const observer = new IntersectionObserver(([entry]) => setHidden(entry.isIntersecting), {
      rootMargin: '0px 0px -20% 0px',
    })
    observer.observe(target)
    return () => observer.disconnect()
  }, [targetId])

  return (
    <div
      className={`fixed inset-x-4 bottom-[calc(var(--dock-clearance)+1.75rem)] z-20 sm:hidden motion-safe:transition-all motion-safe:duration-300 ${
        hidden ? 'pointer-events-none invisible translate-y-4 opacity-0' : ''
      }`}
    >
      <a
        href={`#${targetId}`}
        className="flex items-center justify-between gap-2 rounded-full bg-gradient-to-br from-accent-500 to-accent-700 py-2.5 pl-4 pr-3 text-sm font-semibold text-white shadow-xl shadow-accent-900/30 ring-1 ring-inset ring-white/15 active:scale-[0.98]"
      >
        <span className="flex items-center gap-2">
          <SparklesIcon className="h-4 w-4" />
          {label}
        </span>
        <ChevronRightIcon className="h-4 w-4" />
      </a>
    </div>
  )
}
