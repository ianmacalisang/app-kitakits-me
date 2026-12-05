'use client'

import { memo, useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'

import { getPost, getUserMedia, type MediaItem, type MediaType } from '@/actions/posts'
import { toCdnUrl } from '@/lib/cdn'
import {
  LIVE_EVENT,
  POST_DELETED,
  POST_UPDATED,
  type LiveEventDetail,
  type PostDeletedDetail,
  type PostUpdatedDetail,
} from '@/lib/events'
import type { PostCardData } from '@/lib/serialize'
import { MEDIA_GRID_TABS } from '@/lib/tabs'

import { BlurImage } from './BlurImage'
import { EmptyState } from './EmptyState'
import { EyeOffIcon, ImageIcon, PlayIcon, VideoIcon } from './icons'
import { ImageLightbox } from './ImageLightbox'
import { LoadSentinel } from './LoadSentinel'
import { PostSheet } from './PostSheet'
import { Spinner } from './Spinner'
import { useUrlTab } from './useUrlTab'

const MEDIA_TABS: { value: MediaType; label: string; icon: typeof ImageIcon }[] = [
  { value: 'images', label: 'Photos', icon: ImageIcon },
  { value: 'videos', label: 'Videos', icon: VideoIcon },
]

// Media wall for the profile — Photos / Videos sub-tabs. Each wall
// lazy-loads on first visit, then stays mounted so switching back keeps
// pagination (same pattern as the profile tab panels).
export function MediaGrid({
  authorId,
  publicOnly = false,
  isSelf = false,
  username,
  initialType,
}: {
  authorId: number
  publicOnly?: boolean
  isSelf?: boolean
  username: string
  initialType?: MediaType
}) {
  // ?media= persists Photos / Videos across refreshes (nested under ?tab=media).
  const [type, select] = useUrlTab<MediaType>(MEDIA_GRID_TABS, 'images', initialType, 'media')
  const [visited, setVisited] = useState<ReadonlySet<MediaType>>(() => new Set([type]))
  const [prevType, setPrevType] = useState(type)
  if (type !== prevType) {
    setPrevType(type)
    if (!visited.has(type)) setVisited((prev) => new Set(prev).add(type))
  }

  return (
    <div>
      <div className="mb-3 flex gap-1.5">
        {MEDIA_TABS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            onClick={() => select(value)}
            aria-pressed={type === value}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors ${
              type === value
                ? 'bg-accent-600 text-white shadow-md shadow-accent-600/30'
                : 'bg-black/5 text-neutral-600 hover:bg-accent-500/15 hover:text-accent-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {MEDIA_TABS.map(({ value, label }) =>
        visited.has(value) ? (
          <div key={value} hidden={type !== value}>
            <MediaWall
              authorId={authorId}
              publicOnly={publicOnly}
              mediaType={value}
              username={username}
              isSelf={isSelf}
              emptyMessage={
                isSelf
                  ? `${label} you post will show up here.`
                  : `@${username} hasn't shared ${label.toLowerCase()} yet.`
              }
            />
          </div>
        ) : null,
      )}
    </div>
  )
}

// One wall of tiles — image tiles open the lightbox, video tiles open the
// post sheet so the video is playable.
function MediaWall({
  authorId,
  publicOnly,
  mediaType,
  username,
  isSelf = false,
  emptyMessage,
}: {
  authorId: number
  publicOnly: boolean
  mediaType: MediaType
  username: string
  isSelf?: boolean
  emptyMessage: string
}) {
  const [items, setItems] = useState<MediaItem[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [page, setPage] = useState(1)
  const [pending, startTransition] = useTransition()
  const [openIdx, setOpenIdx] = useState<number | null>(null)
  const [openPostId, setOpenPostId] = useState<number | null>(null)
  const itemsRef = useRef(items)

  useEffect(() => {
    itemsRef.current = items
  }, [items])

  useEffect(() => {
    let cancelled = false
    void getUserMedia(authorId, 1, publicOnly, mediaType).then((result) => {
      if (cancelled) return
      setItems(result.items)
      setHasMore(result.hasMore)
    })
    return () => {
      cancelled = true
    }
  }, [authorId, publicOnly, mediaType])

  // Head reconcile — refetches page 1 and merges by position (tiles are
  // post-ordered -createdAt but MediaItem carries no timestamp): tiles up to
  // the deepest post still present in the fresh page are window-covered and
  // drop when absent; deeper loaded tiles are kept. Covers media swaps/adds
  // from edits and router-cache staleness on back-navigation remounts.
  const reconcile = useCallback(async () => {
    const result = await getUserMedia(authorId, 1, publicOnly, mediaType)
    const freshPostIds = new Set(result.items.map((i) => i.postId))
    const lastFreshIdx = (itemsRef.current ?? []).reduce(
      (acc, i, idx) => (freshPostIds.has(i.postId) ? idx : acc),
      -1,
    )
    const kept =
      result.items.length === 0
        ? []
        : (itemsRef.current ?? [])
            .slice(lastFreshIdx + 1)
            .filter((i) => !freshPostIds.has(i.postId))
    setItems([...result.items, ...kept])
    if (kept.length === 0) {
      setPage(1)
      setHasMore(result.hasMore)
    }
  }, [authorId, publicOnly, mediaType])

  // A router-cache remount can resurrect stale tiles — refresh the head
  // once the initial load has items to merge with.
  useEffect(() => {
    if (itemsRef.current === null || document.hidden) return
    void reconcile()
  }, [reconcile])

  // Deletes drop the tiles; an edit that strips the post's media takes its
  // tile with it. A removed post also closes an open lightbox/sheet on it.
  useEffect(() => {
    const hasMedia = (post: PostCardData) =>
      mediaType === 'videos' ? Boolean(post.video) : post.images.length > 0
    const removePost = (postId: number) => {
      setItems((prev) => prev?.filter((i) => i.postId !== postId) ?? prev)
      setOpenPostId((cur) => (cur === postId ? null : cur))
    }
    const applyUpdated = (updated: PostCardData) => {
      if (itemsRef.current?.some((i) => i.postId === updated.id) && !hasMedia(updated)) {
        removePost(updated.id)
        return
      }
      // Any other edit by this author can change media contents — a media
      // swap, an image added to a text post, a video removed.
      if (updated.authorUsername === username) void reconcile()
    }
    const onDeleted = (e: Event) => removePost((e as CustomEvent<PostDeletedDetail>).detail.postId)
    const onUpdated = (e: Event) => applyUpdated((e as CustomEvent<PostUpdatedDetail>).detail.post)
    const onLive = (e: Event) => {
      const detail = (e as CustomEvent<LiveEventDetail>).detail
      if (detail?.type === 'feed:delete') removePost(detail.postId)
      else if (detail?.type === 'feed:update') {
        void getPost(detail.postId).then((post) => {
          if (post) applyUpdated(post)
          else if (itemsRef.current?.some((i) => i.postId === detail.postId)) void reconcile()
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
  }, [authorId, mediaType, username, reconcile])

  const loadMore = useCallback(() => {
    if (pending) return
    startTransition(async () => {
      const next = page + 1
      const result = await getUserMedia(authorId, next, publicOnly, mediaType)
      setItems((prev) => {
        const seen = new Set((prev ?? []).map((i) => i.id))
        return [...(prev ?? []), ...result.items.filter((i) => !seen.has(i.id))]
      })
      setHasMore(result.hasMore)
      setPage(next)
    })
  }, [pending, page, authorId, publicOnly, mediaType])

  const urls = useMemo(() => (items ?? []).map((i) => i.url), [items])
  const closeLightbox = useCallback(() => setOpenIdx(null), [])
  const closePost = useCallback(() => setOpenPostId(null), [])

  if (items === null) {
    return (
      <div className="flex min-h-40 items-center justify-center">
        <Spinner className="h-5 w-5" />
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={mediaType === 'videos' ? <VideoIcon /> : <ImageIcon />}
        title={mediaType === 'videos' ? 'No videos yet' : 'No photos yet'}
        message={emptyMessage}
      />
    )
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-2xl">
        {items.map((item, i) =>
          mediaType === 'videos' ? (
            <VideoTile
              key={item.id}
              url={item.url}
              nsfw={Boolean(item.nsfw) && !isSelf}
              onSelectAction={() => setOpenPostId(item.postId)}
            />
          ) : (
            <MediaTile
              key={item.id}
              url={item.url}
              index={i}
              nsfw={Boolean(item.nsfw) && !isSelf}
              onSelectAction={(index) =>
                // NSFW media goes through the age-gated PostSheet rather than
                // the raw lightbox.
                item.nsfw && !isSelf ? setOpenPostId(item.postId) : setOpenIdx(index)
              }
            />
          ),
        )}
      </div>
      <PostSheet postId={openPostId ?? 0} open={openPostId !== null} onCloseAction={closePost} />
      {mediaType === 'images' && (
        <ImageLightbox
          urls={urls}
          index={openIdx}
          onNavigateAction={setOpenIdx}
          onCloseAction={closeLightbox}
        />
      )}
      <LoadSentinel hasMore={hasMore} pending={pending} onLoadAction={loadMore} />
    </>
  )
}

const MediaTile = memo(function MediaTile({
  url,
  index,
  nsfw = false,
  onSelectAction,
}: {
  url: string
  index: number
  nsfw?: boolean
  onSelectAction: (index: number) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onSelectAction(index)}
      className="relative aspect-square cursor-zoom-in overflow-hidden bg-white/40"
    >
      <BlurImage
        src={toCdnUrl(url)}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
      />
      {nsfw && <NsfwThumbCover />}
    </button>
  )
})

// Video thumbnail + play affordance — the stream thumbnail is already a
// full URL (not a CDN path), so no toCdnUrl here.
const VideoTile = memo(function VideoTile({
  url,
  nsfw = false,
  onSelectAction,
}: {
  url: string
  nsfw?: boolean
  onSelectAction: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelectAction}
      className="relative aspect-square overflow-hidden bg-neutral-900"
    >
      {url ? (
        <BlurImage
          src={url}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center bg-accent-100/70">
          <VideoIcon className="h-8 w-8 text-accent-400" />
        </span>
      )}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md">
          <PlayIcon className="ml-0.5 h-4 w-4" fill="currentColor" stroke="none" />
        </span>
      </span>
      {nsfw && <NsfwThumbCover />}
    </button>
  )
})

// Frosted cover over an NSFW media tile — the thumb hints at the shape but
// the contents stay unreadable until the PostSheet's age gate clears.
function NsfwThumbCover() {
  return (
    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-neutral-950/85 backdrop-blur-[80px] backdrop-brightness-75 backdrop-saturate-150">
      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 backdrop-blur-md">
        <EyeOffIcon className="h-4 w-4 text-white/85" />
      </span>
      <span className="rounded border border-fuchsia-400/70 px-1 text-[9px] font-extrabold tracking-widest text-fuchsia-300">
        18+
      </span>
    </span>
  )
}
