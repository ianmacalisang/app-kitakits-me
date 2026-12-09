'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FlagIcon,
  HomeIcon,
  LockIcon,
  MicIcon,
  SparklesIcon,
  UsersIcon,
  WalletIcon,
} from './icons'

const NAV_ICONS = {
  home: HomeIcon,
  sparkles: SparklesIcon,
  mic: MicIcon,
  flag: FlagIcon,
  lock: LockIcon,
  wallet: WalletIcon,
  users: UsersIcon,
}

export type PlatformNavItem = {
  href: string
  label: string
  description?: string
  icon?: keyof typeof NAV_ICONS
}

// Side navigation for the /platform pages — a horizontal pill strip on
// mobile, a sticky sidebar on lg+ with a one-line description per entry.
// The active entry follows the current pathname.
export function PlatformNav({ items }: { items: PlatformNavItem[] }) {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Platform pages"
      className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:glass lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:rounded-3xl lg:p-2"
    >
      {items.map((item) => {
        const active = pathname === item.href
        const Icon = item.icon ? NAV_ICONS[item.icon] : null
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`group flex shrink-0 items-center gap-2.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all lg:rounded-2xl lg:px-2.5 lg:py-2 ${
              active
                ? 'bg-neutral-900 text-white shadow-md shadow-neutral-900/20'
                : 'border border-black/5 bg-white/70 text-neutral-600 hover:bg-white hover:text-neutral-900 lg:border-transparent lg:bg-transparent lg:hover:bg-black/5'
            }`}
          >
            {Icon && (
              <span
                className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors lg:flex ${
                  active ? 'bg-white/15 text-white' : 'bg-black/5 text-neutral-500'
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
            )}
            <span className="min-w-0">
              <span className="block lg:text-[13px]">{item.label}</span>
              {item.description && (
                <span
                  className={`mt-0.5 hidden truncate text-[11px] font-normal leading-snug lg:block ${
                    active ? 'text-white/60' : 'text-neutral-400'
                  }`}
                >
                  {item.description}
                </span>
              )}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}

// Previous / next links at the foot of each /platform page, so the
// section reads like a short guide.
export function PlatformPager({ items }: { items: PlatformNavItem[] }) {
  const pathname = usePathname()
  const index = items.findIndex((item) => item.href === pathname)
  if (index === -1) return null
  const prev = items[index - 1]
  const next = items[index + 1]

  return (
    <nav
      aria-label="Platform pager"
      className="mt-12 grid gap-2 border-t border-black/5 pt-6 sm:grid-cols-2"
    >
      {prev ? (
        <Link
          href={prev.href}
          className="glass group flex items-center gap-3 rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:shadow-lg"
        >
          <ChevronLeftIcon className="h-4 w-4 shrink-0 text-neutral-400 transition-transform group-hover:-translate-x-0.5" />
          <span className="min-w-0">
            <span className="block text-[11px] font-semibold uppercase tracking-widest text-neutral-400">
              Previous
            </span>
            <span className="block truncate text-sm font-bold text-neutral-900">{prev.label}</span>
          </span>
        </Link>
      ) : (
        <span className="hidden sm:block" />
      )}
      {next && (
        <Link
          href={next.href}
          className="glass group flex items-center justify-end gap-3 rounded-2xl p-4 text-right transition-all hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="min-w-0">
            <span className="block text-[11px] font-semibold uppercase tracking-widest text-neutral-400">
              Next
            </span>
            <span className="block truncate text-sm font-bold text-neutral-900">{next.label}</span>
          </span>
          <ChevronRightIcon className="h-4 w-4 shrink-0 text-neutral-400 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </nav>
  )
}
