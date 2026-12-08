'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'

import { logout } from '@/actions/auth'
import { getNavBadgeCounts } from '@/actions/nav'
import { searchUsers, updateTheme } from '@/actions/users'
import { LIVE_EVENT, type LiveEventDetail } from '@/lib/events'
import { deletePushToken } from '@/lib/pushToken'
import type { PostVisibility, UserCardData } from '@/lib/serialize'

import { Avatar } from './Avatar'
import { BrandMark } from './Branding'
import { ChatMenu } from './chat/ChatMenu'
import { CreatePost } from './CreatePost'
import { CreatorMark } from './CreatorMark'
import { FollowButton } from './FollowButton'
import { NotificationsMenu } from './NotificationsMenu'
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  CompassIcon,
  ComposeIcon,
  HomeIcon,
  LogoutIcon,
  MailboxIcon,
  MoonIcon,
  QuestionIcon,
  SearchIcon,
  SettingsIcon,
  StarIcon,
  SunIcon,
  TestimonialIcon,
  UsersIcon,
  XIcon,
} from './icons'
import { Spinner } from './Spinner'

type Theme = 'light' | 'dark' | 'system'

const THEME_ICONS: Record<'light' | 'dark', typeof SunIcon> = {
  light: SunIcon,
  dark: MoonIcon,
}

// Fallback cadence — badge changes arrive instantly via the pushed 'badges'
// live event; this interval only covers a dead/missing socket.
const NAV_POLL_MS = 60_000

// A router.refresh() that lands while streamed Suspense boundaries are still
// hydrating re-renders them with fresh props; when the data moved since SSR
// (e.g. the mutuals rail reordered), React flags a hydration mismatch and
// regenerates the tree. Hold badge-driven refreshes briefly after mount —
// badge counts themselves still update instantly via setBadges.
const REFRESH_GRACE_MS = 4_000

interface AppNavProps {
  name: string
  username: string
  avatarUrl?: string
  unreadCount: number
  unreadMailCount: number
  pendingTestimonialCount: number
  theme: Theme
  defaultPostVisibility: PostVisibility
  canPostSubscribers?: boolean
  isCreator?: boolean
}

function Logo() {
  return (
    <Link
      href="/home"
      className="flex shrink-0 items-center max-sm:group-has-[[role=search]:focus-within]/header:hidden"
    >
      <BrandMark size="sm" />
    </Link>
  )
}

