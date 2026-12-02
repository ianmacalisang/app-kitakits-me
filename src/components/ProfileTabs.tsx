'use client'

import { useEffect, useRef, useState } from 'react'

import type { PostCategory } from '@/lib/categories'
import {
  POST_DELETED,
  POST_UPDATED,
  type PostDeletedDetail,
  type PostUpdatedDetail,
} from '@/lib/events'
import type {
  AboutBlockData,
  FeedSort,
  MediaFilter,
  PostCardData,
  TestimonialData,
} from '@/lib/serialize'
import { PROFILE_TABS, PUBLIC_PROFILE_TABS, type MediaGridTab, type ProfileTab } from '@/lib/tabs'

import { AboutSection } from './AboutSection'
import { ConnectionsPanel } from './ConnectionsPanel'
import { Feed } from './Feed'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ImageIcon,
  ListIcon,
  PinIcon,
  QuoteIcon,
  UserIcon,
  UsersIcon,
} from './icons'
import { MediaGrid } from './MediaGrid'
import { PostCard } from './PostCard'
import { TestimonialsPanel } from './TestimonialsPanel'
import { useUrlTab } from './useUrlTab'

type Tab = ProfileTab

const TABS: { value: Tab; label: string; icon: typeof UserIcon }[] = [
  { value: 'about', label: 'About', icon: UserIcon },
  { value: 'posts', label: 'Posts', icon: ListIcon },
  { value: 'media', label: 'Media', icon: ImageIcon },
  { value: 'testimonials', label: 'Testimonials', icon: QuoteIcon },
  { value: 'connections', label: 'Connections', icon: UsersIcon },
]

export interface ProfileTestimonials {
  items: TestimonialData[]
  hasMore: boolean
  mine: TestimonialData | null
  canWrite: boolean
  viewerAuthenticated: boolean
  pendingCount: number
}

