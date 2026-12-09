'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import { ChevronRightIcon } from '@/components/icons'

// Mobile-only signup bar pinned to the bottom of the landing page. It slides
// in once the hero's claim box scrolls out of view and steps aside again
// while the closing CTA (which carries its own claim box) is on screen, so
// there's always exactly one signup ask within thumb reach.
export function StickySignupBar({
  heroId,
  closingId,
}: {
  heroId: string
  closingId: string
}) {
  const [heroVisible, setHeroVisible] = useState(true)
  const [closingVisible, setClosingVisible] = useState(false)

  useEffect(() => {
    const hero = document.getElementById(heroId)
    const closing = document.getElementById(closingId)
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === hero) setHeroVisible(entry.isIntersecting)
        if (entry.target === closing) setClosingVisible(entry.isIntersecting)
      }
    })
    if (hero) observer.observe(hero)
    if (closing) observer.observe(closing)
    return () => observer.disconnect()
  }, [heroId, closingId])

  const show = !heroVisible && !closingVisible

  return (
    <div
      aria-hidden={!show}
      inert={!show || undefined}
      className={`fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 transition-all duration-300 sm:hidden ${
        show ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-[150%] opacity-0'
      }`}
    >
      <div className="glass flex items-center gap-3 rounded-full py-1.5 pl-5 pr-1.5">
        <p className="min-w-0 flex-1 text-xs leading-tight text-neutral-600">
          <span className="block font-semibold text-neutral-900">Libre forever</span>
          Isang minuto lang
        </p>
        <Link
          href="/register"
          className="btn-primary flex shrink-0 items-center gap-1 rounded-full px-5 py-2.5 text-sm"
        >
          Gumawa ng account
          <ChevronRightIcon className="h-4 w-4" />
        </Link>
      </div>
    </div>
  )
}
