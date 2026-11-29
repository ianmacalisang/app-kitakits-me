'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export type PlatformNavItem = { href: string; label: string; description?: string }

// Side navigation for the /platform pages — a horizontal pill strip on
// mobile, a sticky sidebar on lg+ with a one-line description per entry.
// The active entry follows the current pathname.
export function PlatformNav({ items }: { items: PlatformNavItem[] }) {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Platform pages"
      className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0"
    >
      <p className="mb-3 hidden text-[11px] font-semibold uppercase tracking-widest text-neutral-400 lg:block">
        On this page
      </p>
      {items.map((item) => {
        const active = pathname === item.href
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors lg:rounded-xl lg:px-3 lg:py-2 ${
              active
                ? 'bg-accent-500/10 text-accent-700'
                : 'text-neutral-500 hover:bg-black/5 hover:text-neutral-800'
            }`}
          >
            <span className="block lg:text-[13px]">{item.label}</span>
            {item.description && (
              <span
                className={`mt-0.5 hidden text-[11px] font-normal leading-snug lg:block ${
                  active ? 'text-accent-600/80' : 'text-neutral-400'
                }`}
              >
                {item.description}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
