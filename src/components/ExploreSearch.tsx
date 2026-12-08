'use client'

import Link from 'next/link'
import { type ReactNode, useEffect, useRef, useState, useTransition } from 'react'

import type { HangoutPresence } from '@/actions/hangouts'
import { type CategorySpotlight, searchPosts } from '@/actions/posts'
import { getSuggestedReplacement, searchUsers } from '@/actions/users'
import { CATEGORY_TINTS, postCategory } from '@/lib/categories'
import { hashtagQuery } from '@/lib/hashtags'
import type { PostCardData, UserCardData } from '@/lib/serialize'
import { EXPLORE_TABS, type ExploreTab } from '@/lib/tabs'

import { CATEGORY_ICONS } from './CategoryChip'
import { EmptyState } from './EmptyState'
import { ExplorePostCard } from './ExplorePostCard'
import { HangoutsApps } from './HangoutsApps'
import { PhotoPost } from './PhotoPost'
import { RailPostCard } from './RailPostCard'
import { ReelPost } from './ReelPost'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CommentIcon,
  CompassIcon,
  GripIcon,
  ListIcon,
  QuestionIcon,
  SearchIcon,
  SparklesIcon,
  UsersIcon,
  XIcon,
} from './icons'
import { LoadSentinel } from './LoadSentinel'
import { Spinner } from './Spinner'
import { UserCoverCard } from './UserCoverCard'
import { useUrlTab } from './useUrlTab'

type Section = 'people' | 'posts'
type Tab = ExploreTab

const TABS: { value: Tab; label: string; icon: typeof SparklesIcon }[] = [
  { value: 'foryou', label: 'For You', icon: ListIcon },
  { value: 'hangouts', label: 'Hangouts', icon: GripIcon },
]

const THUMB_POSITION: Record<Tab, string> = {
  foryou: 'translate-x-0',
  hangouts: 'translate-x-full',
}

