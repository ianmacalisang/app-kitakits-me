'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useTransition } from 'react'

import { getChatMutuals } from '@/actions/chat'
import { toCdnUrl } from '@/lib/cdn'
import type { MutualsPage } from '@/lib/mutuals'

import { Avatar } from './Avatar'
import { BlurImage } from './BlurImage'
import { Spinner } from './Spinner'
import { useChat } from './chat/ChatProvider'
import { pairKey } from './chat/ChatRoom'
import { ChevronLeftIcon, ChevronRightIcon } from './icons'

// Horizontal strip of mutual follows above the home tab bar. Presence comes
// from the chat socket — online mutuals sort first with an emerald dot, the
// rest show grey. The roster is paged server-side; a "show more" tile at the
// end of the rail appends the next page. Hidden only when the user has no
// mutuals at all.
export function OnlineMutuals({ mutuals }: { mutuals: MutualsPage }) {
  const chat = useChat()
  const railRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const [items, setItems] = useState(mutuals.items)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(mutuals.hasMore)
  const [total, setTotal] = useState(mutuals.total)
  const [pending, startTransition] = useTransition()

  // A fresh first page from a server re-render replaces local pages — the
  // roster is small enough that reloading the tail is cheaper than merging.
  const [prevMutuals, setPrevMutuals] = useState(mutuals)
  if (prevMutuals !== mutuals) {
    setPrevMutuals(mutuals)
    setItems(mutuals.items)
    setPage(1)
    setHasMore(mutuals.hasMore)
    setTotal(mutuals.total)
  }

  useEffect(() => {
    const rail = railRef.current
    if (!rail || items.length === 0) return
    const updateEdges = () => {
      setCanScrollLeft(rail.scrollLeft > 4)
      // Keep the arrow alive while a next page can still be fetched — the
      // sentinel tile sits past the current scroll end.
      setCanScrollRight(hasMore || rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4)
    }
    updateEdges()
    rail.addEventListener('scroll', updateEdges, { passive: true })
    window.addEventListener('resize', updateEdges)
    return () => {
      rail.removeEventListener('scroll', updateEdges)
      window.removeEventListener('resize', updateEdges)
    }
  }, [items.length, hasMore])

  if (items.length === 0) return null

  const online = new Set(
    chat?.enabled && chat.status === 'online' ? chat.online.map((u) => u.id) : [],
  )
  // Peers we already have an accepted room with — their tile opens the
  // existing conversation instead of sending another invite (same rule as
  // the mutual roster in ChatClient).
  const roomPeerIds = new Set(
    chat ? [...chat.rooms.values()].map((r) => r.peer?.id).filter(Boolean) : [],
  )
  const sorted = [...items].sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)))
  const remaining = Math.max(total - items.length, 0)

  const loadMore = () => {
    if (pending || !hasMore) return
    startTransition(async () => {
      const next = page + 1
      const res = await getChatMutuals(next)
      setItems((prev) => {
        const seen = new Set(prev.map((m) => m.id))
        return [...prev, ...res.items.filter((m) => !seen.has(m.id))]
      })
      setPage(next)
      setHasMore(res.hasMore)
      setTotal(res.total)
    })
  }

  return (
    <div className="mutuals-rail bleed-x mb-3 max-sm:mt-4">
      <div className="relative">
        <div
          ref={railRef}
          className="flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {sorted.map((user) => {
            const isOnline = online.has(user.id)
            const waiting =
              isOnline && chat != null && chat.outgoing.has(pairKey(chat.self?.id ?? 0, user.id))
            const hasRoom = roomPeerIds.has(user.id)
            const roomKey = hasRoom ? pairKey(chat?.self?.id ?? 0, user.id) : null
            const coverSrc = user.coverUrl ? (toCdnUrl(user.coverUrl) ?? user.coverUrl) : null
            // Mini profile card — the mutual's cover photo fills the tile
            // with a bottom scrim, avatar centered on a white disc, name and
            // the request-chat button riding on the gradient (offline tiles
            // dim and link to the profile instead).
            return (
              <div
                key={user.id}
                className={`group relative w-40 shrink-0 overflow-hidden rounded-xl border border-black/5 dark:border-white/10 ${
                  isOnline ? '' : 'opacity-70'
                }`}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-neutral-200 to-neutral-400 dark:from-neutral-700 dark:to-neutral-900">
                  {coverSrc && (
                    <BlurImage
                      src={coverSrc}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                </div>
                <div
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/80 via-black/40 to-transparent"
                />
                <div className="relative flex h-44 flex-col items-center p-3">
                  {/* Flex centering removes the baseline gap an inline img
                      would leave — keeps the disc a true circle. */}
                  <span className="relative my-auto flex items-center justify-center rounded-full bg-white p-[3px] ring-1 ring-black/10 dark:bg-neutral-900 dark:ring-white/10">
                    <Avatar src={user.avatarUrl} name={user.name} size="lg" />
                    <span
                      className={`absolute bottom-1.5 right-1.5 rounded-full ring-2 ring-white dark:ring-neutral-900 ${
                        isOnline
                          ? `h-4.5 w-4.5 bg-emerald-500/90 ${waiting ? 'animate-pulse' : ''}`
                          : 'h-4 w-4 bg-neutral-400 dark:bg-neutral-500'
                      }`}
                    />
                  </span>
                  <div className="mt-2 w-full">
                    <Link
                      href={`/profile/${user.username}`}
                      className="block truncate text-center text-sm font-semibold text-white drop-shadow-sm hover:underline"
                    >
                      {user.name.split(' ')[0]}
                    </Link>
                    {isOnline && chat ? (
                      <button
                        type="button"
                        disabled={waiting}
                        title={
                          waiting
                            ? 'Waiting for them to accept…'
                            : hasRoom
                              ? `Open chat with ${user.name}`
                              : `Ask ${user.name} to chat`
                        }
                        onClick={() => {
                          if (roomKey) {
                            chat.join(roomKey)
                            chat.openRoom(roomKey)
                            chat.setMenuOpen(true)
                          } else {
                            chat.invite(user.id)
                          }
                        }}
                        className="mt-1.5 w-full rounded-lg bg-emerald-500 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-emerald-600 active:scale-95 disabled:opacity-60"
                      >
                        {waiting ? 'Waiting…' : 'Chat'}
                      </button>
                    ) : (
                      <Link
                        href={`/profile/${user.username}`}
                        className="mt-1.5 block w-full rounded-lg bg-white/20 py-1.5 text-center text-xs font-semibold text-white ring-1 ring-white/30 backdrop-blur-sm transition-colors hover:bg-white/30"
                      >
                        Profile
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
          {hasMore && (
            <button
              type="button"
              onClick={loadMore}
              disabled={pending}
              className="flex w-40 shrink-0 flex-col items-center justify-center gap-1.5 self-stretch rounded-xl border border-dashed border-neutral-300/80 text-neutral-500 transition-colors hover:border-accent-400 hover:text-accent-600 disabled:opacity-60 dark:border-white/15"
            >
              {pending ? (
                <Spinner className="h-5 w-5" />
              ) : (
                <span className="text-base font-semibold">+{remaining}</span>
              )}
              <span className="text-xs font-medium">Show more</span>
            </button>
          )}
        </div>
        {canScrollLeft && (
          <button
            type="button"
            aria-label="Scroll left"
            onClick={() =>
              railRef.current?.scrollBy({
                left: -railRef.current.clientWidth * 0.85,
                behavior: 'smooth',
              })
            }
            className="glass absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-neutral-600 shadow-md transition-all hover:text-accent-600 active:scale-95"
          >
            <ChevronLeftIcon className="h-5 w-5" />
          </button>
        )}
        {canScrollRight && (
          <button
            type="button"
            aria-label="Scroll right"
            onClick={() =>
              railRef.current?.scrollBy({
                left: railRef.current.clientWidth * 0.85,
                behavior: 'smooth',
              })
            }
            className="glass absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-neutral-600 shadow-md transition-all hover:text-accent-600 active:scale-95"
          >
            <ChevronRightIcon className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  )
}