function HeaderSearch() {
  const router = useRouter()
  const [value, setValue] = useState('')
  const [results, setResults] = useState<UserCardData[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [pending, startTransition] = useTransition()
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const boxRef = useRef<HTMLFormElement>(null)
  const overlayInputRef = useRef<HTMLInputElement>(null)
  // Latest input value — lets an in-flight request detect it's been
  // superseded and drop its results.
  const queryRef = useRef('')

  // Keep the mobile view mounted after the first open so it can slide back
  // out; its mirrored input takes focus so typing continues seamlessly.
  const [touched, setTouched] = useState(false)
  if (open && !touched) setTouched(true)
  useEffect(() => {
    if (open) overlayInputRef.current?.focus()
  }, [open])

  // Close the autocomplete dropdown when clicking outside of it.
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const go = (href: string) => {
    setOpen(false)
    router.push(href)
  }

  const submit = () => {
    const q = value.trim()
    go(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore')
  }

  const handleChange = (next: string) => {
    setValue(next)
    queryRef.current = next
    setActive(-1)
    if (timer.current) clearTimeout(timer.current)
    const q = next.trim()
    if (!q) {
      setResults([])
      setOpen(false)
      return
    }
    // Only fire once typing has settled; a response that lands after the
    // input moved on is discarded.
    timer.current = setTimeout(() => {
      startTransition(async () => {
        const result = await searchUsers(q, 1)
        if (queryRef.current.trim() !== q) return
        setResults(result.items.slice(0, 6))
        setOpen(true)
      })
    }, 450)
  }

  const clear = () => {
    setValue('')
    queryRef.current = ''
    setResults([])
    setOpen(false)
    if (timer.current) clearTimeout(timer.current)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false)
      return
    }
    if (!open) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, -1))
    } else if (e.key === 'Enter' && results[active]) {
      e.preventDefault()
      go(`/profile/${results[active].username}`)
    }
  }

  return (
    <form
      ref={boxRef}
      role="search"
      data-search-open={open || undefined}
      className="relative mx-2 min-w-0 flex-1 max-sm:group-has-[[role=search]:focus-within]/header:mx-0"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-neutral-400" />
      <input
        type="search"
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (value.trim() && results.length) setOpen(true)
        }}
        placeholder="Search"
        aria-label="Search"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        aria-controls="header-search-results"
        aria-activedescendant={
          active >= 0 && results[active] ? `header-search-option-${results[active].id}` : undefined
        }
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        enterKeyHint="search"
        className="glass-input h-9 rounded-full py-0 pl-10 pr-9 text-sm"
      />
      <span className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center">
        {pending ? (
          <Spinner className="h-4 w-4 text-neutral-400" />
        ) : value ? (
          <button
            type="button"
            onClick={clear}
            aria-label="Clear search"
            className="flex h-5 w-5 items-center justify-center rounded-full bg-neutral-300/80 text-white transition-colors hover:bg-neutral-400"
          >
            <XIcon className="h-3 w-3" />
          </button>
        ) : null}
      </span>

      {touched && (
        <div
          // Below sm this is a full-screen view that slides in from the
          // right over the chrome, with a back button + mirrored input.
          // The glass header's backdrop-filter makes it the containing
          // block for fixed descendants, so the viewport-covering bounds
          // are expressed against the header box: top-0 is the screen top
          // (header is flush at top-0 on mobile) and the negative bottom
          // stretches it to the screen's bottom edge.
          className={`glass-pop fixed inset-x-0 top-0 bottom-[calc(100%-100dvh)] z-40 flex flex-col overflow-hidden rounded-none motion-safe:transition motion-safe:duration-300 motion-safe:ease-out max-sm:shadow-none sm:absolute sm:bottom-auto sm:inset-x-0 sm:top-full sm:mt-[18px] sm:h-auto sm:max-h-[calc(100dvh-10rem)] sm:rounded-2xl sm:origin-top ${
            open
              ? 'pointer-events-auto max-sm:motion-safe:animate-view-in sm:motion-safe:animate-menu-pop'
              : 'pointer-events-none invisible translate-x-full sm:hidden'
          }`}
        >
          {/* Mobile top bar — back pops the view; the mirrored field keeps
              focus so typing (and the soft keyboard) continue inside the
              overlay. Hidden on sm+ where the dropdown hugs the input. */}
          <div className="hidden items-center gap-2 border-b border-black/5 px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] max-sm:flex dark:border-white/10">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Back"
              className="-ml-1 shrink-0 rounded-full p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-white/10 dark:hover:text-neutral-100"
            >
              <ChevronLeftIcon className="h-6 w-6" />
            </button>
            <div className="relative min-w-0 flex-1">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                ref={overlayInputRef}
                type="search"
                value={value}
                onChange={(e) => handleChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search"
                aria-label="Search"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="search"
                className="glass-input h-10 rounded-full py-0 pl-10 pr-4 text-sm"
              />
            </div>
          </div>
          <div
            id="header-search-results"
            role="listbox"
            className="min-h-0 flex-1 overflow-y-auto p-1.5"
          >
          {pending && results.length === 0 ? (
            <div className="flex h-full items-center justify-center py-4">
              <Spinner className="h-4 w-4 text-neutral-400" />
            </div>
          ) : (
            <>
              {results.map((user, i) => (
                <div
                  key={user.id}
                  id={`header-search-option-${user.id}`}
                  role="option"
                  aria-selected={active === i}
                  onClick={() => go(`/profile/${user.username}`)}
                  onMouseEnter={() => setActive(i)}
                  className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left transition-colors ${
                    active === i ? 'bg-white/70' : 'hover:bg-white/70'
                  }`}
                >
                  <Avatar src={user.avatarUrl} name={user.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 truncate text-sm font-semibold leading-tight">
                      <span className="truncate">{user.name}</span>
                      {user.isCreator && <CreatorMark />}
                    </span>
                    <span className="block truncate text-xs leading-tight text-neutral-500">
                      @{user.username}
                    </span>
                  </span>
                  {!user.isSelf && (
                    <span onClick={(e) => e.stopPropagation()}>
                      <FollowButton targetUserId={user.id} initialFollowing={user.isFollowing} />
                    </span>
                  )}
                </div>
              ))}
              {results.length === 0 && (
                <div className="flex items-center gap-2.5 px-3 py-2 text-sm text-neutral-500">
                  <UsersIcon className="h-4 w-4 shrink-0 text-neutral-400" />
                  No people found.
                </div>
              )}
              <button
                type="button"
                onClick={submit}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-neutral-600 transition-colors hover:bg-white/70"
              >
                <SearchIcon className="h-4 w-4 shrink-0 text-neutral-400" />
                <span className="truncate">
                  Search for <span className="font-semibold">“{value.trim()}”</span>
                </span>
              </button>
            </>
          )}
          </div>
        </div>
      )}
    </form>
  )
}

export function AppNav({
  name,
  username,
  avatarUrl,
  unreadCount,
  unreadMailCount,
  pendingTestimonialCount,
  theme: themeProp,
  defaultPostVisibility,
  canPostSubscribers,
  isCreator,
}: AppNavProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  // The dropdown lives outside the glass header (whose backdrop-filter would
  // otherwise become its containing block), so outside clicks have to check
  // it separately from the avatar button.
  const menuPopRef = useRef<HTMLDivElement>(null)
  const [theme, setTheme] = useState<Theme>(themeProp)

  // Keep the selector in sync when the server-rendered prop changes.
  const [prevThemeProp, setPrevThemeProp] = useState(themeProp)
  if (prevThemeProp !== themeProp) {
    setPrevThemeProp(themeProp)
    setTheme(themeProp)
  }

  // Badge counts live in state so polling can bump them without a server
  // re-render; fresh props (router.refresh) still win when they land.
  const [badges, setBadges] = useState({
    unread: unreadCount,
    unreadMail: unreadMailCount,
    pendingTestimonials: pendingTestimonialCount,
  })
  const [prevBadgeProps, setPrevBadgeProps] = useState({
    unreadCount,
    unreadMailCount,
    pendingTestimonialCount,
  })
  if (
    prevBadgeProps.unreadCount !== unreadCount ||
    prevBadgeProps.unreadMailCount !== unreadMailCount ||
    prevBadgeProps.pendingTestimonialCount !== pendingTestimonialCount
  ) {
    setPrevBadgeProps({ unreadCount, unreadMailCount, pendingTestimonialCount })
    setBadges({
      unread: unreadCount,
      unreadMail: unreadMailCount,
      pendingTestimonials: pendingTestimonialCount,
    })
  }

  // Baseline for "is this new?" detection across polls — props are the source
  // of truth, re-synced whenever a server re-render delivers fresh counts.
  const lastBadgesRef = useRef({
    unread: unreadCount,
    unreadMail: unreadMailCount,
    pendingTestimonials: pendingTestimonialCount,
  })
  useEffect(() => {
    lastBadgesRef.current = {
      unread: unreadCount,
      unreadMail: unreadMailCount,
      pendingTestimonials: pendingTestimonialCount,
    }
  }, [unreadCount, unreadMailCount, pendingTestimonialCount])

  // Badge refresh — the chat-server pushes a 'badges' event on every change,
  // so the interval is only a safety net for a dead socket. When a count goes
  // UP something new arrived, so refresh the route too: the notifications
  // menu, mailbox, and feed pick it up immediately instead of waiting for
  // the next navigation. Skips while the tab is hidden.
  useEffect(() => {
    let inFlight = false
    let refreshTimer: ReturnType<typeof setTimeout> | null = null
    const mountedAt = Date.now()
    const refreshRoute = () => {
      const wait = REFRESH_GRACE_MS - (Date.now() - mountedAt)
      if (wait <= 0) {
        router.refresh()
      } else if (!refreshTimer) {
        // Queue one refresh at the end of the grace window rather than
        // dropping it — the increase still lands, just post-hydration.
        refreshTimer = setTimeout(() => {
          refreshTimer = null
          router.refresh()
        }, wait)
      }
    }
    const tick = async () => {
      if (inFlight || document.hidden) return
      inFlight = true
      try {
        const result = await getNavBadgeCounts()
        if (!result) return
        setBadges(result)
        const prev = lastBadgesRef.current
        lastBadgesRef.current = result
        if (
          result.unread > prev.unread ||
          result.unreadMail > prev.unreadMail ||
          result.pendingTestimonials > prev.pendingTestimonials
        ) {
          refreshRoute()
        }
      } finally {
        inFlight = false
      }
    }
    const onLive = (e: Event) => {
      if ((e as CustomEvent<LiveEventDetail>).detail?.type === 'badges') void tick()
    }
    const onVisible = () => {
      if (!document.hidden) void tick()
    }
    window.addEventListener(LIVE_EVENT, onLive)
    document.addEventListener('visibilitychange', onVisible)
    const timer = setInterval(() => void tick(), NAV_POLL_MS)
    return () => {
      clearInterval(timer)
      if (refreshTimer) clearTimeout(refreshTimer)
      window.removeEventListener(LIVE_EVENT, onLive)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [router])

  // Close the user dropdown when clicking outside of it or pressing Escape.
  useEffect(() => {
    if (!menuOpen) return
    const close = (e: MouseEvent) => {
      const t = e.target as Node
      if (!menuRef.current?.contains(t) && !menuPopRef.current?.contains(t)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  // Close the dropdown when navigating away.
  const [prevPathname, setPrevPathname] = useState(pathname)
  if (prevPathname !== pathname) {
    setPrevPathname(pathname)
    setMenuOpen(false)
  }

  const links: {
    href: string
    label: string
    icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
    badge?: number
  }[] = [
    { href: '/home', label: 'Home', icon: HomeIcon },
    { href: '/explore', label: 'Explore', icon: CompassIcon },
    { href: '/mailbox', label: 'Mailbox', icon: MailboxIcon, badge: badges.unreadMail },
    {
      href: '/testimonials',
      label: 'Testimonials',
      icon: TestimonialIcon,
      badge: badges.pendingTestimonials,
    },
  ]

  // Auto-hide the mobile chrome — header slides up and the dock slides down
  // scrolling down; both return on scroll-up. The anchor only resets when a
  // decision fires (or near the top), so sub-threshold wiggles accumulate
  // instead of flickering.
  const [chromeHidden, setChromeHidden] = useState(false)
  useEffect(() => {
    let lastY = window.scrollY
    let raf = 0
    const onScroll = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const y = window.scrollY
        const d = y - lastY
        if (y < 56 || d < -8) setChromeHidden(false)
        else if (d > 8) {
          setChromeHidden(true)
          // An open menu would ride off-screen with the header — close it.
          setMenuOpen(false)
        }
        if (y < 56 || Math.abs(d) > 8) lastY = y
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  // Flag the hidden state on <html> — globals.css collapses
  // --dock-clearance under it so dock-anchored FABs drop with it, and the
  // .chrome-hide pieces (header bar, menu triggers) slide away.
  useEffect(() => {
    document.documentElement.toggleAttribute('data-chrome-hidden', chromeHidden)
    return () => document.documentElement.removeAttribute('data-chrome-hidden')
  }, [chromeHidden])

  const handleLogout = () => {
    setMenuOpen(false)
    // Drop cached pages/media so the next user of this device can't read them.
    navigator.serviceWorker?.controller?.postMessage('CLEAR_CACHES')
    startTransition(async () => {
      // Detach this device's push token while the session cookie is still
      // valid — otherwise notifications keep arriving on a signed-out device.
      await deletePushToken()
      await logout()
    })
  }

  const chooseTheme = (next: Theme) => {
    if (next === theme) return
    setTheme(next)
    document.documentElement.classList.toggle('dark', next === 'dark')
    document.documentElement.setAttribute('data-theme', next)
    startTransition(async () => {
      const res = await updateTheme(next)
      if (res?.error) {
        setTheme(themeProp)
        document.documentElement.classList.toggle(
          'dark',
          themeProp === 'dark' ||
            (themeProp === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches),
        )
        document.documentElement.setAttribute('data-theme', themeProp)
      }
    })
  }

  return (
    <>
      {/* Top header — full-width bar flush to the screen edge on mobile
          (padding-top covers the notch/status bar; the chat + bell pills
          overlay its right end); a floating pill matching the bottom dock
          at sm+. On mobile the bar slides up and fades scrolling down,
          back in scrolling up — only the bar itself hides (plus the menu
          triggers via `chrome-hide`), never this container: transforming it
          would make it the containing block for the viewport-fixed menu
          panels and carry them off-screen too.
          z-40 (above the dock's z-30) so the full-screen mobile chat room —
          which lives inside this stacking context — can cover the dock.
          Portaled sheets/modals are appended to body later, so z-40 still
          stacks under them. */}
      <div
        className={`group/header fixed inset-x-0 top-0 z-40 mx-auto flex max-w-3xl items-center gap-2 sm:inset-x-4 sm:top-[max(1rem,env(safe-area-inset-top))] ${
          chromeHidden ? 'max-sm:pointer-events-none' : ''
        }`}
      >
        <header
          data-app-header
          className={`glass min-w-0 flex-1 rounded-none pt-[env(safe-area-inset-top)] max-sm:border-x-0 motion-safe:transition-all motion-safe:duration-300 motion-safe:ease-out sm:rounded-full sm:pt-0 ${
            chromeHidden
              ? 'max-sm:pointer-events-none max-sm:invisible max-sm:-translate-y-[calc(100%+1rem)] max-sm:opacity-0'
              : ''
          }`}
        >
          {/* pr-40 reserves space for the three overlaid pills (account +
              chat + bell) at the right end; it collapses while the search is
              focused so the input can stretch to the bar's edge. */}
          <div className="flex h-14 w-full items-center justify-between px-4 max-sm:pr-40 max-sm:group-has-[[role=search]:focus-within]/header:pr-4">
            <Logo />
            <HeaderSearch />

            {/* Account pill — pinned to the bar's right end on mobile beside
                the chat/bell pills (absolute so it doesn't participate in the
                row's layout); back in normal flow after the search at sm+. */}
            <div
              className="shrink-0 max-sm:absolute max-sm:bottom-2 max-sm:right-4 max-sm:group-has-[[role=search]:focus-within]/header:hidden"
              ref={menuRef}
            >
              <button
                onClick={() => setMenuOpen((open) => !open)}
                className={`flex items-center gap-1 rounded-full transition-colors max-sm:h-10 max-sm:w-10 max-sm:justify-center max-sm:[&>*]:h-9 max-sm:[&>*]:w-9 sm:p-1 sm:pr-1.5 ${
                  menuOpen ? 'bg-black/5' : 'hover:bg-black/5'
                }`}
                aria-label="Account menu"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <Avatar src={avatarUrl} name={name} size="sm" />
                <ChevronDownIcon
                  className={`h-4 w-4 text-neutral-400 transition-transform max-sm:hidden ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          </div>
        </header>

        {/* Account dropdown — a direct child of the outer fixed bar so it
            positions against the bar: the glass header's backdrop-filter would
            otherwise be its containing block and `right-0` would pin to the
            pill's edge. On mobile the right edge aligns with the account pill
            (1rem in); on sm+ it matches the bell at the container's right edge. */}
        {menuOpen && (
          <div
            ref={menuPopRef}
            role="menu"
            aria-label="Account"
            className="glass-pop motion-safe:animate-menu-pop absolute right-4 top-full z-20 mt-2 max-h-[calc(100dvh-11rem)] w-64 max-w-[calc(100vw-2rem)] origin-top-right overflow-y-auto rounded-2xl p-1.5 sm:right-0"
          >
            <Link
              href={`/profile/${username}`}
              onClick={() => setMenuOpen(false)}
              role="menuitem"
              className="flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-white/70"
            >
              <Avatar src={avatarUrl} name={name} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold leading-tight">{name}</span>
                <span className="block truncate text-xs leading-tight text-neutral-500">
                  View profile
                </span>
              </span>
            </Link>
            <Link
              href="/creator-hub"
              onClick={() => setMenuOpen(false)}
              role="menuitem"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-neutral-700 transition-colors hover:bg-white/70"
            >
              <StarIcon className="h-4 w-4" />
              Creator Hub
              {isCreator && (
                <span className="ml-auto rounded-full bg-accent-500/10 px-2 py-0.5 text-[10px] font-semibold text-accent-700 ring-1 ring-inset ring-accent-500/20">
                  Creator
                </span>
              )}
            </Link>
            <Link
              href="/settings"
              onClick={() => setMenuOpen(false)}
              role="menuitem"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-neutral-700 transition-colors hover:bg-white/70"
            >
              <SettingsIcon className="h-4 w-4" />
              Settings
            </Link>
            <div className="mt-1 border-t border-black/5 p-1.5 pb-1 pt-2">
              <p className="px-1.5 pb-1 text-[11px] font-medium uppercase tracking-wide text-neutral-400">
                Theme
              </p>
              <div className="flex rounded-xl bg-black/5 p-1">
                {(['light', 'dark'] as const).map((t) => {
                  const active = theme === t
                  const Icon = THEME_ICONS[t]
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => chooseTheme(t)}
                      aria-pressed={active}
                      className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium capitalize transition ${
                        active
                          ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-neutral-100 dark:shadow-none'
                          : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t}
                    </button>
                  )
                })}
              </div>
            </div>
            <Link
              href="/platform"
              onClick={() => setMenuOpen(false)}
              role="menuitem"
              className="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-neutral-700 transition-colors hover:bg-white/70 max-sm:hidden"
            >
              <QuestionIcon className="h-4 w-4" />
              About
            </Link>
            <Link
              href={`/mailbox?to=ianmacalisang&kind=feedback&from=${encodeURIComponent(pathname)}`}
              onClick={() => setMenuOpen(false)}
              role="menuitem"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-neutral-700 transition-colors hover:bg-white/70"
            >
              <ComposeIcon className="h-4 w-4" />
              Feedback
            </Link>
            <div className="mt-1 border-t border-black/5 pt-1">
              <button
                onClick={handleLogout}
                disabled={pending}
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-red-500 transition-colors hover:bg-red-500/10 disabled:opacity-50"
              >
                <LogoutIcon className="h-4 w-4" />
                Logout
              </button>
            </div>
          </div>
        )}

        {/* Chat + notification pills — on small screens they overlay the bar
            just left of the account pill, and collapse (with the logo and
            account pill) while the search input is focused, letting the input
            expand across the full-width bar. Scoped to role=search: a bare
            `form:focus-within` would also match the chat composer and hide
            the panel (blurring its input) the moment it's tapped. */}
        <div className="flex shrink-0 items-center gap-2 max-sm:absolute max-sm:bottom-2 max-sm:right-16 max-sm:group-has-[[role=search]:focus-within]/header:hidden max-sm:group-has-data-search-open/header:hidden">
          <ChatMenu />
          <NotificationsMenu unreadCount={badges.unread} />
        </div>
      </div>

      {/* Bottom dock — a floating rounded pill on every screen size (a bit
          tighter to the screen edge on mobile). On small screens it slides
          and fades out scrolling down, back in scrolling up; `invisible`
          keeps the hidden pill out of the tab order and off touch targets. */}
      <nav
        data-app-dock
        className={`glass fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-3xl items-center rounded-full px-3 py-1.5 motion-safe:transition-all motion-safe:duration-300 motion-safe:ease-out sm:bottom-[max(1.25rem,env(safe-area-inset-bottom))] ${
          chromeHidden
            ? 'max-sm:pointer-events-none max-sm:invisible max-sm:translate-y-[calc(100%+max(1rem,env(safe-area-inset-bottom)))] max-sm:opacity-0'
            : ''
        }`}
      >
        <div className="flex flex-1 justify-around">
          {links.slice(0, 2).map(({ href, label, icon }) => (
            <DockLink key={href} href={href} label={label} icon={icon} active={pathname === href} />
          ))}
        </div>
        <CreatePost
          avatarUrl={avatarUrl}
          name={name}
          defaultVisibility={defaultPostVisibility}
          canPostSubscribers={canPostSubscribers}
        />
        <div className="flex flex-1 justify-around">
          {links.slice(2).map(({ href, label, icon, badge }) => (
            <DockLink
              key={href}
              href={href}
              label={label}
              icon={icon}
              active={pathname === href}
              badge={badge}
            />
          ))}
        </div>
      </nav>
    </>
  )
}

function DockLink({
  href,
  label,
  icon: Icon,
  active,
  badge,
}: {
  href: string
  label: string
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
  active: boolean
  badge?: number
}) {
  return (
    // Instagram-style tab — plain outline icon, no background indicator;
    // the active tab just gets a heavier stroke and full-contrast color.
    // Re-tapping it scrolls the page back to the top instead of stacking a
    // duplicate history entry for the URL you're already on.
    <Link
      href={href}
      prefetch
      data-dock-link
      aria-label={label}
      title={label}
      aria-current={active ? 'page' : undefined}
      onClick={
        active
          ? (e) => {
              e.preventDefault()
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }
          : undefined
      }
      className={`relative flex items-center justify-center gap-2 rounded-full p-2 motion-safe:transition lg:px-4 ${
        active
          ? 'text-neutral-900 dark:text-neutral-100'
          : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
      }`}
    >
      <span className="relative motion-safe:transition-transform motion-safe:active:scale-90">
        <Icon className="h-6 w-6" strokeWidth={active ? 2.6 : 2} />
        {badge ? (
          <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {badge > 99 ? '99+' : badge}
          </span>
        ) : null}
      </span>
      <span className={`hidden text-sm lg:inline ${active ? 'font-semibold' : 'font-medium'}`}>
        {label}
      </span>
    </Link>
  )
}
