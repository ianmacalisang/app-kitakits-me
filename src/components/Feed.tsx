'use client'

import {
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react'

import { getNewerPosts, getPost, loadMorePosts } from '@/actions/posts'
import { recordPostViews } from '@/actions/postViews'
import {
  CATEGORY_TINTS,
  POST_CATEGORIES,
  type PostCategory,
  isPostCategory,
  postCategory,
} from '@/lib/categories'
import {
  LIVE_EVENT,
  POST_DELETED,
  POST_SAVE_TOGGLED,
  POST_UPDATED,
  type LiveEventDetail,
  type PostDeletedDetail,
  type PostSaveToggledDetail,
  type PostUpdatedDetail,
} from '@/lib/events'
import type { FeedSort, MediaFilter, PostCardData } from '@/lib/serialize'
import { isFeedSort, isMediaFilter } from '@/lib/serialize'

import { CATEGORY_ICONS } from './CategoryChip'
import { DateRangePicker } from './DateRangePicker'
import { HomeTabContext } from './HomeTabContext'
import { EmptyState } from './EmptyState'
import {
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  FilterIcon,
  ImageIcon,
  ListIcon,
  VideoIcon,
  XIcon,
} from './icons'
import { LoadSentinel } from './LoadSentinel'
import { PhotoPost } from './PhotoPost'
import { PostCard } from './PostCard'
import { ReelPost } from './ReelPost'
import { Spinner } from './Spinner'
import { usePullToRefresh } from './usePullToRefresh'

type CategoryFilter = PostCategory | 'all'

// The full filter state driving a fetch — media/category come from the
// shared filterable controls, sort/date range from the profile controls.
interface ActiveFilters {
  mediaFilter: MediaFilter
  category: CategoryFilter
  sort: FeedSort
  // Picked YYYY-MM-DD values — converted to local-day ISO bounds at fetch.
  from: string
  to: string
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

// A picked YYYY-MM-DD means that calendar day in the viewer's timezone, so
// the bounds are resolved client-side — the server receives plain ISO
// timestamps (`to` is exclusive: the start of the day after the end date).
const dayStartIso = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number)
  return new Date(y, m - 1, dd).toISOString()
}
const dayEndIso = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number)
  return new Date(y, m - 1, dd + 1).toISOString()
}
const isoRange = (from: string, to: string) => ({
  from: from && DATE_RE.test(from) ? dayStartIso(from) : undefined,
  to: to && DATE_RE.test(to) ? dayEndIso(to) : undefined,
})

// Live feed — new posts arrive instantly via the pushed 'feed:new' event;
// the interval is only a fallback for a dead/missing socket. AT_TOP_PX is
// how near the top counts as "at the top" for auto-prepending.
const LIVE_POLL_MS = 120_000
const AT_TOP_PX = 48

const MEDIA_FILTERS: {
  value: MediaFilter
  label: string
  hint: string
  icon: typeof ListIcon
}[] = [
  { value: 'all', label: 'All', hint: 'Every post, classic feed', icon: ListIcon },
  { value: 'images', label: 'Photos', hint: 'Gallery style photo feed', icon: ImageIcon },
  { value: 'videos', label: 'Videos', hint: 'Reels style video feed', icon: VideoIcon },
]

