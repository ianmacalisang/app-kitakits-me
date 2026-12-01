'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, useTransition } from 'react'

import { getNotifications, markAllNotificationsRead } from '@/actions/notifications'
import type { NotificationData } from '@/lib/serialize'

import { BellIcon, ChevronLeftIcon } from './icons'
import { NotificationsView } from './NotificationsView'
import { Spinner } from './Spinner'

export function NotificationsMenu({ unreadCount }: { unreadCount: number }) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [notifications, setNotifications] = useState<NotificationData[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [, startTransition] = useTransition()
  const boxRef = useRef<HTMLDivElement>(null)
  // Set when the badge drop came from our own open-time mark-all — lets the
  // resync effect skip the refetch so this view keeps its unread highlights.
  const autoMarkedRef = useRef(false)

  const refresh = useCallback(
    (markRead = false) => {
      startTransition(async () => {
        const result = await getNotifications(1)
        setNotifications(result.items)
        setHasMore(result.hasMore)
        setLoaded(true)
        // Opening the panel counts as seen — persist read in the background
        // so the badge clears, while this view keeps showing what was unread.
        if (markRead && result.items.some((n) => !n.read)) {
          autoMarkedRef.current = true
          void markAllNotificationsRead().then(() => router.refresh())
        }
      })
    },
    [router],
  )

  // Close the dropdown when clicking outside of it or pressing Escape.
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Close when navigating away (e.g. a follow notification opens a profile).
  const [prevPathname, setPrevPathname] = useState(pathname)
  if (prevPathname !== pathname) {
    setPrevPathname(pathname)
    setOpen(false)
  }

  // Resync when the unread badge changes after a server refresh — skipped
  // once when the drop came from our own open-time mark-all so the open view
  // keeps showing what was unread.
  useEffect(() => {
    if (!loaded) return
    if (autoMarkedRef.current) {
      autoMarkedRef.current = false
      return
    }
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unreadCount])

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next) refresh(true)
  }

  return (
    <div className="relative shrink-0" ref={boxRef}>
      <button
        onClick={toggle}
        aria-label="Notifications"
        title="Notifications"
        aria-expanded={open}
        className={`chrome-hide glass relative flex h-10 w-10 items-center justify-center rounded-full border-[0.5px] transition-colors sm:h-14 sm:w-14 sm:border ${
          open ? 'text-accent-600' : 'text-neutral-700 hover:text-accent-600'
        }`}
      >
        <span className="relative">
          <BellIcon className="h-6 w-6" />
          {unreadCount ? (
            <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </span>
      </button>

      {/* Stay mounted once loaded (slid off-screen when closed) so open
          post/comment sheets — rendered through portals — survive the
          view closing. Below sm it's a full-screen view pushing in from
          the right with a back button; from sm up it hugs the pill's
          right edge at a fixed width, capped above the floating dock. */}
      {(open || loaded) && (
        <div
          className={`glass-pop fixed inset-0 z-20 flex flex-col overflow-hidden rounded-none pb-[env(safe-area-inset-bottom)] motion-safe:transition motion-safe:duration-300 motion-safe:ease-out max-sm:shadow-none sm:absolute sm:bottom-auto sm:left-auto sm:right-0 sm:top-full sm:z-20 sm:mt-2 sm:max-h-[min(70vh,calc(100dvh-11rem))] sm:w-[30rem] sm:max-w-[calc(100vw-2rem)] sm:rounded-2xl sm:origin-top-right sm:pb-0 ${
            open
              ? 'pointer-events-auto max-sm:motion-safe:animate-view-in sm:motion-safe:animate-menu-pop'
              : 'pointer-events-none invisible translate-x-full sm:hidden'
          }`}
        >
          {/* Mobile top bar — back button pops the view */}
          <div className="hidden items-center gap-2 border-b border-black/5 px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] max-sm:flex dark:border-white/10">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Back"
              className="-ml-1 shrink-0 rounded-full p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-white/10 dark:hover:text-neutral-100"
            >
              <ChevronLeftIcon className="h-6 w-6" />
            </button>
            <h2 className="text-base font-semibold">Notifications</h2>
          </div>
          {loaded ? (
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <NotificationsView notifications={notifications} initialHasMore={hasMore} compact />
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 items-center justify-center p-3">
              <Spinner className="h-5 w-5 text-neutral-400" />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