// Posts / About / Media / Connections segmented control for the profile page.
export function ProfileTabs({
  initialPosts,
  initialHasMore,
  pinnedPosts,
  authorId,
  about,
  isSelf,
  name,
  username,
  followerCount,
  followingCount,
  testimonials,
  isPublicPage = false,
  mediaPublicOnly,
  initialTab,
  initialMediaType,
  initialMediaFilter,
  initialCategory,
  initialSort,
}: {
  initialPosts: PostCardData[]
  initialHasMore: boolean
  pinnedPosts: PostCardData[]
  authorId: number
  about: AboutBlockData[]
  isSelf: boolean
  name: string
  username: string
  followerCount: number
  followingCount: number
  testimonials: ProfileTestimonials
  isPublicPage?: boolean
  // Media-grid scoping override — defaults to isPublicPage, but an authorized
  // viewer of a private profile (mutual/self) sees the full wall.
  mediaPublicOnly?: boolean
  initialTab?: Tab
  initialMediaType?: MediaGridTab
  // Server-applied posts filters — the page validates ?type=/?category=/
  // ?sort= so the first paint already matches (the date range is applied
  // client-side — day bounds live in the viewer's timezone).
  initialMediaFilter?: MediaFilter
  initialCategory?: PostCategory | 'all'
  initialSort?: FeedSort
}) {
  // The public page hides Connections — only signed-in users see it.
  const tabs = isPublicPage ? TABS.filter((t) => t.value !== 'connections') : TABS
  // ?tab= persists the selection across refreshes and shares.
  const [tab, select] = useUrlTab<ProfileTab>(
    isPublicPage ? PUBLIC_PROFILE_TABS : PROFILE_TABS,
    'about',
    initialTab,
  )
  const activeIndex = tabs.findIndex((t) => t.value === tab)

  // Panels mount lazily on first visit, then stay mounted (hidden) so tab
  // switches don't lose Feed pagination or refetch the media grid. Adjusting
  // during render covers URL-driven changes (back/forward) too, not just clicks.
  const [visited, setVisited] = useState<ReadonlySet<Tab>>(() => new Set([tab]))
  const [prevTab, setPrevTab] = useState(tab)
  if (tab !== prevTab) {
    setPrevTab(tab)
    if (!visited.has(tab)) setVisited((prev) => new Set(prev).add(tab))
  }
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  // The pinned rail mirrors the server prop but patches in place on post
  // events (edit/delete) like every other card surface — post edits no longer
  // refresh the page, and prop changes (e.g. a pin toggle) re-sync it.
  const [pinned, setPinned] = useState(pinnedPosts)
  const [prevPinned, setPrevPinned] = useState(pinnedPosts)
  if (pinnedPosts !== prevPinned) {
    setPrevPinned(pinnedPosts)
    setPinned(pinnedPosts)
  }
  useEffect(() => {
    const onDeleted = (e: Event) => {
      const postId = (e as CustomEvent<PostDeletedDetail>).detail?.postId
      if (postId != null) setPinned((prev) => prev.filter((p) => p.id !== postId))
    }
    const onUpdated = (e: Event) => {
      const post = (e as CustomEvent<PostUpdatedDetail>).detail?.post
      if (!post) return
      setPinned((prev) =>
        prev.map((p) => {
          if (p.id === post.id) return post
          if (p.sharedPost?.id === post.id) {
            return {
              ...p,
              sharedPost: {
                ...p.sharedPost,
                content: post.content,
                imageUrls: post.images.map((i) => i.url),
                video: post.video,
                category: post.category ?? 'kwento',
              },
            }
          }
          return p
        }),
      )
    }
    window.addEventListener(POST_DELETED, onDeleted)
    window.addEventListener(POST_UPDATED, onUpdated)
    return () => {
      window.removeEventListener(POST_DELETED, onDeleted)
      window.removeEventListener(POST_UPDATED, onUpdated)
    }
  }, [])

  // Pinned-posts carousel — chevron buttons scroll the rail and hide at the
  // edges so there's no visible scrollbar.
  const pinnedRailRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const updateRailEdges = () => {
    const rail = pinnedRailRef.current
    if (!rail) return
    setCanScrollLeft(rail.scrollLeft > 4)
    setCanScrollRight(rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4)
  }

  useEffect(updateRailEdges, [pinned.length, tab])

  const scrollRail = (dir: 1 | -1) => {
    pinnedRailRef.current?.scrollBy({
      left: dir * pinnedRailRef.current.clientWidth * 0.85,
      behavior: 'smooth',
    })
  }

  // WAI-ARIA tabs keyboard pattern — selection follows focus, so arrows move
  // the thumb and switch the panel in one step.
  const onTabListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next = -1
    if (e.key === 'ArrowRight') next = (activeIndex + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (activeIndex - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    else return
    e.preventDefault()
    select(tabs[next].value)
    tabRefs.current[next]?.focus()
  }

  return (
    <section>
      {/* Sticks under the app nav while scrolling — below sm the header is
          a flush bar (--chrome-clearance = safe-area + 3.5rem row, floats
          to the screen top while the chrome auto-hides), from sm up it's a
          floating pill (top-20 = nav bottom + gap); the public page has no
          nav, so top-3. */}
      <div
        role="tablist"
        aria-label="Profile sections"
        onKeyDown={onTabListKeyDown}
        className={`sticky z-10 mb-4 ${
          isPublicPage
            ? 'top-3'
            : 'chrome-float top-[var(--chrome-clearance)] sm:top-20'
        }`}
      >
        <div className="glass bleed-x relative flex rounded-full p-1">
          {/* Sliding thumb — equal flex-1 tabs, so each step is 100% of the
              thumb's own width (width set inline since tab count varies). */}
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 rounded-full bg-gradient-to-br from-accent-500 to-accent-600 shadow-md shadow-accent-600/30 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
            style={{
              width: `calc(${100 / tabs.length}% - 0.125rem)`,
              transform: `translateX(${activeIndex * 100}%)`,
            }}
          />
          {tabs.map(({ value, label, icon: Icon }, index) => {
            const active = tab === value
            return (
              <button
                key={value}
                ref={(el) => {
                  tabRefs.current[index] = el
                }}
                type="button"
                role="tab"
                id={`profile-tab-${value}`}
                aria-selected={active}
                aria-controls={`profile-panel-${value}`}
                aria-label={label}
                tabIndex={active ? 0 : -1}
                onClick={() => select(value)}
                className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-sm font-semibold transition-colors duration-300 active:scale-[0.98] ${
                  active ? 'text-white' : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {visited.has('about') && (
        <div
          role="tabpanel"
          id="profile-panel-about"
          aria-labelledby="profile-tab-about"
          hidden={tab !== 'about'}
        >
          <AboutSection blocks={about} isSelf={isSelf} username={username} />
        </div>
      )}
      {visited.has('posts') && (
        <div
          role="tabpanel"
          id="profile-panel-posts"
          aria-labelledby="profile-tab-posts"
          hidden={tab !== 'posts'}
        >
          <div className="flex flex-col gap-4">
            {pinned.length > 0 && (
              <section>
                <h2 className="mb-3 flex items-center gap-2 px-1">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-accent-500 to-accent-600 text-white shadow-md shadow-accent-600/30">
                    <PinIcon className="h-3 w-3" filled />
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wide text-accent-700/70">
                    Pinned posts
                  </span>
                  {pinned.length > 1 && (
                    <span className="rounded-full bg-accent-500/10 px-2 py-0.5 text-[11px] font-semibold text-accent-700">
                      {pinned.length}
                    </span>
                  )}
                </h2>
                {pinned.length === 1 ? (
                  <PostCard post={pinned[0]} />
                ) : (
                  /* Horizontal snap carousel — 85% cards peek the next one into
                     view, the mask fades the right edge, chevrons navigate. */
                  <div className="relative">
                    <div
                      ref={pinnedRailRef}
                      onScroll={updateRailEdges}
                      className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [mask-image:linear-gradient(to_right,black_calc(100%-3rem),transparent)]"
                    >
                      {pinned.map((post) => (
                        <div
                          key={post.id}
                          className="w-[85%] max-w-sm shrink-0 snap-start rounded-3xl ring-1 ring-accent-500/20 [&>article]:h-full"
                        >
                          <PostCard post={post} bleed={false} />
                        </div>
                      ))}
                    </div>
                    {canScrollLeft && (
                      <button
                        type="button"
                        aria-label="Scroll pinned posts left"
                        onClick={() => scrollRail(-1)}
                        className="glass absolute -left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-neutral-600 shadow-md transition-all hover:text-accent-600 active:scale-95"
                      >
                        <ChevronLeftIcon className="h-4 w-4" />
                      </button>
                    )}
                    {canScrollRight && (
                      <button
                        type="button"
                        aria-label="Scroll pinned posts right"
                        onClick={() => scrollRail(1)}
                        className="glass absolute -right-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-neutral-600 shadow-md transition-all hover:text-accent-600 active:scale-95"
                      >
                        <ChevronRightIcon className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
              </section>
            )}
            <Feed
              initialPosts={initialPosts}
              initialHasMore={initialHasMore}
              authorId={authorId}
              emptyIcon={<ListIcon />}
              emptyTitle="No posts yet"
              emptyMessage={
                isSelf
                  ? 'Posts you share will appear on your timeline.'
                  : `@${username} hasn't posted anything yet.`
              }
              live
              timeline
              filterable
              sortable
              dateFilter
              mediaParam="type"
              // The owner's design FAB (h-12 at +1rem) occupies the low
              // slot — the filter FAB stacks above it like the feed's QR
              // FAB pair. Without it the filter FAB takes the low slot;
              // the public page has no dock, so the low slot is the
              // bottom edge itself (safe-area + 1rem).
              fabOffset={
                isPublicPage
                  ? 'calc(env(safe-area-inset-bottom) + 1rem)'
                  : isSelf
                    ? 'calc(var(--dock-clearance) + 4.5rem)'
                    : 'calc(var(--dock-clearance) + 1rem)'
              }
              initialMediaFilter={initialMediaFilter}
              initialCategory={initialCategory}
              initialSort={initialSort}
            />
          </div>
        </div>
      )}
      {visited.has('media') && (
        <div
          role="tabpanel"
          id="profile-panel-media"
          aria-labelledby="profile-tab-media"
          hidden={tab !== 'media'}
        >
          <MediaGrid
            authorId={authorId}
            publicOnly={mediaPublicOnly ?? isPublicPage}
            isSelf={isSelf}
            username={username}
            initialType={initialMediaType}
          />
        </div>
      )}
      {visited.has('connections') && (
        <div
          role="tabpanel"
          id="profile-panel-connections"
          aria-labelledby="profile-tab-connections"
          hidden={tab !== 'connections'}
        >
          <ConnectionsPanel
            userId={authorId}
            followerCount={followerCount}
            followingCount={followingCount}
            isPublicPage={isPublicPage}
          />
        </div>
      )}
      {visited.has('testimonials') && (
        <div
          role="tabpanel"
          id="profile-panel-testimonials"
          aria-labelledby="profile-tab-testimonials"
          hidden={tab !== 'testimonials'}
        >
          <TestimonialsPanel
            recipientId={authorId}
            recipientName={name}
            recipientUsername={username}
            testimonials={testimonials.items}
            hasMore={testimonials.hasMore}
            mine={testimonials.mine}
            canWrite={testimonials.canWrite}
            viewerAuthenticated={testimonials.viewerAuthenticated}
            isSelf={isSelf}
            pendingCount={testimonials.pendingCount}
            isPublicPage={isPublicPage}
          />
        </div>
      )}
    </section>
  )
}
