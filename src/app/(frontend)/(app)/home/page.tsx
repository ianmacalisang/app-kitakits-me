import Link from 'next/link'
import { redirect } from 'next/navigation'
import { cache, Suspense } from 'react'

import { LazyActivities } from '@/components/ActivitiesView'
import { ActivityListSkeleton } from '@/components/ActivityListSkeleton'
import { Feed } from '@/components/Feed'
import { HomeTabs } from '@/components/HomeTabs'
import {
  ActivityIcon,
  BookmarkIcon,
  ChevronRightIcon,
  HomeIcon,
  QrCodeIcon,
  UsersIcon,
} from '@/components/icons'
import { OnlineMutuals } from '@/components/OnlineMutuals'
import { PostListSkeleton } from '@/components/PostListSkeleton'
import { getFollowingActivities } from '@/lib/activities'
import { getCurrentUser } from '@/lib/auth'
import { isPostCategory, type PostCategory } from '@/lib/categories'
import { getFollowGraph } from '@/lib/followGraph'
import { getMutuals } from '@/lib/mutuals'
import { getPayloadClient } from '@/lib/payload'
import {
  FEED_PAGE_SIZE,
  categoryFilterClauses,
  getSavedPosts,
  getUnseenFeedPage,
  hydratePosts,
  mediaFilterClauses,
  seenPostIds,
} from '@/lib/posts'
import { type MediaFilter, type PostCardData } from '@/lib/serialize'
import { HOME_TABS, type HomeTab } from '@/lib/tabs'
import type { User } from '@/payload-types'

export const metadata = { title: 'Home' }

const MEDIA_FILTERS = new Set<MediaFilter>(['all', 'media', 'images', 'videos'])

// The viewer's follow graph powers the feed (followees) and activities
// (followees + mutuals) panels — cache() dedupes the query so the two
// Suspense boundaries don't each run it.
const getGraph = cache(async (user: User) => {
  const payload = await getPayloadClient()
  return getFollowGraph(payload, user)
})

// Static shell — renders instantly; the invite card and outer chrome are
// visible while the tab pill and panels stream in.
export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ media?: string; category?: string; tab?: string }>
}) {
  return (
    <div className="flex flex-col gap-4 max-sm:-mt-4">
      <h1 className="sr-only">Home</h1>
      <Link
        href="/invite"
        className="glass bleed-x group flex items-center gap-3.5 rounded-3xl p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent-300/60 hover:shadow-lg hover:shadow-accent-600/10 max-sm:hidden"
      >
        <span className="btn-accent-soft flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
          <QrCodeIcon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-neutral-800">Your invite code</span>
          <span className="block text-xs text-neutral-500">
            Share it with friends — a quick scan and you&apos;ll follow each other instantly.
          </span>
        </span>
        <ChevronRightIcon className="h-4 w-4 shrink-0 text-neutral-400 transition-transform group-hover:translate-x-0.5" />
      </Link>
      {/* Mobile FAB — floats above the bottom dock (--dock-clearance covers
          the dock height + its bottom offset; it collapses while the dock is
          auto-hidden so the FAB drops to the freed space) in place of the
          card above. Hidden while the immersive reels view is up. */}
      <Link
        href="/invite"
        aria-label="Your invite code"
        title="Your invite code"
        className="invite-fab btn-primary fixed bottom-[calc(var(--dock-clearance)+1rem)] right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full shadow-xl shadow-accent-900/25 sm:hidden"
      >
        <QrCodeIcon className="h-5 w-5" />
      </Link>
      <Suspense fallback={<HomeFeedFallback />}>
        <HomeFeed searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

// Placeholder for the mutuals rail while its query streams in — mirrors the
// cardless cover-photo tiles so the feed doesn't jump when the rail lands.
function MutualsRailSkeleton() {
  return (
    <div aria-hidden className="bleed-x mb-3 max-sm:mt-4">
      <div className="flex gap-2.5 overflow-hidden pb-1">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-48 w-40 shrink-0 animate-pulse rounded-xl bg-neutral-200/70"
          />
        ))}
      </div>
    </div>
  )
}