export function Feed({
  initialPosts,
  initialHasMore,
  authorId,
  emptyIcon = <ListIcon />,
  emptyTitle = 'No posts yet',
  emptyMessage,
  emptyAction,
  timeline = false,
  feed,
  filterable = false,
  sortable = false,
  dateFilter = false,
  initialSort = 'newest',
  mediaParam = 'media',
  fabOffset = 'calc(var(--dock-clearance) + 4.5rem)',
  initialMediaFilter = 'all',
  initialCategory = 'all',
  live = false,
  seenBefore,
  hasSeenPool = false,
  initialSeenPosts,
  initialSeenHasMore = false,
}: {
  initialPosts: PostCardData[]
  initialHasMore: boolean
  authorId?: number
  emptyIcon?: ReactNode
  emptyTitle?: ReactNode
  emptyMessage?: ReactNode
  emptyAction?: ReactNode
  timeline?: boolean
  feed?: 'following' | 'saved'
  filterable?: boolean
  // Newest/Oldest toggle — persisted in ?sort=, SSR-applied like the other
  // filters.
  sortable?: boolean
  // From/To date pickers — persisted in ?from=/?to=. Bounds are resolved in
  // the viewer's timezone, so SSR can't apply them: the mount restore reads
  // the params and refetches (first paint may show unfiltered posts).
  dateFilter?: boolean
  // Server-applied sort — the page reads ?sort= so the first paint is
  // already ordered.
  initialSort?: FeedSort
  // URL param the media filter reads/writes — the profile passes 'type'
  // because the Media tab's sub-selector already owns ?media= there.
  mediaParam?: string
  // Bottom offset for the mobile filter FAB — defaults to clearing the
  // home page's QR invite FAB; profile pages position it relative to the
  // profile designer FAB (stacked above it, or in its slot when absent).
  fabOffset?: string
  // Server-applied media filter — the page reads the media param so the
  // first paint is already filtered (no client flash of the All layout).
  initialMediaFilter?: MediaFilter
  // Same, for ?category= — the page filters by post category server-side.
  initialCategory?: CategoryFilter
  // Poll for posts newer than the feed's head — they auto-prepend at the
  // top, or queue behind a "new posts" pill while scrolled down.
  live?: boolean
  // Home-feed seen-splitting — the page freezes the seen-set at this
  // instant (impressions recorded mid-session can't shift pagination) and
  // ships the seen pool's first page when unseen is already exhausted. Its
  // presence activates the feature; saved/profile feeds never get it.
  seenBefore?: string
  hasSeenPool?: boolean
  initialSeenPosts?: PostCardData[]
  initialSeenHasMore?: boolean
}) {
  const [posts, setPosts] = useState(initialPosts)
  const [hasMore, setHasMore] = useState(initialHasMore)
  const [page, setPage] = useState(1)
  // Seen pool — already-viewed posts paged in seamlessly once the
  // unseen list exhausts. `posts` stays the unseen list so all existing
  // reconcile/live logic keeps operating on the same head.
  const [seenPosts, setSeenPosts] = useState<PostCardData[]>(initialSeenPosts ?? [])
  const [seenStarted, setSeenStarted] = useState(initialSeenPosts !== undefined)
  const [seenPage, setSeenPage] = useState(initialSeenPosts !== undefined ? 1 : 0)
  const [seenHasMore, setSeenHasMore] = useState(initialSeenHasMore)
  const [pending, startTransition] = useTransition()
  const [prevInitial, setPrevInitial] = useState(initialPosts)
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>(initialMediaFilter)
  const [category, setCategory] = useState<CategoryFilter>(initialCategory)
  const [sort, setSort] = useState<FeedSort>(initialSort)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [dateOpen, setDateOpen] = useState(false)
  const [fabOpen, setFabOpen] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)
  const categoryRef = useRef<HTMLDivElement>(null)
  const dateRef = useRef<HTMLDivElement>(null)
  const fabRef = useRef<HTMLDivElement>(null)
  const filterRestoredRef = useRef(false)
  // Bumped by every filter refetch — a loadMore that resolves after the
  // filters changed drops its (now stale) page instead of appending it.
  const filterGenRef = useRef(0)
  const [resetNonce, setResetNonce] = useState(0)

  // Reels mode is only "live" while the feed panel is the active home tab —
  // HomeTabs keeps inactive panels mounted, so without this the hidden
  // state would leak into the Activities/Saved tabs.
  const homeTab = useContext(HomeTabContext)
  const reelsMode = !timeline && mediaFilter === 'videos' && homeTab === 'feed'
  // Reel cards are actually mounted (from either pool) — drives the exit
  // control and the first-card alignment.
  const hasReelCards = reelsMode && (posts.length > 0 || seenPosts.length > 0)

  // Pull-to-refresh — the native gesture on window-scrolled feeds; engages
  // only at the top of the page and triggers router.refresh(). In reels
  // mode the gesture starts mid-document, so it engages once a drag
  // reaches the top instead.
  const ptr = usePullToRefresh({ dragToTop: reelsMode })

  // New posts fetched in the background but not yet inserted — they sit
  // behind the pill until the user taps it or scrolls back to the top.
  const [pendingNew, setPendingNew] = useState<PostCardData[]>([])
  // Refs give the poller/scroll callbacks the latest values without
  // re-subscribing on every posts change.
  const postsRef = useRef(posts)
  const seenPostsRef = useRef<PostCardData[]>(seenPosts)
  const pendingNewRef = useRef<PostCardData[]>([])

  useEffect(() => {
    postsRef.current = posts
  }, [posts])

  useEffect(() => {
    seenPostsRef.current = seenPosts
  }, [seenPosts])

  useEffect(() => {
    pendingNewRef.current = pendingNew
  }, [pendingNew])

  // The seen pool exists only for the home "following" feed — the page
  // sends `seenBefore` there and never for saved/profile feeds.
  const poolsEnabled = feed === 'following' && Boolean(seenBefore)
  const canHaveSeen = poolsEnabled && (hasSeenPool || initialSeenPosts !== undefined)
  const sentinelHasMore = hasMore || (canHaveSeen && (!seenStarted || seenHasMore))

  // Impression tracking — a post counts as seen once ≥60% of its card is on
  // screen. Ids queue in refs and flush batched every few seconds; rows
  // written mid-session land after `seenBefore`, so they never shift this
  // session's pagination. Share cards also mark the embedded original.
  const markedIdsRef = useRef(new Set<number>())
  const queuedIdsRef = useRef(new Set<number>())
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!poolsEnabled) return
    const flush = () => {
      if (queuedIdsRef.current.size === 0) return
      const ids = [...queuedIdsRef.current]
      queuedIdsRef.current.clear()
      void recordPostViews(ids)
    }
    const timer = setInterval(flush, 3000)
    const onHide = () => {
      if (document.hidden) flush()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
      flush()
    }
  }, [poolsEnabled])

  useEffect(() => {
    if (!poolsEnabled) return
    const root = listRef.current
    if (!root) return
    const mark = (el: Element) => {
      const { postId, embedId } = (el as HTMLElement).dataset
      for (const value of [postId, embedId]) {
        const id = Number(value)
        if (Number.isInteger(id) && id > 0 && !markedIdsRef.current.has(id)) {
          markedIdsRef.current.add(id)
          queuedIdsRef.current.add(id)
        }
      }
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) mark(entry.target)
        }
      },
      { threshold: 0.6 },
    )
    root.querySelectorAll('[data-post-id]').forEach((el) => io.observe(el))
    return () => io.disconnect()
    // Re-observes on list growth — `markedIdsRef` dedupes re-fire.
  }, [poolsEnabled, posts])

  // Media filter persists in the URL (?media=videos, or the param named by
  // mediaParam) so refreshes and shared links keep it. The page applies it
  // server-side, so this only refetches when the URL disagrees with what
  // SSR shipped.
  const urlMediaFilter = (): MediaFilter => {
    const v = new URLSearchParams(window.location.search).get(mediaParam)
    return isMediaFilter(v) ? v : 'all'
  }

  const urlCategory = (): CategoryFilter => {
    const v = new URLSearchParams(window.location.search).get('category')
    return isPostCategory(v) ? v : 'all'
  }

  const urlSort = (): FeedSort => {
    const v = new URLSearchParams(window.location.search).get('sort')
    return isFeedSort(v) ? v : 'newest'
  }

  const urlDate = (key: 'from' | 'to'): string => {
    const v = new URLSearchParams(window.location.search).get(key) ?? ''
    return DATE_RE.test(v) ? v : ''
  }

  // Writes a single param (null deletes it) while preserving siblings —
  // shared by the media/category/sort/date controls.
  const setParam = (name: string, value: string | null) => {
    const params = new URLSearchParams(window.location.search)
    if (value === null) params.delete(name)
    else params.set(name, value)
    const query = params.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`)
  }

  // URL is the source of truth for persisted controls; flags gate which
  // ones exist on this feed, state covers the rest.
  const currentFilters = (): ActiveFilters => ({
    mediaFilter: filterable ? urlMediaFilter() : mediaFilter,
    category: filterable ? urlCategory() : category,
    sort: sortable ? urlSort() : sort,
    from: dateFilter ? urlDate('from') : dateFrom,
    to: dateFilter ? urlDate('to') : dateTo,
  })

  const refetchPageOne = useCallback(
    (next: ActiveFilters) => {
      // Invalidates any loadMore still in flight for the old filters.
      filterGenRef.current += 1
      pendingNewRef.current = []
      setPendingNew([])
      // The seen pool re-derives under the new filters — the sentinel
      // refills it once the fresh unseen page exhausts.
      setSeenPosts([])
      setSeenStarted(false)
      setSeenPage(0)
      setSeenHasMore(false)
      startTransition(async () => {
        const result = await loadMorePosts({
          page: 1,
          authorId,
          feed,
          mediaFilter: next.mediaFilter,
          category: next.category,
          sort: next.sort,
          ...isoRange(next.from, next.to),
          ...(poolsEnabled ? { seenBefore, pool: 'unseen' as const } : {}),
        })
        setPosts(result.posts)
        setHasMore(result.hasMore)
        setPage(1)
      })
    },
    [authorId, feed, poolsEnabled, seenBefore],
  )

  // Any of the filter controls enables URL persistence + restore.
  const filtersEnabled = filterable || sortable || dateFilter

  useEffect(() => {
    if (!filtersEnabled || filterRestoredRef.current) return
    filterRestoredRef.current = true
    const next = currentFilters()
    if (
      next.mediaFilter === initialMediaFilter &&
      next.category === initialCategory &&
      next.sort === initialSort &&
      next.from === '' &&
      next.to === ''
    )
      return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing state with the URL param read on mount
    setMediaFilter(next.mediaFilter)
    setCategory(next.category)
    setSort(next.sort)
    setDateFrom(next.from)
    setDateTo(next.to)
    refetchPageOne(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only URL restoration; SSR values are the baseline
  }, [filtersEnabled, refetchPageOne])

  // After a server refresh resets the list to the unfiltered first page,
  // re-apply the URL filter instead of silently dropping it.
  useEffect(() => {
    if (!filtersEnabled || resetNonce === 0) return
    const next = currentFilters()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- re-syncing state with the URL param after a server refresh
    setMediaFilter(next.mediaFilter)
    setCategory(next.category)
    setSort(next.sort)
    setDateFrom(next.from)
    setDateTo(next.to)
    if (
      next.mediaFilter !== 'all' ||
      next.category !== 'all' ||
      next.sort !== 'newest' ||
      next.from !== '' ||
      next.to !== ''
    )
      refetchPageOne(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resetNonce-triggered re-sync; SSR values are the baseline
  }, [resetNonce, filtersEnabled, refetchPageOne])

  // Close the filter dropdowns on outside click (same pattern as AppNav).
  useEffect(() => {
    if (!filterOpen && !categoryOpen && !dateOpen && !fabOpen) return
    const close = (e: MouseEvent) => {
      if (!filterRef.current?.contains(e.target as Node)) setFilterOpen(false)
      if (!categoryRef.current?.contains(e.target as Node)) setCategoryOpen(false)
      if (!dateRef.current?.contains(e.target as Node)) setDateOpen(false)
      if (!fabRef.current?.contains(e.target as Node)) setFabOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [filterOpen, categoryOpen, dateOpen, fabOpen])

  // When the server data changes (e.g. after router.refresh()), reconcile: if the
  // refreshed first page matches what we already show, swap in the fresh page but
  // keep pages loaded via infinite scroll. A divergent head merges like
  // reconcileHead instead of resetting — the fresh page covers the window and
  // deeper loaded posts stay, so scroll position and pagination survive.
  if (prevInitial !== initialPosts) {
    setPrevInitial(initialPosts)
    const freshIds = new Set(initialPosts.map((p) => p.id))
    // Refreshed server data may already contain the queued posts — drop covered
    // ids, keep anything the fresh page hasn't reached. The ref re-syncs from
    // state in the effect above.
    const nextPending = pendingNew.filter((p) => !freshIds.has(p.id))
    if (nextPending.length !== pendingNew.length) setPendingNew(nextPending)
    // A refresh re-baselines the seen-set (new `seenBefore`) — merge the
    // fresh seen page instead of collapsing the pool back to page 1
    // mid-scroll: displayed cards patch in place, fresh entries append,
    // and cards still shown in the unseen list are never duplicated in.
    if (poolsEnabled) {
      const unseenIds = new Set(posts.map((p) => p.id))
      const freshSeen = (initialSeenPosts ?? []).filter((p) => !unseenIds.has(p.id))
      const freshSeenById = new Map(freshSeen.map((p) => [p.id, p]))
      setSeenPosts((prev) => {
        const have = new Set(prev.map((p) => p.id))
        return [
          ...prev.map((p) => freshSeenById.get(p.id) ?? p),
          ...freshSeen.filter((p) => !have.has(p.id)),
        ]
      })
      setSeenStarted((s) => s || initialSeenPosts !== undefined)
      setSeenPage((p) => (p === 0 && initialSeenPosts !== undefined ? 1 : p))
      setSeenHasMore((m) => m || initialSeenHasMore)
    }
    const sameHead =
      initialPosts.length > 0 &&
      posts.length >= initialPosts.length &&
      initialPosts.every((p, i) => posts[i].id === p.id)
    if (sameHead) {
      setPosts([...initialPosts, ...posts.slice(initialPosts.length)])
    } else if (poolsEnabled && posts.length > 0) {
      // Scored order re-ranks on every fetch — adopting the fresh page's
      // order reshuffles cards mid-session (e.g. right after interacting
      // with one). Keep displayed cards pinned: patch matching ones with
      // fresh data in place and queue fresh-but-undisplayed posts behind
      // the "new posts" pill instead (prepend when the feed isn't live).
      const freshById = new Map(initialPosts.map((p) => [p.id, p]))
      const displayedIds = new Set(posts.map((p) => p.id))
      const queuedNew = initialPosts.filter((p) => !displayedIds.has(p.id))
      const patched = posts.map((p) => freshById.get(p.id) ?? p)
      if (live) {
        // pendingNewRef re-syncs from state in the effect above.
        setPendingNew([...queuedNew, ...nextPending])
        setPosts(patched)
      } else {
        setPosts([...queuedNew, ...patched])
      }
      // URL filters outliving the refresh still re-apply — same as below.
      setResetNonce((n) => n + 1)
    } else {
      let kept: PostCardData[]
      if (feed === 'saved') {
        // Saved order is save-time, not post-time — merge by position like
        // reconcileHead does.
        const lastFreshIdx = posts.reduce((acc, p, i) => (freshIds.has(p.id) ? i : acc), -1)
        kept =
          lastFreshIdx >= 0
            ? posts.slice(lastFreshIdx + 1).filter((p) => !freshIds.has(p.id))
            : []
      } else if (poolsEnabled) {
        // Unreachable with loaded posts (handled above) — an empty list
        // just adopts the fresh page below.
        kept = []
      } else {
        const tail = initialPosts[initialPosts.length - 1]
        const sortOrder = currentFilters().sort
        kept = tail
          ? posts.filter(
              (p) =>
                !freshIds.has(p.id) &&
                (sortOrder === 'oldest'
                  ? p.createdAt > tail.createdAt ||
                    (p.createdAt === tail.createdAt && p.id > tail.id)
                  : p.createdAt < tail.createdAt ||
                    (p.createdAt === tail.createdAt && p.id < tail.id)),
            )
          : []
      }
      setPosts([...initialPosts, ...kept])
      if (kept.length === 0) {
        setPage(1)
        setHasMore(initialHasMore)
      }
      // URL filters outliving the refresh (client-only date bounds) still
      // re-apply — the effect only refetches when they differ from defaults.
      setResetNonce((n) => n + 1)
    }
  }

  const loadMore = useCallback(() => {
    if (pending) return
    const gen = filterGenRef.current
    startTransition(async () => {
      if (canHaveSeen && !hasMore) {
        // Unseen pool exhausted — page the seen pool below the divider.
        if (seenStarted && !seenHasMore) return
        const next = seenPage + 1
        const result = await loadMorePosts({
          page: next,
          authorId,
          feed,
          mediaFilter,
          category,
          sort,
          ...isoRange(dateFrom, dateTo),
          seenBefore,
          pool: 'seen',
        })
        if (gen !== filterGenRef.current) return
        setSeenStarted(true)
        setSeenPosts((prev) => {
          const ids = new Set([...prev, ...postsRef.current].map((p) => p.id))
          return [...prev, ...result.posts.filter((p) => !ids.has(p.id))]
        })
        setSeenHasMore(result.hasMore)
        setSeenPage(next)
        return
      }
      const next = page + 1
      const result = await loadMorePosts({
        page: next,
        authorId,
        feed,
        mediaFilter,
        category,
        sort,
        ...isoRange(dateFrom, dateTo),
        ...(poolsEnabled ? { seenBefore, pool: 'unseen' as const } : {}),
      })
      if (gen !== filterGenRef.current) return
      setPosts((prev) => {
        const seen = new Set([...prev, ...seenPosts].map((p) => p.id))
        return [...prev, ...result.posts.filter((p) => !seen.has(p.id))]
      })
      setHasMore(result.hasMore)
      setPage(next)
    })
  }, [
    pending,
    page,
    seenPage,
    hasMore,
    seenHasMore,
    seenStarted,
    authorId,
    feed,
    mediaFilter,
    category,
    sort,
    dateFrom,
    dateTo,
    poolsEnabled,
    canHaveSeen,
    seenBefore,
    seenPosts,
  ])

  // Full head reconcile — refetches page 1 with the active filters and merges
  // it over the loaded window: fresh data replaces matching posts (edits),
  // posts missing from the window drop out (deletes, lost access, unfollows),
  // and infinite-scroll pages below the fresh tail stay attached. Runs on the
  // fallback poll, on tab-return, and on mount — a back-navigation remount can
  // resurrect a cached render up to ~30s old (staleTimes.dynamic).
  //
  // Time-ordered feeds use the (createdAt, id) cursor of the fresh page's
  // last item as the window boundary — loaded posts older than it are beyond
  // page 1 by definition. The saved feed is ordered by save time, so it
  // reconciles by position instead: loaded items up to the deepest one still
  // present in the fresh page are window-covered, anything deeper is kept.
  const reconcileHead = useCallback(async () => {
    // The URL is the filter source of truth — state can lag a restore.
    const next = currentFilters()
    const result = await loadMorePosts({
      page: 1,
      authorId,
      feed,
      mediaFilter: next.mediaFilter,
      category: next.category,
      sort: next.sort,
      ...isoRange(next.from, next.to),
      ...(poolsEnabled ? { seenBefore, pool: 'unseen' as const } : {}),
    })
    const freshIds = new Set(result.posts.map((p) => p.id))
    if (poolsEnabled && postsRef.current.length > 0) {
      // Same stability merge as the initialPosts reconcile above — the
      // scored head re-ranks on every fetch, so displayed cards keep their
      // positions (fresh data patches in place) and only
      // fresh-but-undisplayed posts queue behind the "new posts" pill.
      const freshById = new Map(result.posts.map((p) => [p.id, p]))
      const displayedIds = new Set(postsRef.current.map((p) => p.id))
      const queuedNew = result.posts.filter((p) => !displayedIds.has(p.id))
      const patched = postsRef.current.map((p) => freshById.get(p.id) ?? p)
      if (live) {
        pendingNewRef.current = [
          ...queuedNew,
          ...pendingNewRef.current.filter((p) => !freshIds.has(p.id)),
        ]
        setPendingNew(pendingNewRef.current)
        setPosts(patched)
      } else {
        setPosts([...queuedNew, ...patched])
      }
      return
    }
    let kept: PostCardData[]
    if (feed === 'saved') {
      const lastFreshIdx = postsRef.current.reduce(
        (acc, p, i) => (freshIds.has(p.id) ? i : acc),
        -1,
      )
      kept =
        result.posts.length === 0
          ? []
          : postsRef.current.slice(lastFreshIdx + 1).filter((p) => !freshIds.has(p.id))
    } else if (poolsEnabled) {
      // Unreachable with loaded posts (handled above) — an empty list
      // just adopts the fresh page below.
      kept = []
    } else {
      const tail = result.posts[result.posts.length - 1]
      kept = tail
        ? postsRef.current.filter(
            (p) =>
              !freshIds.has(p.id) &&
              (next.sort === 'oldest'
                ? p.createdAt > tail.createdAt || (p.createdAt === tail.createdAt && p.id > tail.id)
                : p.createdAt < tail.createdAt ||
                  (p.createdAt === tail.createdAt && p.id < tail.id)),
          )
        : []
    }
    setPosts([...result.posts, ...kept])
    if (kept.length === 0) {
      setPage(1)
      setHasMore(result.hasMore)
    }
    // Queued "new posts" are inside the fresh page now — drop covered ids.
    pendingNewRef.current = pendingNewRef.current.filter((p) => !freshIds.has(p.id))
    setPendingNew(pendingNewRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- currentFilters reads the URL (source of truth); flags and fallback state are the deps
  }, [authorId, feed, live, mediaFilter, category, sort, dateFrom, dateTo, filterable, poolsEnabled, seenBefore])

  // Mount reconcile — SPA back-navigation can remount this feed from the
  // router cache with stale data; one page-1 fetch brings it current. On a
  // true first mount it's a redundant-but-harmless refetch.
  useEffect(() => {
    if (!document.hidden) void reconcileHead()
  }, [reconcileHead])

  // A post vanished — drop it (and share-cards embedding it) from the list
  // and from the queued "new posts" buffer. Backfills once if the visible
  // list collapsed while more pages exist.
  const removePost = useCallback(
    (postId: number) => {
      const matches = (p: PostCardData) => p.id === postId || p.sharedPost?.id === postId
      if (pendingNewRef.current.some(matches)) {
        pendingNewRef.current = pendingNewRef.current.filter((p) => !matches(p))
        setPendingNew(pendingNewRef.current)
      }
      setSeenPosts((prev) => (prev.some(matches) ? prev.filter((p) => !matches(p)) : prev))
      if (!postsRef.current.some(matches)) return
      const next = postsRef.current.filter((p) => !matches(p))
      setPosts(next)
      if (next.length === 0 && hasMore) void loadMore()
    },
    [hasMore, loadMore],
  )

  // Edited post data patches in place — the card is dropped when it no
  // longer matches the active media/category filters. Share-cards carrying
  // the post as their embed get the embedded fields refreshed too.
  const applyUpdated = useCallback(
    (updated: PostCardData) => {
      const matchesFilters =
        (category === 'all' ||
          (!updated.sharedPost && (updated.category ?? 'kwento') === category)) &&
        (mediaFilter === 'all' ||
          (mediaFilter === 'media' && (updated.images.length > 0 || Boolean(updated.video))) ||
          (mediaFilter === 'images' && updated.images.length > 0) ||
          (mediaFilter === 'videos' && Boolean(updated.video)))
      pendingNewRef.current = pendingNewRef.current.flatMap((p) =>
        p.id === updated.id ? (matchesFilters ? [updated] : []) : [p],
      )
      setPendingNew(pendingNewRef.current)
      const patch = (prev: PostCardData[]) =>
        prev.flatMap((p) => {
          if (p.id === updated.id) return matchesFilters ? [updated] : []
          if (p.sharedPost?.id === updated.id) {
            return [
              {
                ...p,
                sharedPost: {
                  ...p.sharedPost,
                  content: updated.content,
                  imageUrls: updated.images.map((i) => i.url),
                  video: updated.video,
                  linkPreview: updated.linkPreview,
                  category: updated.category ?? 'kwento',
                },
              },
            ]
          }
          return [p]
        })
      setPosts(patch)
      setSeenPosts(patch)
    },
    [category, mediaFilter],
  )

  // Cross-component sync — deletes/edits anywhere in the app (this tab's own
  // actions or a socket push from another session) patch every mounted feed,
  // including infinite-scroll pages the router.refresh() reconcile can't
  // reach. Not gated on `live`: the saved tab and profile feeds sync too.
  useEffect(() => {
    const onDeleted = (e: Event) => removePost((e as CustomEvent<PostDeletedDetail>).detail.postId)
    const onUpdated = (e: Event) => applyUpdated((e as CustomEvent<PostUpdatedDetail>).detail.post)
    const onLive = (e: Event) => {
      const detail = (e as CustomEvent<LiveEventDetail>).detail
      if (detail?.type === 'feed:delete') {
        removePost(detail.postId)
      } else if (detail?.type === 'feed:update') {
        const inList =
          postsRef.current.some(
            (p) => p.id === detail.postId || p.sharedPost?.id === detail.postId,
          ) || pendingNewRef.current.some((p) => p.id === detail.postId)
        if (!inList) return
        // Null means deleted or no longer readable (e.g. went followers-only).
        void getPost(detail.postId).then((post) => {
          if (post) applyUpdated(post)
          else removePost(detail.postId)
        })
      }
    }
    window.addEventListener(POST_DELETED, onDeleted)
    window.addEventListener(POST_UPDATED, onUpdated)
    window.addEventListener(LIVE_EVENT, onLive)
    return () => {
      window.removeEventListener(POST_DELETED, onDeleted)
      window.removeEventListener(POST_UPDATED, onUpdated)
      window.removeEventListener(LIVE_EVENT, onLive)
    }
  }, [removePost, applyUpdated])

  // Switching filters refetches page 1 with the new media constraint and
  // resets infinite-scroll state.
  // `force` lets the reels exit control work mid-pagination — the filter
  // generation guard discards the in-flight page.
  const applyMediaFilter = (next: MediaFilter, force = false) => {
    if (next === mediaFilter || (pending && !force)) return
    setMediaFilter(next)
    setParam(mediaParam, next === 'all' ? null : next)
    setPosts([]) // clear the view — a loader shows while the refetch runs
    refetchPageOne({ ...currentFilters(), mediaFilter: next })
  }

  // Category chips — same URL-persist + refetch flow as the media filter.
  const applyCategory = (next: CategoryFilter) => {
    if (next === category || pending) return
    setCategory(next)
    setParam('category', next === 'all' ? null : next)
    setPosts([])
    refetchPageOne({ ...currentFilters(), category: next })
  }

  // Newest/Oldest toggle — ?sort=oldest persists; 'newest' drops the param.
  const applySort = (next: FeedSort) => {
    if (next === sort || pending) return
    setSort(next)
    setParam('sort', next === 'newest' ? null : next)
    setPosts([])
    refetchPageOne({ ...currentFilters(), sort: next })
  }

  // Date-range pickers — ?from=/?to= persist as YYYY-MM-DD; an inverted
  // range (from after to) is swapped rather than erroring.
  const applyDates = (nextFrom: string, nextTo: string) => {
    if (nextFrom && nextTo && nextFrom > nextTo) [nextFrom, nextTo] = [nextTo, nextFrom]
    if ((nextFrom === dateFrom && nextTo === dateTo) || pending) return
    setDateFrom(nextFrom)
    setDateTo(nextTo)
    setParam('from', nextFrom || null)
    setParam('to', nextTo || null)
    setPosts([])
    refetchPageOne({ ...currentFilters(), from: nextFrom, to: nextTo })
  }

  const activeFilter = MEDIA_FILTERS.find((f) => f.value === mediaFilter) ?? MEDIA_FILTERS[0]
  const ActiveFilterIcon = activeFilter.icon
  const activeCategory = category === 'all' ? undefined : postCategory(category)
  const ActiveCategoryIcon = activeCategory ? CATEGORY_ICONS[activeCategory.icon] : FilterIcon

  const closeFilterMenus = () => {
    setFilterOpen(false)
    setCategoryOpen(false)
    setDateOpen(false)
    setFabOpen(false)
  }

  // Compact label for the date pill — "Jan 5 – 20", "From Jan 5", "Dates".
  const fmtDay = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const dateLabel =
    dateFrom && dateTo
      ? `${fmtDay(dateFrom)} – ${fmtDay(dateTo)}`
      : dateFrom
        ? `From ${fmtDay(dateFrom)}`
        : dateTo
          ? `Until ${fmtDay(dateTo)}`
          : 'Dates'

  // Option rows shared by the desktop dropdowns and the mobile FAB sheet.
  const categoryOptions = (
    <>
      <button
        type="button"
        role="option"
        aria-selected={category === 'all'}
        onClick={() => {
          closeFilterMenus()
          applyCategory('all')
        }}
        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
          category === 'all'
            ? 'bg-accent-500/10 text-accent-700'
            : 'text-neutral-600 hover:bg-white/70'
        }`}
      >
        <FilterIcon className="h-4 w-4 shrink-0 text-neutral-500" />
        <span className="min-w-0 flex-1">All</span>
        {category === 'all' && <CheckIcon className="h-3.5 w-3.5 shrink-0" />}
      </button>
      {POST_CATEGORIES.map((c) => {
        const active = category === c.value
        const Icon = CATEGORY_ICONS[c.icon]
        return (
          <button
            key={c.value}
            type="button"
            role="option"
            aria-selected={active}
            onClick={() => {
              closeFilterMenus()
              applyCategory(c.value)
            }}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
              active ? 'bg-accent-500/10 text-accent-700' : 'text-neutral-600 hover:bg-white/70'
            }`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${CATEGORY_TINTS[c.tint].icon}`} />
            <span className="min-w-0 flex-1">{c.label}</span>
            {active && <CheckIcon className="h-3.5 w-3.5 shrink-0" />}
          </button>
        )
      })}
    </>
  )
  const mediaOptions = MEDIA_FILTERS.map(({ value, label, hint, icon: Icon }) => {
    const active = mediaFilter === value
    return (
      <button
        key={value}
        type="button"
        role="option"
        aria-selected={active}
        onClick={() => {
          closeFilterMenus()
          applyMediaFilter(value)
        }}
        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors ${
          active ? 'bg-accent-500/10 text-accent-700' : 'text-neutral-600 hover:bg-white/70'
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold">{label}</span>
          <span
            className={`block text-[11px] leading-tight ${
              active ? 'text-accent-600/80' : 'text-neutral-400'
            }`}
          >
            {hint}
          </span>
        </span>
        {active && <CheckIcon className="h-3.5 w-3.5 shrink-0" />}
      </button>
    )
  })

  // Inline filter bar — desktop only; mobile gets the FAB sheet instead.
  const filterBar = filtersEnabled ? (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 max-sm:hidden">
      {/* Category dropdown — left side of the media filter. */}
      {filterable && (
        <div className="relative" ref={categoryRef}>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={categoryOpen}
            onClick={() => setCategoryOpen((open) => !open)}
            className="glass flex items-center gap-1.5 rounded-full py-1.5 pl-3 pr-2.5 text-xs font-semibold text-neutral-600 transition-all hover:text-neutral-800 active:scale-[0.97]"
          >
            <ActiveCategoryIcon
              className={`h-3.5 w-3.5 ${
                activeCategory ? CATEGORY_TINTS[activeCategory.tint].icon : 'text-accent-600'
              }`}
            />
            {activeCategory?.label ?? 'Category'}
            <ChevronDownIcon
              className={`h-3.5 w-3.5 text-neutral-400 transition-transform duration-200 ${
                categoryOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
          {categoryOpen && (
            <div
              role="listbox"
              aria-label="Filter posts by category"
              className="glass-pop motion-safe:animate-menu-pop absolute left-0 top-full z-20 mt-2 w-48 origin-top-left rounded-2xl p-1.5"
            >
              <p className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                Category
              </p>
              {categoryOptions}
            </div>
          )}
        </div>
      )}
      <div className="flex items-center gap-2">
        {filterable && (
          <div className="relative" ref={filterRef}>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((open) => !open)}
              className="glass flex items-center gap-1.5 rounded-full py-1.5 pl-3 pr-2.5 text-xs font-semibold text-neutral-600 transition-all hover:text-neutral-800 active:scale-[0.97]"
            >
              <ActiveFilterIcon className="h-3.5 w-3.5 text-accent-600" />
              {activeFilter.label}
              <ChevronDownIcon
                className={`h-3.5 w-3.5 text-neutral-400 transition-transform duration-200 ${
                  filterOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {filterOpen && (
              <div
                role="listbox"
                aria-label="Filter posts by media"
                className="glass-pop motion-safe:animate-menu-pop absolute right-0 top-full z-20 mt-2 w-56 origin-top-right rounded-2xl p-1.5"
              >
                <p className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                  Filter
                </p>
                {mediaOptions}
              </div>
            )}
          </div>
        )}
        {dateFilter && (
          <div className="relative" ref={dateRef}>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={dateOpen}
              onClick={() => setDateOpen((open) => !open)}
              className={`glass flex items-center gap-1.5 rounded-full py-1.5 pl-3 pr-2.5 text-xs font-semibold transition-all active:scale-[0.97] ${
                dateFrom || dateTo ? 'text-accent-700' : 'text-neutral-600 hover:text-neutral-800'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5 text-accent-600" />
              {dateLabel}
              <ChevronDownIcon
                className={`h-3.5 w-3.5 text-neutral-400 transition-transform duration-200 ${
                  dateOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {dateOpen && (
              <div
                role="dialog"
                aria-label="Filter posts by date"
                className="glass-pop motion-safe:animate-menu-pop absolute right-0 top-full z-20 mt-2 w-64 origin-top-right rounded-2xl p-3"
              >
                <DateRangePicker
                  from={dateFrom}
                  to={dateTo}
                  onApplyAction={(f, t) => {
                    closeFilterMenus()
                    applyDates(f, t)
                  }}
                  onClearAction={() => {
                    closeFilterMenus()
                    applyDates('', '')
                  }}
                />
              </div>
            )}
          </div>
        )}
        {sortable && (
          <button
            type="button"
            aria-pressed={sort === 'oldest'}
            title={sort === 'oldest' ? 'Showing oldest first' : 'Showing newest first'}
            onClick={() => applySort(sort === 'oldest' ? 'newest' : 'oldest')}
            className="glass flex items-center gap-1.5 rounded-full py-1.5 pl-3 pr-2.5 text-xs font-semibold text-neutral-600 transition-all hover:text-neutral-800 active:scale-[0.97]"
          >
            {sort === 'oldest' ? (
              <ChevronUpIcon className="h-3.5 w-3.5 text-accent-600" />
            ) : (
              <ChevronDownIcon className="h-3.5 w-3.5 text-accent-600" />
            )}
            {sort === 'oldest' ? 'Oldest' : 'Newest'}
          </button>
        )}
      </div>
    </div>
  ) : null

  // Mobile sheet options — tinted chips/segments beat the desktop list rows
  // at thumb size, and reuse the category tint tokens post chips already use.
  const categoryChips = (
    <>
      <button
        type="button"
        role="option"
        aria-selected={category === 'all'}
        onClick={() => {
          closeFilterMenus()
          applyCategory('all')
        }}
        className={`flex items-center gap-1 rounded-full border px-2 py-1.5 text-[10px] font-semibold transition-all active:scale-[0.97] ${
          category === 'all'
            ? 'border-transparent bg-accent-600 text-white shadow-md shadow-accent-600/30'
            : 'border-neutral-300/60 bg-white/60 text-neutral-600 hover:bg-white/80'
        }`}
      >
        <ListIcon className="h-3 w-3 shrink-0" />
        <span className="truncate">All</span>
      </button>
      {POST_CATEGORIES.map((c) => {
        const active = category === c.value
        const Icon = CATEGORY_ICONS[c.icon]
        return (
          <button
            key={c.value}
            type="button"
            role="option"
            aria-selected={active}
            onClick={() => {
              closeFilterMenus()
              applyCategory(c.value)
            }}
            className={`flex items-center gap-1 rounded-full border px-2 py-1.5 text-[10px] font-semibold transition-all active:scale-[0.97] ${
              active ? CATEGORY_TINTS[c.tint].chipActive : CATEGORY_TINTS[c.tint].chip
            }`}
          >
            <Icon className="h-3 w-3 shrink-0" />
            <span className="truncate">{c.label}</span>
          </button>
        )
      })}
    </>
  )
  const segmentButton = (active: boolean) =>
    `flex items-center justify-center gap-1 rounded-lg px-1 py-2 transition-all active:scale-[0.97] ${
      active
        ? 'bg-accent-600 text-white shadow-md shadow-accent-600/30'
        : 'text-neutral-500 hover:bg-white/80 hover:text-neutral-700'
    }`
  const mediaSegment = MEDIA_FILTERS.map(({ value, label, icon: Icon }) => {
    const active = mediaFilter === value
    return (
      <button
        key={value}
        type="button"
        role="option"
        aria-selected={active}
        onClick={() => {
          closeFilterMenus()
          applyMediaFilter(value)
        }}
        className={segmentButton(active)}
      >
        <Icon className="h-3.5 w-3.5" />
        <span className="text-[10px] font-semibold leading-none">{label}</span>
      </button>
    )
  })

  // The FAB icon is the selected media filter's own icon (All/Photos/
  // Videos); the corner dot is tinted to the selected category's color,
  // plain white when any other control is engaged.
  const FabIcon = ActiveFilterIcon
  const fabDot = activeCategory
    ? CATEGORY_TINTS[activeCategory.tint].dot
    : mediaFilter !== 'all' || sort !== 'newest' || dateFrom !== '' || dateTo !== ''
      ? 'bg-white'
      : undefined

  // Reels take over the viewport on mobile — while the Videos filter is
  // active the HomeTabs pill hides (CSS) and an exit control takes its
  // place at the top-left; tapping it drops back to the unfiltered feed
  // (unmounting .reel-snap releases the document snap).

  // Mobile FAB — replaces the inline bar under sm. Stacks just above the QR
  // invite FAB (dock clearance + QR's 1rem offset + its 3rem height) with
  // the same btn-primary treatment; the sheet opens upward and holds both
  // selectors. In reels mode it's replaced by a top-left exit button. The
  // touchstart stop keeps sheet scrolls from registering as a
  // pull-to-refresh gesture.
  const filterFab = filtersEnabled ? (
    // Only once reel cards are actually mounted — the empty/loading branch
    // keeps the normal FAB since no .reel-snap is up yet.
    hasReelCards ? (
      <div className="fixed left-[calc(1rem+env(safe-area-inset-left))] top-[calc(var(--chrome-clearance)+0.5rem)] z-30 sm:hidden">
        <button
          type="button"
          aria-label="Exit reels"
          title="Exit reels"
          onClick={() => {
            applyMediaFilter('all', true)
            window.scrollTo({ top: 0 })
          }}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/70 active:scale-95"
        >
          <XIcon className="h-5 w-5" />
        </button>
      </div>
    ) : (
      <div
        ref={fabRef}
        onTouchStart={(e) => e.stopPropagation()}
        style={{ bottom: fabOffset }}
        className="fixed right-4 z-30 sm:hidden"
      >
        {fabOpen && (
          <div
            role="dialog"
            aria-label="Filter posts"
            className="glass-pop motion-safe:animate-menu-pop absolute bottom-full right-0 mb-2.5 max-h-[65vh] w-64 origin-bottom-right overflow-y-auto rounded-3xl p-2.5"
          >
            {filterable && (
              <>
                <p className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                  Category
                </p>
                <div role="listbox" aria-label="Category" className="grid grid-cols-3 gap-1">
                  {categoryChips}
                </div>
                <p className="px-1 pb-1.5 pt-3 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                  Filter
                </p>
                <div
                  role="listbox"
                  aria-label="Media type"
                  className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-200/50 p-1"
                >
                  {mediaSegment}
                </div>
              </>
            )}
            {dateFilter && (
              <>
                <p className="px-1 pb-1.5 pt-3 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                  Date
                </p>
                <DateRangePicker
                  from={dateFrom}
                  to={dateTo}
                  onApplyAction={(f, t) => {
                    closeFilterMenus()
                    applyDates(f, t)
                  }}
                  onClearAction={() => {
                    closeFilterMenus()
                    applyDates('', '')
                  }}
                />
              </>
            )}
            {sortable && (
              <>
                <p className="px-1 pb-1.5 pt-3 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                  Sort
                </p>
                <div
                  role="listbox"
                  aria-label="Sort order"
                  className="grid grid-cols-2 gap-1 rounded-xl bg-neutral-200/50 p-1"
                >
                  {(['newest', 'oldest'] as const).map((value) => {
                    const active = sort === value
                    const Icon = value === 'oldest' ? ChevronUpIcon : ChevronDownIcon
                    return (
                      <button
                        key={value}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          closeFilterMenus()
                          applySort(value)
                        }}
                        className={segmentButton(active)}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span className="text-[10px] font-semibold leading-none capitalize">
                          {value}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </>
            )}
          </div>
        )}
        <button
          type="button"
          aria-label="Filter posts"
          title="Filter posts"
          aria-haspopup="dialog"
          aria-expanded={fabOpen}
          onClick={() => setFabOpen((open) => !open)}
          className="btn-primary relative flex h-12 w-12 items-center justify-center rounded-full shadow-xl shadow-accent-900/25 transition-all active:scale-95"
        >
          <FabIcon className="h-5 w-5" />
          {fabDot && (
            <span
              className={`absolute -right-1 -top-1 h-5 w-5 rounded-full border-2 border-white ${fabDot}`}
            />
          )}
        </button>
      </div>
    )
  ) : null

  // Saved feed only: keep the list in sync with bookmark toggles on any post
  // card — newly saved posts are prepended (most-recent-first order), unsaved
  // posts drop out. When the last visible card is unsaved but more pages
  // exist, pull the next one in.
  useEffect(() => {
    if (feed !== 'saved') return
    const onToggled = (event: Event) => {
      const { postId, saved } = (event as CustomEvent<PostSaveToggledDetail>).detail
      if (saved) {
        void getPost(postId).then((post) => {
          if (!post) return
          setPosts((prev) => (prev.some((p) => p.id === post.id) ? prev : [post, ...prev]))
        })
      } else {
        setPosts((prev) => prev.filter((p) => p.id !== postId))
        if (posts.length === 1 && posts[0]?.id === postId && hasMore) loadMore()
      }
    }
    window.addEventListener(POST_SAVE_TOGGLED, onToggled)
    return () => window.removeEventListener(POST_SAVE_TOGGLED, onToggled)
  }, [feed, posts, hasMore, loadMore])

  // Insert the queued posts at the head — called from the pill and when the
  // user scrolls back to the top while the pill is up.
  const flushNew = useCallback(() => {
    const pending = pendingNewRef.current
    if (pending.length === 0) return
    pendingNewRef.current = []
    setPendingNew([])
    setPosts((prev) => {
      const seen = new Set(prev.map((p) => p.id))
      return [...pending.filter((p) => !seen.has(p.id)), ...prev]
    })
  }, [])

  // Live updates — 'feed:new' pushes trigger an immediate fetch of posts
  // newer than the head; the interval and tab-return do a full head reconcile
  // so deletes/edits that slipped through land too. Near the top new posts
  // prepend silently; scrolled down they queue behind the pill. An empty
  // feed has no cursor to diff against — it reconciles instead, which is how
  // it comes alive. Skips while the tab is hidden (same pattern as the
  // AppNav poller).
  useEffect(() => {
    if (!live) return

    let inFlight = false
    const tick = async () => {
      if (inFlight || document.hidden) return
      const head = postsRef.current[0]
      // Oldest-first walks history forward — new posts land at the tail, so
      // the head-diff poll can't see them; the reconcile covers the loaded
      // window instead.
      if (!head || sort === 'oldest') {
        inFlight = true
        try {
          await reconcileHead()
        } finally {
          inFlight = false
        }
        return
      }
      inFlight = true
      try {
        // Under scored order the top card isn't the newest — the "newer
        // than" cursor tracks max(createdAt) or the poll would refetch
        // everything since an old-but-hot head post's date.
        const newest = postsRef.current.reduce(
          (m, p) =>
            p.createdAt > m.createdAt || (p.createdAt === m.createdAt && p.id > m.id) ? p : m,
          head,
        )
        const result = await getNewerPosts({
          afterId: newest.id,
          afterCreatedAt: newest.createdAt,
          authorId,
          feed,
          mediaFilter,
          category,
          ...isoRange(dateFrom, dateTo),
        })
        const seen = new Set([
          ...postsRef.current.map((p) => p.id),
          ...seenPostsRef.current.map((p) => p.id),
          ...pendingNewRef.current.map((p) => p.id),
        ])
        const incoming = result.posts.filter((p) => !seen.has(p.id))
        if (incoming.length === 0) return
        // Reels never auto-prepend — inserting a card above the one being
        // watched would yank the snap position mid-video.
        if (window.scrollY <= AT_TOP_PX && !reelsMode) {
          // Flush any queued (older) posts first so the head stays newest-first.
          flushNew()
          setPosts((prev) => {
            const ids = new Set(prev.map((p) => p.id))
            return [...incoming.filter((p) => !ids.has(p.id)), ...prev]
          })
        } else {
          pendingNewRef.current = [...pendingNewRef.current, ...incoming]
          setPendingNew(pendingNewRef.current)
        }
      } finally {
        inFlight = false
      }
    }

    const onLive = (e: Event) => {
      const detail = (e as CustomEvent<LiveEventDetail>).detail
      if (detail?.type !== 'feed:new') return
      // Profile feeds only care about that author's posts; the following
      // feed is already scoped by the push (followers only).
      if (authorId && detail.authorId !== authorId) return
      void tick()
    }
    const reconcile = async () => {
      if (inFlight || document.hidden) return
      inFlight = true
      try {
        await reconcileHead()
      } finally {
        inFlight = false
      }
    }
    const onVisible = () => {
      if (!document.hidden) void reconcile()
    }
    const timer = setInterval(() => void reconcile(), LIVE_POLL_MS)
    window.addEventListener(LIVE_EVENT, onLive)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener(LIVE_EVENT, onLive)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [
    live,
    authorId,
    feed,
    mediaFilter,
    category,
    sort,
    dateFrom,
    dateTo,
    flushNew,
    reconcileHead,
    reelsMode,
  ])

  // Scrolling back to the top flushes the queued posts — the pill is only
  // meant for while the head of the feed is out of view.
  useEffect(() => {
    if (!live || pendingNew.length === 0) return
    const onScroll = () => {
      if (window.scrollY <= AT_TOP_PX) flushNew()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [live, pendingNew.length, flushNew])

  // Document offset of the reel list's first card on phones, or null.
  const reelListTop = () => {
    const list = listRef.current
    if (!list || !window.matchMedia('(max-width: 639px)').matches) return null
    return list.getBoundingClientRect().top + window.scrollY
  }

  // Entering reels lands exactly on the first card — the hidden tab pill
  // and rail spacing above it would otherwise leave the opening reel
  // pushed down with its caption and controls off-screen until the
  // browser decides to re-snap.
  const reelsAlignedRef = useRef(false)
  useEffect(() => {
    if (!hasReelCards) {
      reelsAlignedRef.current = false
      return
    }
    if (reelsAlignedRef.current) return
    reelsAlignedRef.current = true
    const top = reelListTop()
    if (top !== null && window.scrollY < top) window.scrollTo({ top })
  }, [hasReelCards])

  const showNewPosts = () => {
    flushNew()
    window.scrollTo({ top: (reelsMode && reelListTop()) || 0, behavior: 'smooth' })
  }

  const newPostsPill =
    live && pendingNew.length > 0 ? (
      <div
        role="status"
        className={`pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4 ${
          // Reels hide the header — sit level with the reel's top controls.
          reelsMode ? 'top-20 max-sm:top-[calc(var(--chrome-clearance)+0.5rem)]' : 'top-20'
        }`}
      >
        <button
          type="button"
          onClick={showNewPosts}
          className={`motion-safe:animate-toast-in pointer-events-auto flex items-center gap-1.5 rounded-full text-sm ${
            reelsMode
              ? 'h-11 bg-black/55 px-4 font-semibold text-white backdrop-blur-sm'
              : 'btn-primary px-4 py-2'
          }`}
        >
          <ChevronDownIcon className="h-4 w-4 rotate-180" />
          {pendingNew.length === 1 ? '1 new post' : `${pendingNew.length} new posts`}
        </button>
      </div>
    ) : null

  // Pull indicator — tracks the finger (rotation mirrors pull depth) and
  // holds at a fixed height while the refresh runs.
  const pullIndicator = (
    <div
      aria-hidden
      className="flex items-end justify-center overflow-hidden transition-[height] duration-200 ease-out"
      style={{ height: ptr.refreshing ? 40 : ptr.pull }}
    >
      <div className="mb-2" style={{ transform: `rotate(${ptr.pull * 4}deg)` }}>
        <Spinner className="h-5 w-5" />
      </div>
    </div>
  )

  if (posts.length === 0 && seenPosts.length === 0) {
    return (
      <div {...ptr.handlers}>
        {pullIndicator}
        {filterBar}
        {filterFab}
        {pending ? (
          <div className="flex min-h-[50vh] items-center justify-center">
            <Spinner className="h-6 w-6" />
          </div>
        ) : sentinelHasMore ? (
          // A filtered refetch can empty the unseen pool while the seen
          // pool still holds matching posts — keep the sentinel mounted so
          // it pages them in instead of dead-ending on the empty state.
          <LoadSentinel hasMore pending={pending} onLoadAction={loadMore} />
        ) : (
          <EmptyState icon={emptyIcon} title={emptyTitle} message={emptyMessage}>
            {emptyAction}
          </EmptyState>
        )}
      </div>
    )
  }

  if (!timeline) {
    return (
      <div {...ptr.handlers}>
        {pullIndicator}
        {newPostsPill}
        {filterBar}
        {filterFab}
        {/* Photos → Instagram-feed-style cards; Videos → reels-style tall
            cards. A post whose media lives on the embedded share falls back
            to the normal card. */}
        <div className={`transition-opacity ${pending ? 'opacity-60' : ''}`}>
          <div
            ref={listRef}
            className={`flex flex-col ${reelsMode ? 'reel-snap gap-4 max-sm:gap-0' : 'gap-3'}`}
          >
            {posts.map((post) => {
              const card =
                mediaFilter === 'videos' && post.video ? (
                  <ReelPost post={post} />
                ) : mediaFilter === 'images' && post.images.length > 0 ? (
                  <PhotoPost post={post} />
                ) : (
                  <PostCard post={post} />
                )
              // The data-post-id wrapper feeds the impression observer —
              // kept off non-pool feeds so their DOM stays untouched.
              return poolsEnabled ? (
                <div key={post.id} data-post-id={post.id} data-embed-id={post.sharedPost?.id}>
                  {card}
                </div>
              ) : (
                <Fragment key={post.id}>{card}</Fragment>
              )
            })}
            {/* Seen pool — already-viewed posts flow in continuously once
                the unseen list exhausts; no visual break. */}
            {seenPosts.map((post) =>
              mediaFilter === 'videos' && post.video ? (
                <ReelPost key={post.id} post={post} />
              ) : mediaFilter === 'images' && post.images.length > 0 ? (
                <PhotoPost key={post.id} post={post} />
              ) : (
                <PostCard key={post.id} post={post} />
              ),
            )}
          </div>
          <LoadSentinel hasMore={sentinelHasMore} pending={pending} onLoadAction={loadMore} />
        </div>
      </div>
    )
  }

  return (
    <div {...ptr.handlers}>
      {pullIndicator}
      {newPostsPill}
      {filterBar}
      {filterFab}
      <div className="flex flex-col">
        {posts.map((post, i) => {
          const date = new Date(post.createdAt)
          const prev = i > 0 ? new Date(posts[i - 1].createdAt) : null
          const sameDay =
            prev !== null &&
            prev.getFullYear() === date.getFullYear() &&
            prev.getMonth() === date.getMonth() &&
            prev.getDate() === date.getDate()
          const showYear = !prev || prev.getFullYear() !== date.getFullYear()
          const isFirst = i === 0
          const isLast = i === posts.length - 1
          return (
            <div key={post.id} className="flex">
              {/* Date column + spine hidden on mobile — the card bleeds
                  edge-to-edge like the home feed instead. */}
              <div className="w-11 shrink-0 pt-4 text-right max-sm:hidden">
                {!sameDay && (
                  <>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                      {date.toLocaleDateString('en-US', { month: 'short' })}
                    </p>
                    <p className="text-sm font-semibold leading-tight text-neutral-600">
                      {date.getDate()}
                    </p>
                    {showYear && (
                      <p className="mt-0.5 text-[10px] font-medium text-neutral-400">
                        {date.getFullYear()}
                      </p>
                    )}
                  </>
                )}
              </div>
              <div className="relative mx-3 w-2.5 shrink-0 max-sm:hidden">
                <span
                  aria-hidden
                  className={`absolute left-1/2 w-px -translate-x-1/2 bg-neutral-300/80 ${
                    isFirst && isLast
                      ? 'hidden'
                      : isLast
                        ? 'top-0 h-[31px]'
                        : isFirst
                          ? 'bottom-0 top-[26px]'
                          : 'inset-y-0'
                  }`}
                />
                <span
                  aria-hidden
                  className="absolute left-1/2 top-[26px] h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-accent-500"
                />
              </div>
              <div className="min-w-0 flex-1 pb-4 max-sm:pb-3">
                <PostCard post={post} />
              </div>
            </div>
          )
        })}
      </div>
      <LoadSentinel hasMore={hasMore} pending={pending} onLoadAction={loadMore} />
    </div>
  )
}
