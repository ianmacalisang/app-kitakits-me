'use client'

import { useEffect, useState } from 'react'

// In-page jump nav for long Creator Hub pages — anchor pills that highlight
// the section currently in view. Sticks under the mobile header like the
// other tab pills (.chrome-float).
export function SectionNav({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState(items[0]?.id)

  useEffect(() => {
    const sections = items
      .map(({ id }) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null)
    // A thin band ~30% down the viewport decides which section is "current".
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting)
        if (hit) setActive(hit.target.id)
      },
      { rootMargin: '-30% 0px -65% 0px' },
    )
    sections.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [items])

  return (
    <nav
      aria-label="Mga seksyon"
      className="chrome-float max-sm:sticky max-sm:top-[var(--chrome-clearance)] max-sm:z-30"
    >
      <div className="glass bleed-x no-scrollbar flex gap-1 overflow-x-auto rounded-full p-1">
        {items.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            onClick={() => setActive(id)}
            aria-current={active === id ? 'location' : undefined}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors duration-300 sm:flex-1 sm:text-center ${
              active === id
                ? 'bg-gradient-to-br from-accent-500 to-accent-600 text-white shadow-md shadow-accent-600/30'
                : 'text-neutral-500 hover:text-neutral-700'
            }`}
          >
            {label}
          </a>
        ))}
      </div>
    </nav>
  )
}