// Tab shell — resolves after just auth + searchParams, so the pill paints
// while each tab's data loads behind its own Suspense boundary. A slow query
// can no longer hold up the rest of the page.
async function HomeFeed({
  searchParams,
}: {
  searchParams: Promise<{ media?: string; category?: string; tab?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  // ?media=images|videos, ?category=x, and ?tab=x persist the feed filters and
  // selected tab across refreshes — validated here so the first paint is right.
  const { media: rawMedia, category: rawCategory, tab: rawTab } = await searchParams
  const mediaFilter: MediaFilter =
    rawMedia && MEDIA_FILTERS.has(rawMedia as MediaFilter) ? (rawMedia as MediaFilter) : 'all'
  const categoryFilter: PostCategory | 'all' = isPostCategory(rawCategory) ? rawCategory : 'all'
  const initialTab: HomeTab | undefined = (HOME_TABS as readonly string[]).includes(rawTab ?? '')
    ? (rawTab as HomeTab)
    : undefined

  // Left un-awaited — HomeTabs reads it via use() inside its own Suspense, so
  // the badge streams in without holding up the pill. A failed count just
  // hides the badge.
  const savedCount = (async () => {
    const payload = await getPayloadClient()
    const result = await payload.count({
      collection: 'saves',
      where: { user: { equals: user.id } },
      user,
      overrideAccess: false,
    })
    return result.totalDocs
  })().catch(() => 0)

  return (
    <HomeTabs
      initialTab={initialTab}
      savedCount={savedCount}
      mutualsRail={
        <Suspense fallback={<MutualsRailSkeleton />}>
          <MutualsRail />
        </Suspense>
      }
      feedPanel={
        <Suspense fallback={<PostListSkeleton />}>
          <FeedPanel mediaFilter={mediaFilter} categoryFilter={categoryFilter} />
        </Suspense>
      }
      // The activities query only runs when the tab is opened: direct
      // ?tab=activities loads stream the page as a promise into the same
      // LazyActivities every other load defers to a client-side fetch on
      // first activation. Keeping one component identity matters — a
      // router.refresh() while the tab is open must not swap in a fresh SSR
      // panel, or the mounted list (and scroll position) resets to page 1.
      activitiesPanel={
        <Suspense fallback={<ActivityListSkeleton />}>
          <LazyActivities
            viewerId={user.id}
            initialData={
              initialTab === 'activities'
                ? getGraph(user).then((graph) => getFollowingActivities(user, graph, 1))
                : undefined
            }
          />
        </Suspense>
      }
      savedPanel={
        <Suspense fallback={<PostListSkeleton />}>
          <SavedPanel />
        </Suspense>
      }
    />
  )
}

// Suspense fallback: a non-interactive replica of the rail + HomeTabs pill
// (Feed active) over post skeletons — only shown until auth + params resolve.
function HomeFeedFallback() {
  const tabs = [
    { label: 'Feed', icon: HomeIcon },
    { label: 'Activities', icon: ActivityIcon },
    { label: 'Saved', icon: BookmarkIcon },
  ]
  return (
    <section aria-busy="true" aria-label="Loading home feed">
      <MutualsRailSkeleton />
      {/* Mirrors the real tablist's mobile stickiness so the pill doesn't
          jump when the streamed component replaces this fallback. */}
      <div className="chrome-float mb-3 max-sm:sticky max-sm:top-(--chrome-clearance) max-sm:z-30">
        <div className="glass bleed-x relative flex rounded-full p-1">
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full bg-gradient-to-br from-accent-500 to-accent-600 shadow-md shadow-accent-600/30"
          />
          {tabs.map(({ label, icon: Icon }, i) => (
            <span
              key={label}
              className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-sm font-semibold ${
                i === 0 ? 'text-white' : 'text-neutral-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </span>
          ))}
        </div>
      </div>
      <PostListSkeleton />
    </section>
  )
}

async function MutualsRail() {
  const user = await getCurrentUser()
  if (!user) return null
  const mutuals = await getMutuals(user)
  return <OnlineMutuals mutuals={mutuals} />
}

async function FeedPanel({
  mediaFilter,
  categoryFilter,
}: {
  mediaFilter: MediaFilter
  categoryFilter: PostCategory | 'all'
}) {
  const user = await getCurrentUser()
  if (!user) return null
  const payload = await getPayloadClient()
  const { authorIds } = await getGraph(user)

  // Session freeze — impressions recorded before this instant are excluded
  // from the unseen pool; anything seen mid-session doesn't shift pages.
  const seenBefore = new Date().toISOString()
  const seenIds = await seenPostIds(user, seenBefore, authorIds)

  const unseen = await getUnseenFeedPage(payload, user, {
    page: 1,
    authorIds,
    seenIds,
    mediaFilter,
    category: categoryFilter,
  })

  // Unseen already exhausted — ship the seen pool's first page so the
  // caught-up section paints without a client round-trip.
  let initialSeenPosts: PostCardData[] | undefined
  let initialSeenHasMore = false
  if (!unseen.hasMore && seenIds.length > 0) {
    const seen = await payload.find({
      collection: 'posts',
      where: {
        and: [
          { author: { in: authorIds } },
          { id: { in: seenIds } },
          ...mediaFilterClauses(mediaFilter),
          ...categoryFilterClauses(categoryFilter),
        ],
      },
      sort: '-createdAt',
      limit: FEED_PAGE_SIZE + 1,
      depth: 2,
      pagination: false,
      user,
      overrideAccess: false,
    })
    initialSeenPosts = await hydratePosts(seen.docs.slice(0, FEED_PAGE_SIZE), user)
    initialSeenHasMore = seen.docs.length > FEED_PAGE_SIZE
  }

  return (
    <Feed
      initialPosts={unseen.posts}
      initialHasMore={unseen.hasMore}
      feed="following"
      live
      filterable
      seenBefore={seenBefore}
      hasSeenPool={seenIds.length > 0}
      initialSeenPosts={initialSeenPosts}
      initialSeenHasMore={initialSeenHasMore}
      initialMediaFilter={mediaFilter}
      initialCategory={categoryFilter}
      emptyIcon={<UsersIcon />}
      emptyTitle="Your feed is empty"
      emptyMessage="Follow people on the Explore page to see their posts."
      emptyAction={
        <Link href="/explore" className="btn-primary mt-1 rounded-full px-5 py-2 text-sm">
          Explore people
        </Link>
      }
    />
  )
}

async function SavedPanel() {
  const user = await getCurrentUser()
  if (!user) return null
  const saved = await getSavedPosts(user, 1)
  return (
    <Feed
      initialPosts={saved.posts}
      initialHasMore={saved.hasMore}
      feed="saved"
      emptyIcon={<BookmarkIcon />}
      emptyTitle="No saved posts yet"
      emptyMessage="Tap the bookmark on a post to save it here."
    />
  )
}