export function ExploreSearch({
  initialQuery = '',
  trendingTags = [],
  hotDiscussions = [],
  unansweredPosts = [],
  spotlights = [],
  initialUsers,
  initialUsersHasMore,
  initialPosts,
  initialPostsHasMore,
  hangoutPresence,
  initialTab,
}: {
  initialQuery?: string
  trendingTags?: string[]
  hotDiscussions?: PostCardData[]
  unansweredPosts?: PostCardData[]
  spotlights?: CategorySpotlight[]
  hangoutPresence?: HangoutPresence
  initialUsers: UserCardData[]
  initialUsersHasMore: boolean
  initialPosts: PostCardData[]
  initialPostsHasMore: boolean
  initialTab?: Tab
}) {
  // The query only ever comes from the URL (header search, tag chips) — the
  // page has no input, so it can't change while mounted.
  const query = initialQuery.trim()
  // Whole-query hashtag — posts only, no people section.
  const tag = hashtagQuery(query)
  // ?tab= persists the For You / Hangouts selection across refreshes.
  const [tab, setTab] = useUrlTab(EXPLORE_TABS, 'foryou', initialTab)
  const [users, setUsers] = useState(initialUsers)
  const [usersPage, setUsersPage] = useState(1)
  const [usersMore, setUsersMore] = useState(initialUsersHasMore)
  const [posts, setPosts] = useState(initialPosts)
  const [postsPage, setPostsPage] = useState(1)
  const [postsMore, setPostsMore] = useState(initialPostsHasMore)
  const [morePending, startMoreTransition] = useTransition()
  const [, startReplaceTransition] = useTransition()

  // Mirror of `users` for the async replacement fetch — the displayed ids it
  // must exclude.
  const usersRef = useRef(users)
  useEffect(() => {
    usersRef.current = users
  }, [users])
  // Cards followed out of the suggestions rail (restored if the toggle fails)
  // and ids already handed out as in-flight replacements so two quick follows
  // don't pull in the same candidate.
  const stashRef = useRef(new Map<number, { user: UserCardData; index: number }>())
  const pendingIdsRef = useRef(new Set<number>())

  const loadMore = (section: Section) => {
    if (morePending) return
    const next = (section === 'people' ? usersPage : postsPage) + 1
    startMoreTransition(async () => {
      if (section === 'people') {
        const result = await searchUsers(query, next)
        setUsers((prev) => {
          const seen = new Set(prev.map((u) => u.id))
          return [...prev, ...result.items.filter((u) => !seen.has(u.id))]
        })
        setUsersPage(next)
        setUsersMore(result.hasMore)
      } else {
        const result = await searchPosts(query, next)
        setPosts((prev) => {
          const seen = new Set(prev.map((p) => p.id))
          return [...prev, ...result.items.filter((p) => !seen.has(p.id))]
        })
        setPostsPage(next)
        setPostsMore(result.hasMore)
      }
    })
  }

  // "People you may know" consumes its suggestions — a followed card leaves
  // the rail immediately and a fresh suggestion slots into the same spot once
  // the server picks one. A `false` callback means the toggle reverted, so the
  // stashed card goes back where it was.
  const handlePersonFollow = (user: UserCardData, following: boolean) => {
    if (!following) {
      const stashed = stashRef.current.get(user.id)
      if (!stashed) return
      stashRef.current.delete(user.id)
      setUsers((prev) => {
        if (prev.some((u) => u.id === user.id)) return prev
        const next = [...prev]
        next.splice(Math.min(stashed.index, next.length), 0, stashed.user)
        return next
      })
      return
    }

    const index = users.findIndex((u) => u.id === user.id)
    if (index === -1) return
    stashRef.current.set(user.id, { user, index })
    pendingIdsRef.current.add(user.id)
    setUsers((prev) => prev.filter((u) => u.id !== user.id))

    const excludeIds = [...usersRef.current.map((u) => u.id), ...pendingIdsRef.current]
    startReplaceTransition(async () => {
      const replacement = await getSuggestedReplacement(excludeIds)
      pendingIdsRef.current.delete(user.id)
      stashRef.current.delete(user.id)
      if (!replacement) return
      setUsers((prev) => {
        if (prev.some((u) => u.id === replacement.id)) return prev
        const next = [...prev]
        next.splice(Math.min(index, next.length), 0, replacement)
        return next
      })
    })
  }

  return (
    <div className="max-sm:-mt-4">
      <header className="glass bleed-x relative mb-4 overflow-hidden rounded-3xl p-4 sm:p-5">
        {/* Graph-paper grid fading toward the bottom-right */}
        <span
          aria-hidden
          className="absolute inset-0 bg-[linear-gradient(to_right,rgba(0,0,0,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(0,0,0,0.05)_1px,transparent_1px)] bg-[size:22px_22px] [mask-image:radial-gradient(ellipse_at_top_left,black_30%,transparent_80%)] dark:bg-[linear-gradient(to_right,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)]"
        />
        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-500 to-accent-600 text-white shadow-md shadow-accent-600/30">
            <CompassIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight">Explore</h1>
            <p className="truncate text-sm text-neutral-500">
              {query ? (
                <>
                  Results for <span className="font-semibold text-neutral-800">“{query}”</span>
                </>
              ) : tab === 'hangouts' ? (
                'Mini apps to enjoy with your mutuals.'
              ) : (
                'Trending posts, hot discussions, and people you may know.'
              )}
            </p>
          </div>
          {query ? (
            <Link
              href="/explore"
              className="glass relative ml-auto flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:text-neutral-900"
            >
              <XIcon className="h-3.5 w-3.5" />
              Clear
            </Link>
          ) : null}
        </div>
      </header>

      {/* For You / Hangouts segmented control — same sliding-thumb pill as
          HomeTabs, with the same mobile stickiness: pins under the header
          (--chrome-clearance), floats rounded at the screen top while the
          chrome auto-hides. Both panels stay mounted so the For You rails
          keep their scroll position and follow-replacement state. */}
      <div
        role="tablist"
        aria-label="Explore"
        className="chrome-float mb-3 max-sm:sticky max-sm:top-(--chrome-clearance) max-sm:z-30"
      >
        <div className="glass bleed-x relative flex rounded-full p-1">
          <span
            aria-hidden
            className={`absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/2)] rounded-full bg-gradient-to-br from-accent-500 to-accent-600 shadow-md shadow-accent-600/30 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out ${THUMB_POSITION[tab]}`}
          />
          {TABS.map(({ value, label, icon: Icon }) => {
            const active = tab === value
            return (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(value)}
                className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-sm font-semibold transition-colors duration-300 active:scale-[0.98] ${
                  active ? 'text-white' : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            )
          })}
        </div>
      </div>

      <div role="tabpanel" hidden={tab !== 'foryou'}>
        {/* Trending hashtag chips — hidden while searching */}
        {!query && trendingTags.length > 0 && (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold tracking-tight text-neutral-700 dark:text-neutral-200">
              <SparklesIcon className="h-4 w-4 text-accent-500" />
              Trending tags
            </p>
            <div className="flex flex-wrap gap-1.5">
              {trendingTags.map((tag) => (
                <Link
                  key={tag}
                  href={`/explore?q=${encodeURIComponent(tag)}`}
                  className="rounded-full bg-black/5 px-3 py-1 text-[13px] text-neutral-600 transition-colors hover:bg-accent-500/15 hover:text-accent-800"
                >
                  {tag}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Only the unqueried "People you may know" rail swaps cards on
          follow — search results keep showing the real follow state. Hashtag
          queries show tagged posts only, so the people rail stays hidden. */}
        {!tag && (
          <PeopleResults
            users={users}
            query={query}
            onFollowChange={query ? undefined : handlePersonFollow}
          />
        )}

        {/* A button rather than a sentinel — auto-loading people here would keep
          pushing the posts section down the page. */}
        {!tag && usersMore && (
          <div className="mt-3 flex justify-center">
            <button
              onClick={() => loadMore('people')}
              disabled={morePending}
              className="flex items-center gap-2 rounded-full bg-black/5 px-4 py-1.5 text-[13px] text-neutral-600 transition-colors hover:bg-black/10 disabled:opacity-60"
            >
              {morePending ? <Spinner className="h-3.5 w-3.5" /> : null}
              Show more people
            </button>
          </div>
        )}

        {/* Trending posts — horizontal rail of media tiles; a sentinel at the
          end pages more posts in as it scrolls. */}
        {!query && (
          <PostRail
            label={
              <>
                <SparklesIcon className="h-[18px] w-[18px] text-accent-500" />
                Trending posts
              </>
            }
            posts={posts}
            emptyState={<EmptyState icon={<ListIcon />} title="No posts yet" />}
            tileClass="w-72 sm:w-80"
            hasMore={postsMore}
            pending={morePending}
            onLoad={() => loadMore('posts')}
          />
        )}

        {/* Discovery sections — hidden while searching, self-hiding when empty */}
        {!query && (
          <>
            <SpotlightRail
              spotlight={{ category: 'tanong', posts: unansweredPosts }}
              label="Be the first to answer"
              tileClass="w-72 sm:w-80"
              aspectClass="aspect-[4/3]"
              overlaySnippet
              badge={
                <span className="flex items-center gap-1 rounded-full bg-sky-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                  <QuestionIcon className="h-3 w-3" />
                  Unanswered
                </span>
              }
            />

            <PostRail
              label={
                <>
                  <CommentIcon className="h-[18px] w-[18px] text-accent-500" />
                  Hot discussions
                </>
              }
              posts={hotDiscussions}
            />

            {spotlights.map((spotlight) => (
              <SpotlightRail key={spotlight.category} spotlight={spotlight} />
            ))}
          </>
        )}

        {query && (
          <>
            <PostResults posts={posts} query={query} />
            <LoadSentinel
              hasMore={postsMore}
              pending={morePending}
              onLoadAction={() => loadMore('posts')}
            />
          </>
        )}
      </div>

      <div role="tabpanel" hidden={tab !== 'hangouts'}>
        {/* Same pattern as the For You section labels — accent bar + bold
            title + inline accent icon, with the subtitle tucked under it. */}
        <div className="mb-4 mt-1 flex gap-2.5">
          <span
            aria-hidden
            className="w-1 shrink-0 rounded-full bg-gradient-to-b from-accent-400 to-accent-600"
          />
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold tracking-tight text-neutral-800 dark:text-neutral-100">
              Tambayan
            </h2>
            <p className="mt-0.5 text-sm text-neutral-500">Is a Tagalog word for “hangout.”</p>
          </div>
        </div>
        <HangoutsApps presence={hangoutPresence} />
      </div>
    </div>
  )
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex gap-2.5">
      {/* Accent bar echoing the hero's gradient icon chip */}
      <span
        aria-hidden
        className="w-1 shrink-0 rounded-full bg-gradient-to-b from-accent-400 to-accent-600"
      />
      <p className="flex min-w-0 items-center gap-2 text-base font-bold tracking-tight text-neutral-800 dark:text-neutral-100">
        {children}
      </p>
    </div>
  )
}

// Horizontal snap rail — cards scroll sideways, chevrons hide at the edges
// and ride inside the rail bounds. On mobile the ul bleeds to the screen
// edges (the column's px-3) while its inner padding keeps the first tile
// aligned with the page — scrolling sweeps cards past the edge. scroll-px-3
// insets the snapport by the same padding so the first tile's snap position
// stays scrollLeft=0 (otherwise it'd rest at 12 and the left chevron would
// never hide). Shared by the user and post rails; hides entirely when empty
// unless an emptyState is given. Items start-aligned so mixed-height cards
// don't stretch.
function Rail({
  label,
  count,
  emptyState,
  children,
}: {
  label: ReactNode
  count: number
  emptyState?: ReactNode
  children: ReactNode
}) {
  const railRef = useRef<HTMLUListElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const updateRailEdges = () => {
    const rail = railRef.current
    if (!rail) return
    setCanScrollLeft(rail.scrollLeft > 4)
    setCanScrollRight(rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4)
  }

  useEffect(() => {
    updateRailEdges()
    window.addEventListener('resize', updateRailEdges)
    return () => window.removeEventListener('resize', updateRailEdges)
  }, [count])

  const scrollRail = (dir: 1 | -1) => {
    railRef.current?.scrollBy({
      left: dir * railRef.current.clientWidth * 0.85,
      behavior: 'smooth',
    })
  }

  if (count === 0 && !emptyState) return null

  return (
    <>
      <SectionLabel>{label}</SectionLabel>
      <div className="relative">
        <ul
          ref={railRef}
          onScroll={updateRailEdges}
          className="no-scrollbar flex snap-x snap-mandatory items-start gap-3 overflow-x-auto pb-2 max-sm:-mx-3 max-sm:scroll-px-3 max-sm:px-3"
        >
          {children}
          {count === 0 && <li className="w-full">{emptyState}</li>}
        </ul>
        {canScrollLeft && (
          <button
            type="button"
            aria-label="Scroll left"
            onClick={() => scrollRail(-1)}
            className="glass absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-neutral-600 shadow-md transition-all hover:text-accent-600 active:scale-95"
          >
            <ChevronLeftIcon className="h-5 w-5" />
          </button>
        )}
        {canScrollRight && (
          <button
            type="button"
            aria-label="Scroll right"
            onClick={() => scrollRail(1)}
            className="glass absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-neutral-600 shadow-md transition-all hover:text-accent-600 active:scale-95"
          >
            <ChevronRightIcon className="h-5 w-5" />
          </button>
        )}
      </div>
    </>
  )
}

function UserRail({
  label,
  users,
  emptyState,
  onFollowChange,
}: {
  label: string
  users: UserCardData[]
  emptyState?: ReactNode
  onFollowChange?: (user: UserCardData, following: boolean) => void
}) {
  return (
    <Rail label={label} count={users.length} emptyState={emptyState}>
      {users.map((user) => (
        <UserCoverCard
          key={user.id}
          user={user}
          className="w-44 shrink-0 snap-start sm:w-52"
          onFollowChange={
            onFollowChange ? (following) => onFollowChange(user, following) : undefined
          }
        />
      ))}
    </Rail>
  )
}

// Rail of uniform media tiles — the queries behind these sections filter
// to posts with an image or video, so every tile has a thumbnail. `badge`
// stamps a pill on every tile's top-left corner (e.g. "Unanswered"). When
// `onLoad` is given, a sentinel item sits at the rail's end and pages more
// posts in as it scrolls into view horizontally.
function PostRail({
  label,
  posts,
  badge,
  emptyState,
  tileClass = 'w-52 sm:w-60',
  aspectClass,
  overlaySnippet = false,
  hasMore = false,
  pending = false,
  onLoad,
}: {
  label: ReactNode
  posts: PostCardData[]
  badge?: ReactNode
  emptyState?: ReactNode
  /** Width classes per tile — pair with aspectClass to control height. */
  tileClass?: string
  /** Tile aspect ratio — defaults to portrait 3:4 inside RailPostCard. */
  aspectClass?: string
  /** Center the post's snippet over the tile — question-card treatment. */
  overlaySnippet?: boolean
  hasMore?: boolean
  pending?: boolean
  onLoad?: () => void
}) {
  return (
    <Rail label={label} count={posts.length} emptyState={emptyState}>
      {posts.map((post) => (
        <li key={post.id} className={`shrink-0 snap-start ${tileClass}`}>
          <RailPostCard
            post={post}
            badge={badge}
            aspectClass={aspectClass}
            overlaySnippet={overlaySnippet}
          />
        </li>
      ))}
      {onLoad && hasMore && (
        <li className="flex shrink-0 snap-start items-center justify-center px-3">
          <LoadSentinel
            hasMore={hasMore}
            pending={pending}
            onLoadAction={onLoad}
            rootMargin="0px 400px"
          />
        </li>
      )}
    </Rail>
  )
}

function PeopleResults({
  users,
  query,
  onFollowChange,
}: {
  users: UserCardData[]
  query: string
  onFollowChange?: (user: UserCardData, following: boolean) => void
}) {
  return (
    <UserRail
      label={query ? 'People' : 'People you may know'}
      users={users}
      onFollowChange={onFollowChange}
      emptyState={
        <EmptyState
          icon={query ? <SearchIcon /> : <UsersIcon />}
          title={query ? 'No people found' : 'No suggestions yet'}
          message={
            query ? `Nothing matches “${query}” — try a different search.` : 'Check back soon.'
          }
        />
      }
    />
  )
}

// "Hot in {category}" rail — tinted category icon in the section label.
function SpotlightRail({
  spotlight,
  label,
  badge,
  tileClass,
  aspectClass,
  overlaySnippet,
}: {
  spotlight: CategorySpotlight
  label?: string
  badge?: ReactNode
  tileClass?: string
  aspectClass?: string
  overlaySnippet?: boolean
}) {
  const entry = postCategory(spotlight.category)
  if (!entry || spotlight.posts.length === 0) return null
  const Icon = CATEGORY_ICONS[entry.icon]
  return (
    <PostRail
      label={
        <>
          <Icon className={`h-[18px] w-[18px] ${CATEGORY_TINTS[entry.tint].icon}`} />
          {label ?? `Hot in ${entry.label}`}
        </>
      }
      posts={spotlight.posts}
      badge={badge}
      tileClass={tileClass}
      aspectClass={aspectClass}
      overlaySnippet={overlaySnippet}
    />
  )
}

// Search results — vertical masonry with the classic bottom sentinel.
// (The unqueried trending list uses the horizontal PostRail instead.)
function PostResults({ posts, query }: { posts: PostCardData[]; query: string }) {
  const tag = hashtagQuery(query)
  return (
    <>
      <SectionLabel>{tag ? `Posts with #${tag}` : 'Posts'}</SectionLabel>
      {posts.length === 0 ? (
        <EmptyState
          icon={<SearchIcon />}
          title="No posts found"
          message={`Nothing matches “${query}” — try a different search.`}
        />
      ) : (
        <PostGrid posts={posts} />
      )}
    </>
  )
}

// Masonry — CSS columns; cards stay whole via break-inside-avoid and order
// flows down each column (same pattern as DiscoverFeed). Same card split as
// the feed's media filters — videos get the reel card, images the gallery
// card; shares and text posts keep the compact explore card.
function PostGrid({ posts }: { posts: PostCardData[] }) {
  return (
    <div className="columns-1 gap-3 lg:columns-2">
      {posts.map((post) => (
        <div key={post.id} className="mb-3 break-inside-avoid">
          {post.video ? (
            <ReelPost post={post} />
          ) : post.images.length > 0 ? (
            <PhotoPost post={post} />
          ) : (
            <ExplorePostCard post={post} />
          )}
        </div>
      ))}
    </div>
  )
}
