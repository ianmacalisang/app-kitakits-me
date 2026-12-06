'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { CATEGORY_TINTS, POST_CATEGORIES, type PostCategory } from '@/lib/categories'

import { CATEGORY_ICONS } from './CategoryChip'
import { ChevronLeftIcon, ChevronRightIcon } from './icons'

export function CategoryPicker({
  value,
  onChange,
  compact = false,
}: {
  value: PostCategory | null
  onChange: (value: PostCategory | null) => void
  // Compact drops the "Category" caption — the chips alone when vertical
  // space is tight (e.g. inside the composer card).
  compact?: boolean
}) {
  const railRef = useRef<HTMLDivElement>(null)
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(false)

  const updateEdges = useCallback(() => {
    const el = railRef.current
    if (!el) return
    setCanLeft(el.scrollLeft > 2)
    setCanRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 2)
  }, [])

  useEffect(() => {
    updateEdges()
    window.addEventListener('resize', updateEdges)
    return () => window.removeEventListener('resize', updateEdges)
  }, [updateEdges])

  const scrollBy = (dir: 1 | -1) => {
    const el = railRef.current
    el?.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: 'smooth' })
  }

  return (
    <div>
      {!compact && (
        <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-400">
          Category
        </p>
      )}
      <div className={`relative ${compact ? '' : 'mt-1.5'}`}>
        <div
          ref={railRef}
          onScroll={updateEdges}
          className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto scroll-smooth px-1 pb-0.5 pt-0.5"
        >
          {POST_CATEGORIES.map((c) => {
            const active = value === c.value
            const tint = CATEGORY_TINTS[c.tint]
            const Icon = CATEGORY_ICONS[c.icon]
            return (
              <button
                key={c.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange(c.value)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-all active:scale-95 sm:py-1.5 ${
                  active ? tint.chipActive : tint.chip
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {c.label}
              </button>
            )
          })}
        </div>

        {canLeft && (
          <button
            type="button"
            onClick={() => scrollBy(-1)}
            aria-label="Scroll categories left"
            className="glass absolute -left-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full shadow-sm"
          >
            <ChevronLeftIcon className="h-3.5 w-3.5" />
          </button>
        )}
        {canRight && (
          <button
            type="button"
            onClick={() => scrollBy(1)}
            aria-label="Scroll categories right"
            className="glass absolute -right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full shadow-sm"
          >
            <ChevronRightIcon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}
