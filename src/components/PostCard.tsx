'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react'
import { createPortal } from 'react-dom'

import { trackPreviewUrl } from '@/actions/music'
import { deletePost, togglePin } from '@/actions/posts'
import {
  CATEGORY_TINTS,
  type CategoryTint,
  postCategory,
  postMoodIcon,
  postMoodLabel,
} from '@/lib/categories'
import { toCdnUrl } from '@/lib/cdn'
import {
  POST_SAVE_TOGGLED,
  emitPostDeleted,
  emitPostLikeRequested,
  emitPostSaveRequested,
  type PostSaveToggledDetail,
} from '@/lib/events'
import { impactTick } from '@/lib/haptics'
import type { MemeData, PlaceData, PostCardData, TrackData } from '@/lib/serialize'

import { ActionSheet, type ActionSheetItem } from './ActionSheet'
import { BlurImage } from './BlurImage'
import { AuthPrompt } from './AuthPrompt'
import { Avatar } from './Avatar'
import { CreatorMark } from './CreatorMark'
import { CategoryChip, MOOD_ICONS, RepostBadge } from './CategoryChip'
import { CommentsSheet } from './CommentsSheet'
import {
  BookmarkIcon,
  CommentIcon,
  ComposeIcon,
  FlagIcon,
  HeartIcon,
  LockIcon,
  MapPinIcon,
  PauseIcon,
  PinIcon,
  PlayIcon,
  StarIcon,
  TagIcon,
  TrashIcon,
  UsersIcon,
  UtensilsIcon,
} from './icons'
import { ExpandableText } from './ExpandableText'
import { EqBars } from './videoke/EqBars'
import { LikeButton } from './LikeButton'
import { LinkPreviewCard } from './LinkPreviewCard'
import { NsfwGate } from './NsfwGate'
import { PollBlock } from './PollBlock'
import { PostPlaceMap } from './PostPlaceMap'
import { RelativeTime } from './RelativeTime'
import { SaveButton } from './SaveButton'
import { ShareButton } from './ShareButton'
import { TagText } from './TagText'
import { PostEditForm } from './PostEditForm'
import { PostImages } from './PostImages'
import { Spinner } from './Spinner'
import { ReportPostSheet } from './ReportPostSheet'
import { PostVideo } from './PostVideo'
import { ReportPostButton } from './ReportPostButton'
import { useSheetDragClose } from './useSheetDrag'
import { useVisualViewportSheet } from './useVisualViewportSheet'

const CLOSE_MS = 300

// Per-mood glyph on the "feeling…" line — falls back to the heart if the
// stored mood predates a list change.
export function MoodGlyph({ mood, className }: { mood: string; className?: string }) {
  const Icon = MOOD_ICONS[postMoodIcon(mood) ?? 'heart']
  return <Icon className={className} />
}

// A 9GAG pick — animated memes play inline as a muted looping mp4 (GIF-style);
// still memes render the image. Embedded, not linked out.
export function MemeEmbed({ meme, compact = false }: { meme: MemeData; compact?: boolean }) {
  const imageSrc = toCdnUrl(meme.imageUrl) ?? meme.imageUrl
  const videoSrc = meme.videoUrl ? (toCdnUrl(meme.videoUrl) ?? meme.videoUrl) : undefined
  const mediaClass = compact ? 'max-h-36 w-full object-contain' : 'max-h-96 w-full object-contain'
  return (
    <div className="mt-2 overflow-hidden rounded-2xl border border-black/10 bg-neutral-950">
      {videoSrc ? (
        <video
          src={videoSrc}
          poster={imageSrc}
          autoPlay
          muted
          loop
          playsInline
          className={mediaClass}
        />
      ) : (
        <BlurImage
          src={imageSrc}
          alt={meme.title || 'Meme'}
          referrerPolicy="no-referrer"
          className={mediaClass}
        />
      )}
    </div>
  )
}

// OSM venue tag → display chip ('fast_food' → 'Fast food').
const placeTypeLabel = (type: string) =>
  type.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())

// Food trip/Gala place cards — a tinted surface with a category icon badge
// (utensils for Food trip, pin for Gala), an eyebrow label, the venue name,
// and the venue-type chip. Text-only places show the address here; pinned
// places get the directions map below, which carries the address in its
// footer then.
export function PlaceEmbed({
  place,
  tint,
  category,
}: {
  place: PlaceData
  tint: CategoryTint
  category: string | null | undefined
}) {
  const tints = CATEGORY_TINTS[tint]
  const hasMap = place.lat != null && place.lon != null
  const typeChip = place.type && (
    <span
      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${tints.chip}`}
    >
      {placeTypeLabel(place.type)}
    </span>
  )

  const Icon = category === 'food' ? UtensilsIcon : MapPinIcon
  const eyebrow = category === 'food' ? 'Kain tayo sa' : category === 'gala' ? 'Gala sa' : null
  const card = (
    <div className={`rounded-2xl px-3 py-2.5 ${hasMap ? 'glass' : `border ${tints.card}`}`}>
      <div className="flex items-center gap-2.5">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${tints.chip}`}
        >
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          {eyebrow && (
            <p className="text-[10px] font-medium uppercase tracking-wide text-neutral-400">
              {eyebrow}
            </p>
          )}
          <p className="truncate text-sm font-semibold leading-tight">{place.name}</p>
        </div>
        {typeChip}
      </div>
      {!hasMap && place.label && (
        <p className="mt-1.5 flex items-center gap-1 truncate pl-[46px] text-xs text-neutral-500">
          <MapPinIcon className="h-3 w-3 shrink-0 text-neutral-400" />
          {place.label}
        </p>
      )}
    </div>
  )
  // With coordinates the card floats over the map's bottom edge on glass;
  // without a map it's the whole embed.
  return hasMap ? <PostPlaceMap place={place} overlay={card} /> : <div className="mt-2">{card}</div>
}

// A mood pick — the Feels specialty: a quiet neutral strip, beating emoji
// next to the mood label.
export function MoodEmbed({ mood, content }: { mood: string; content?: string | null }) {
  return (
    <div className="mt-2 rounded-xl bg-black/[0.04] px-3 py-2.5 dark:bg-white/[0.06]">
      <div className="flex items-center gap-2.5">
        <MoodGlyph mood={mood} className="h-8 w-8 shrink-0 motion-safe:animate-heart-pop text-neutral-400" />
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-widest text-neutral-400">
            Feeling
          </p>
          <p className="truncate text-base font-bold leading-tight text-neutral-800 dark:text-neutral-100">
            {postMoodLabel(mood) ?? mood}
          </p>
        </div>
      </div>
      {content && <ExpandableText content={content} className="mt-2 text-sm" />}
    </div>
  )
}

// A song pick — plays the 30s preview inline. The mp3 URL is signed with a
// short expiry, so it's fetched lazily on first play instead of being stored.
export function TrackEmbed({ track }: { track: TrackData }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [loading, setLoading] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)

  const toggle = async () => {
    const audio = audioRef.current
    if (!audio) return
    if (playing) {
      audio.pause()
      return
    }
    if (!audio.src) {
      setLoading(true)
      try {
        const url = await trackPreviewUrl(track.trackId)
        if (!url) return
        audio.src = url
      } catch {
        return
      } finally {
        setLoading(false)
      }
    }
    void audio.play().catch(() => setPlaying(false))
  }

  const coverSrc = toCdnUrl(track.coverUrl) ?? track.coverUrl

  return (
    <div
      className={`mt-2 overflow-hidden rounded-2xl border bg-white/80 ${CATEGORY_TINTS.violet.card}`}
    >
      <audio
        ref={audioRef}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setProgress(0)}
        onError={() => {
          setPlaying(false)
          setLoading(false)
        }}
        onTimeUpdate={(e) => {
          const a = e.currentTarget
          if (a.duration) setProgress(a.currentTime / a.duration)
        }}
      />
      <div className="flex items-center gap-3 p-2.5">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? 'Pause preview' : 'Play preview'}
          className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-xl shadow-md shadow-violet-900/15 transition-transform active:scale-95"
        >
          <BlurImage
            src={coverSrc}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/35">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white shadow-lg ring-1 ring-white/50 backdrop-blur-sm transition-transform group-hover:scale-105">
              {loading ? (
                <Spinner className="h-4 w-4" />
              ) : playing ? (
                <PauseIcon className="h-4 w-4" />
              ) : (
                <PlayIcon className="h-4 w-4 translate-x-px" />
              )}
            </span>
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{track.title}</p>
          <p className="truncate text-xs text-neutral-500">
            {track.artist}
            {' · '}30s preview
          </p>
        </div>
        <EqBars playing={playing} className="h-4 shrink-0 text-violet-500" />
      </div>
      {(playing || progress > 0) && (
        <div className="h-1 bg-violet-500/15">
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-400 transition-[width] duration-200"
            style={{ width: `${Math.min(100, progress * 100)}%` }}
          />
        </div>
      )}
    </div>
  )
}

export const PostCard = memo(function PostCard({
  post,
  isPublicPage = false,
  bleed = true,
}: {
  post: PostCardData
  // Links go to the public @handle pages instead of the in-app profiles.
  isPublicPage?: boolean
  // Edge-to-edge on mobile — off where the card sits inside an inset layout
  // (timelines, rails, carousels) rather than the page column.
  bleed?: boolean
}) {
  const router = useRouter()
  const [deleting, startDelete] = useTransition()
  const [pinning, startPin] = useTransition()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteClosing, setDeleteClosing] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editClosing, setEditClosing] = useState(false)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [authPromptOpen, setAuthPromptOpen] = useState(false)
  // Mirrors the SaveButton's state so the long-press menu's label stays
  // right after toggles — the button broadcasts POST_SAVE_TOGGLED.
  const [savedByMe, setSavedByMe] = useState(post.savedByMe)
  const [likeBurst, setLikeBurst] = useState<{ x: number; y: number; id: number } | null>(null)
  const lastTapRef = useRef(0)
  const longPressRef = useRef<{
    timer: ReturnType<typeof setTimeout> | null
    sx: number
    sy: number
  }>({ timer: null, sx: 0, sy: 0 })

  const imageUrls = useMemo(() => post.images.map((i) => i.url), [post.images])
  // Stale router-cache payloads can predate the field — default to untagged.
  const tagged = post.taggedUsers ?? []
  const closeComments = useCallback(() => setCommentsOpen(false), [])
  const openComments = useCallback(() => setCommentsOpen(true), [])

  const closeEdit = useCallback(() => {
    if (editClosing) return
    setEditClosing(true)
    setTimeout(() => {
      setEditOpen(false)
      setEditClosing(false)
    }, CLOSE_MS)
  }, [editClosing])

  const sheetDrag = useSheetDragClose(closeEdit)

  // Track the visual viewport so the edit form's bottom controls stay above
  // the software keyboard (same pattern as CreatePost/ChatMenu).
  const editOverlayRef = useRef<HTMLDivElement>(null)
  useVisualViewportSheet(editOverlayRef, editOpen)

  const closeDelete = useCallback(() => {
    if (deleteClosing || deleting) return
    setDeleteClosing(true)
    setTimeout(() => {
      setDeleteOpen(false)
      setDeleteClosing(false)
      setDeleteError(null)
    }, CLOSE_MS)
  }, [deleteClosing, deleting])

  // Lock scroll and support Escape while a sheet is open.
  useEffect(() => {
    if (!editOpen && !deleteOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (deleteOpen) closeDelete()
      else closeEdit()
    }
    document.addEventListener('keydown', onKey)
    // overflow:hidden on <body> resets the page's scroll offset on some
    // mobile browsers — pin it back while locked so the page can't jump to
    // the top, and restore on unlock for browsers that reset on removal.
    const scrollY = window.scrollY
    document.body.style.overflow = 'hidden'
    if (window.scrollY !== scrollY) window.scrollTo(0, scrollY)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      if (window.scrollY !== scrollY) window.scrollTo(0, scrollY)
    }
  }, [editOpen, deleteOpen, closeEdit, closeDelete])

  const handlePin = () => {
    startPin(async () => {
      const result = await togglePin(post.id)
      if (!result.error) router.refresh()
    })
  }

  const handleDelete = () => {
    setDeleteError(null)
    startDelete(async () => {
      const result = await deletePost(post.id)
      if (result.error) {
        setDeleteError(result.error)
      } else {
        setDeleteOpen(false)
        // Every mounted list drops the card instantly — router.refresh only
        // reaches the server-rendered first page.
        emitPostDeleted(post.id)
        router.refresh()
      }
    })
  }

  // Keep the long-press menu's save label in sync with SaveButton toggles.
  useEffect(() => {
    const onToggled = (e: Event) => {
      const detail = (e as CustomEvent<PostSaveToggledDetail>).detail
      if (detail?.postId === post.id) setSavedByMe(detail.saved)
    }
    window.addEventListener(POST_SAVE_TOGGLED, onToggled)
    return () => window.removeEventListener(POST_SAVE_TOGGLED, onToggled)
  }, [post.id])

  // Card-level gestures: long-press / right-click → action sheet, touch
  // double-tap → like (via the LikeButton's request event). Interactive
  // elements are excluded so links, media controls, and the lightbox behave
  // normally; mice are excluded from double-tap because double-click is a
  // text-selection gesture on desktop.
  const isInteractiveTarget = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    !!target.closest(
      'a,button,input,textarea,select,video,[role="slider"],[contenteditable="true"],[data-nsfw-gate]',
    )

  const openActions = useCallback(() => {
    impactTick()
    setActionsOpen(true)
  }, [])

  const onGestureTouchStart = (e: React.TouchEvent) => {
    if (isInteractiveTarget(e.target)) return
    const t = e.touches[0]
    const lp = longPressRef.current
    lp.sx = t.clientX
    lp.sy = t.clientY
    lp.timer = setTimeout(openActions, 500)
  }

  const onGestureTouchMove = (e: React.TouchEvent) => {
    const lp = longPressRef.current
    if (!lp.timer) return
    const t = e.touches[0]
    if (Math.hypot(t.clientX - lp.sx, t.clientY - lp.sy) > 12) {
      clearTimeout(lp.timer)
      lp.timer = null
    }
  }

  const onGestureTouchEnd = () => {
    const lp = longPressRef.current
    if (lp.timer) {
      clearTimeout(lp.timer)
      lp.timer = null
    }
  }

  const onContextMenu = (e: React.MouseEvent) => {
    if (isInteractiveTarget(e.target)) return
    e.preventDefault()
    openActions()
  }

  const onArticlePointerUp = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' || isInteractiveTarget(e.target)) return
    const now = Date.now()
    if (now - lastTapRef.current < 320) {
      lastTapRef.current = 0
      const rect = e.currentTarget.getBoundingClientRect()
      const id = now
      setLikeBurst({ x: e.clientX - rect.left, y: e.clientY - rect.top, id })
      window.setTimeout(() => setLikeBurst((b) => (b?.id === id ? null : b)), 750)
      emitPostLikeRequested(post.id)
    } else {
      lastTapRef.current = now
    }
  }

  const actionItems: ActionSheetItem[] = [
    {
      key: 'comments',
      label: post.commentCount > 0 ? `Comments (${post.commentCount})` : 'Comments',
      icon: <CommentIcon className="h-5 w-5" />,
      onSelect: openComments,
    },
  ]
  if (post.canEdit) {
    if (!post.sharedPost) {
      actionItems.push({
        key: 'edit',
        label: 'Edit post',
        icon: <ComposeIcon className="h-5 w-5" />,
        onSelect: () => setEditOpen(true),
      })
      // Pin is public-only, but stays available on a pinned post so it can
      // still be unpinned after a visibility change (same rule as the header).
      if (post.visibility === 'public' || post.pinned) {
        actionItems.push({
          key: 'pin',
          label: post.pinned ? 'Unpin post' : 'Pin post',
          icon: <PinIcon className="h-5 w-5" filled={post.pinned} />,
          onSelect: handlePin,
        })
      }
    }
  } else {
    actionItems.push({
      key: 'save',
      label: savedByMe ? 'Remove from saved' : 'Save post',
      icon: <BookmarkIcon className="h-5 w-5" filled={savedByMe} />,
      onSelect: () => emitPostSaveRequested(post.id),
    })
    actionItems.push({
      key: 'report',
      label: 'Report post',
      icon: <FlagIcon className="h-5 w-5" />,
      danger: true,
      onSelect: () =>
        post.viewerAuthenticated ? setReportOpen(true) : setAuthPromptOpen(true),
    })
  }
  if (post.canEdit) {
    actionItems.push({
      key: 'delete',
      label: 'Delete post',
      icon: <TrashIcon className="h-5 w-5" />,
      danger: true,
      onSelect: () => setDeleteOpen(true),
    })
  }

  // Share cards stay untinted — the embedded original carries the category.
  const categoryEntry = post.sharedPost ? undefined : postCategory(post.category)
  const sharedEntry = postCategory(post.sharedPost?.category)
  const profileHref = (username: string) =>
    isPublicPage ? `/@${username}` : `/profile/${username}`

  return (
    <article
      onTouchStart={onGestureTouchStart}
      onTouchMove={onGestureTouchMove}
      onTouchEnd={onGestureTouchEnd}
      onTouchCancel={onGestureTouchEnd}
      onContextMenu={onContextMenu}
      onPointerUp={onArticlePointerUp}
      className={`post-card-cv glass relative overflow-hidden rounded-3xl p-4 transition-transform duration-300 hover:-translate-y-0.5 ${
        bleed ? 'bleed-x ' : ''
      }${categoryEntry ? CATEGORY_TINTS[categoryEntry.tint].card : ''}`}
    >
      {/* Double-tap like burst — a heart flashes at the tap point. */}
      {likeBurst && (
        <span
          aria-hidden
          className="pointer-events-none absolute z-20 text-rose-500"
          style={{ left: likeBurst.x, top: likeBurst.y }}
        >
          <HeartIcon
            filled
            className="motion-safe:animate-heart-burst h-16 w-16 drop-shadow-lg"
          />
        </span>
      )}
      <div className="flex items-start justify-between gap-2">
        <Link href={profileHref(post.authorUsername)} className="flex min-w-0 items-center gap-3">
          <Avatar src={post.authorAvatarUrl} name={post.authorName} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {post.authorName} {post.authorIsCreator && <CreatorMark />}
            </p>
            <p className="truncate text-xs text-neutral-500">
              @{post.authorUsername} · <RelativeTime iso={post.createdAt} />
              {post.visibility === 'followers' && (
                <LockIcon className="ml-1 inline h-3 w-3 align-[-0.125em]" />
              )}
              {post.visibility === 'mutuals' && (
                <UsersIcon className="ml-1 inline h-3 w-3 align-[-0.125em]" />
              )}
              {post.visibility === 'subscribers' && (
                <StarIcon className="ml-1 inline h-3 w-3 align-[-0.125em] text-accent-500" />
              )}
            </p>
          </div>
        </Link>
        <div className="flex shrink-0 items-center gap-3">
          {post.sharedPost ? (
            <RepostBadge />
          ) : (
            post.category && <CategoryChip category={post.category} />
          )}
          {post.canEdit ? (
            <div className="flex items-center gap-2 text-xs">
              {!post.sharedPost && (
                <button
                  onClick={() => setEditOpen(true)}
                  className="-m-1 p-1 text-neutral-500 transition-colors hover:text-neutral-900"
                >
                  Edit
                </button>
              )}
              <button
                onClick={() => setDeleteOpen(true)}
                className="-m-1 p-1 text-neutral-500 transition-colors hover:text-red-600"
              >
                Delete
              </button>
              {/* Pin is public-only, but stays visible on a pinned post so it
                  can still be unpinned after a visibility change. */}
              {!post.sharedPost && (post.visibility === 'public' || post.pinned) && (
                <button
                  type="button"
                  onClick={handlePin}
                  disabled={pinning}
                  aria-label={post.pinned ? 'Unpin post' : 'Pin post'}
                  aria-pressed={post.pinned}
                  title={post.pinned ? 'Unpin post' : 'Pin post'}
                  className={`flex items-center transition-colors disabled:opacity-50 ${
                    post.pinned ? 'text-accent-600' : 'text-neutral-500 hover:text-accent-600'
                  }`}
                >
                  <PinIcon className="h-4 w-4" filled={post.pinned} />
                </button>
              )}
            </div>
          ) : (
            <ReportPostButton
              postId={post.id}
              authenticated={post.viewerAuthenticated}
            />
          )}
        </div>
      </div>

      {/* Tagged mutuals — Facebook-style "with" line; share cards skip it
          since tags live on the original post. */}
      {tagged.length > 0 && !post.sharedPost && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
          <TagIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0">
            with{' '}
            {tagged.map((user, i) => (
              <span key={user.id}>
                {i > 0 && (i === tagged.length - 1 ? ' and ' : ', ')}
                <Link
                  href={profileHref(user.username)}
                  className="font-medium text-neutral-700 hover:underline"
                >
                  {user.name}
                </Link>
              </span>
            ))}
          </span>
        </p>
      )}

      {post.sharedPost ? (
        // Share card — the original post embedded read-only, tinted and
        // badged with the original's category.
        <div
          className={`mt-3 rounded-2xl border p-3 ${
            sharedEntry
              ? CATEGORY_TINTS[sharedEntry.tint].card
              : 'border-accent-900/10 bg-accent-50/50'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={profileHref(post.sharedPost.authorUsername)}
              className="flex min-w-0 flex-1 items-center gap-2"
            >
              <Avatar
                src={post.sharedPost.authorAvatarUrl}
                name={post.sharedPost.authorName}
                size="xs"
              />
              <p className="truncate text-xs text-neutral-500">
                <span className="text-sm font-semibold text-neutral-900">
                  {post.sharedPost.authorName}
                </span>{' '}
                {post.sharedPost.authorIsCreator && <CreatorMark />} @{post.sharedPost.authorUsername}{' '}
                · <RelativeTime iso={post.sharedPost.createdAt} />
              </p>
            </Link>
            <CategoryChip category={post.sharedPost.category} className="shrink-0" />
          </div>
          {post.sharedPost.content && !post.sharedPost.mood && (
            <ExpandableText content={post.sharedPost.content} className="mt-2 text-sm" />
          )}
          {post.sharedPost.imageUrls.length > 0 && <PostImages urls={post.sharedPost.imageUrls} />}
          {post.sharedPost.video && <PostVideo video={post.sharedPost.video} />}
          {post.sharedPost.linkPreview && (
            <LinkPreviewCard link={post.sharedPost.linkPreview} className="mt-2" />
          )}
          {/* The original's specialty data rides along on shares — votes land
              on the original post's id. */}
          {post.sharedPost.mood && (
            <MoodEmbed mood={post.sharedPost.mood} content={post.sharedPost.content} />
          )}
          {post.sharedPost.place && (
            <PlaceEmbed
              place={post.sharedPost.place}
              tint={sharedEntry?.tint ?? 'emerald'}
              category={post.sharedPost.category}
            />
          )}
          {post.sharedPost.meme && <MemeEmbed meme={post.sharedPost.meme} />}
          {post.sharedPost.track && <TrackEmbed track={post.sharedPost.track} />}
          {post.sharedPost.poll && (
            <PollBlock
              postId={post.sharedPost.id}
              poll={post.sharedPost.poll}
              authenticated={post.viewerAuthenticated}
              tint={sharedEntry?.tint ?? 'sky'}
            />
          )}
        </div>
      ) : (
        <>
          {post.content && !post.mood && (
            <ExpandableText content={post.content} className="mt-3 text-sm" />
          )}

          {post.linkPreview && <LinkPreviewCard link={post.linkPreview} className="mt-3" />}
          {imageUrls.length > 0 && <PostImages urls={imageUrls} />}
          {post.video && <PostVideo video={post.video} />}

          {/* Category specialties — mood badge, place + directions map, votable poll. */}
          {post.mood && <MoodEmbed mood={post.mood} content={post.content} />}
          {post.place && (
            <PlaceEmbed
              place={post.place}
              tint={categoryEntry?.tint ?? 'orange'}
              category={post.category}
            />
          )}
          {post.meme && <MemeEmbed meme={post.meme} />}
          {post.track && <TrackEmbed track={post.track} />}
          {post.poll && (
            <PollBlock
              postId={post.id}
              poll={post.poll}
              authenticated={post.viewerAuthenticated}
              tint={categoryEntry?.tint ?? 'sky'}
            />
          )}
        </>
      )}

      <div className="mt-3 flex items-center gap-4 border-t border-black/5 pt-3">
        <LikeButton
          postId={post.id}
          initialLiked={post.likedByMe}
          initialCount={post.likeCount}
          authenticated={post.viewerAuthenticated}
        />
        <button
          type="button"
          onClick={openComments}
          aria-label="View comments"
          className="-m-2 flex items-center gap-1.5 p-2 text-sm text-neutral-500 transition-colors hover:text-neutral-900"
        >
          <CommentIcon className="h-5 w-5" />
          <span>{post.commentCount}</span>
        </button>
        {post.canShare || !post.viewerAuthenticated ? (
          <ShareButton
            postId={post.sharedPost?.id ?? post.id}
            initialShared={post.sharedByMe}
            initialCount={post.shareCount}
            authenticated={post.viewerAuthenticated}
          />
        ) : (
          post.visibility === 'public' &&
          !(post.sharedPost && post.canEdit) && (
            <span className="text-sm text-neutral-500">
              {post.shareCount} {post.shareCount === 1 ? 'Share' : 'Shares'}
            </span>
          )
        )}
        {!post.canEdit && (
          <SaveButton
            postId={post.id}
            initialSaved={post.savedByMe}
            initialCount={post.saveCount}
            authenticated={post.viewerAuthenticated}
          />
        )}
        {/* Your own posts have no save button — show the count in the stats
            row instead. */}
        {post.canEdit && post.saveCount > 0 && (
          <span className="text-sm text-neutral-500">
            {post.saveCount} {post.saveCount === 1 ? 'Save' : 'Saves'}
          </span>
        )}

        {/* Overlapping avatars of recent likers */}
        {post.likers.length > 0 && (
          <span
            className="ml-auto flex items-center -space-x-2"
            title={`Liked by ${post.likers.map((liker) => liker.name).join(', ')}`}
          >
            {post.likers.map((liker) => (
              <Link
                key={liker.username}
                href={profileHref(liker.username)}
                aria-label={liker.name}
                className="rounded-full ring-2 ring-white transition-transform hover:z-10 hover:scale-110"
              >
                <Avatar src={liker.avatarUrl} name={liker.name} size="xs" />
              </Link>
            ))}
          </span>
        )}
      </div>

      {/* Latest comments preview — tap to open the full thread */}
      {post.latestComments.length > 0 && (
        <div className="mt-2 flex flex-col gap-1.5">
          {post.latestComments.map((comment, i) => (
            // role=button div — a <button> can't hold the comment's hashtag
            // links; tag clicks stop propagation and navigate to Explore.
            <div
              key={i}
              role="button"
              tabIndex={0}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('a')) return
                openComments()
              }}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  openComments()
                }
              }}
              className="flex cursor-pointer items-center gap-2 text-left"
            >
              <Avatar src={comment.authorAvatarUrl} name={comment.authorName} size="xs" />
              <p className="min-w-0 flex-1 truncate text-sm">
                <span className="font-semibold">{comment.authorName}</span>{' '}
                {comment.authorIsCreator && <CreatorMark />}{' '}
                <span className="text-neutral-600">
                  <TagText content={comment.content} />
                </span>
              </p>
            </div>
          ))}
        </div>
      )}

      <CommentsSheet
        postId={post.id}
        open={commentsOpen}
        onCloseAction={closeComments}
        authenticated={post.viewerAuthenticated}
        commentsDisabled={post.commentsDisabled}
      />

      {/* Long-press / right-click action sheet */}
      {actionsOpen && (
        <ActionSheet items={actionItems} onCloseAction={() => setActionsOpen(false)} />
      )}

      {/* Report flow — reason picker, or the login gate when signed out */}
      {reportOpen && (
        <ReportPostSheet postId={post.id} onCloseAction={() => setReportOpen(false)} />
      )}
      <AuthPrompt open={authPromptOpen} onCloseAction={() => setAuthPromptOpen(false)} />

      {/* Edit sheet */}
      {editOpen &&
        createPortal(
          <div
            ref={editOverlayRef}
            className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-4"
          >
            <div
              className={`absolute inset-0 bg-accent-950/40 backdrop-blur-sm ${
                editClosing ? 'motion-safe:animate-fade-out' : 'motion-safe:animate-fade-in'
              }`}
              onClick={closeEdit}
            />
            <div
              {...sheetDrag}
              className={`glass relative flex h-full w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] sm:h-auto sm:max-h-[85vh] sm:rounded-[28px] ${
                editClosing
                  ? 'motion-safe:animate-sheet-down sm:motion-safe:animate-dialog-out'
                  : 'motion-safe:animate-sheet-up sm:motion-safe:animate-dialog-in'
              }`}
            >
              <div
                data-sheet-handle
                className="mx-auto mb-1 mt-2 h-1.5 w-10 shrink-0 rounded-full bg-neutral-300/80 sm:hidden"
              />

              <div
                data-sheet-handle
                className="flex shrink-0 items-center justify-between border-b border-black/5 px-5 pb-3 pt-1 sm:pt-3"
              >
                <button
                  type="button"
                  onClick={closeEdit}
                  className="w-14 text-left text-[15px] text-neutral-500 transition-colors hover:text-neutral-800"
                >
                  Cancel
                </button>
                <h2 className="text-[15px] font-semibold">Edit post</h2>
                <span className="w-14" />
              </div>

              {/* The form owns its scroll area + pinned footer so the media
                  toolbar and Save stay above the keyboard, like the composer. */}
              <PostEditForm
                postId={post.id}
                initialContent={post.content ?? ''}
                initialVisibility={post.visibility}
                initialCategory={post.category}
                initialTagged={post.taggedUsers ?? []}
                initialLink={post.linkPreview}
                initialMood={post.mood ?? null}
                initialPlace={post.place ?? null}
                initialMeme={post.meme ?? null}
                initialTrack={post.track ?? null}
                initialPoll={post.poll}
                images={post.images}
                video={post.video}
                onDoneAction={closeEdit}
              />
            </div>
          </div>,
          document.body,
        )}

      {/* Delete confirmation dialog */}
      {deleteOpen &&
        createPortal(
          <div className="fixed inset-0 z-40 flex items-end justify-center max-sm:pt-[env(safe-area-inset-top)] sm:items-center sm:p-4">
            <div
              className={`absolute inset-0 bg-accent-950/40 backdrop-blur-sm ${
                deleteClosing ? 'motion-safe:animate-fade-out' : 'motion-safe:animate-fade-in'
              }`}
              onClick={closeDelete}
            />
            <div
              role="alertdialog"
              aria-label="Delete post"
              className={`glass relative flex w-full max-w-sm flex-col rounded-t-[28px] p-6 max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-[28px] ${
                deleteClosing
                  ? 'motion-safe:animate-sheet-down sm:motion-safe:animate-dialog-out'
                  : 'motion-safe:animate-sheet-up sm:motion-safe:animate-dialog-in'
              }`}
            >
              <div className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-neutral-300/80 sm:hidden" />

              <div className="flex flex-col items-center gap-2 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-500">
                  <TrashIcon className="h-5 w-5" />
                </span>
                <h2 className="text-[15px] font-semibold">Delete this post?</h2>
                <p className="text-sm text-neutral-500">This can&apos;t be undone.</p>
              </div>

              {deleteError && (
                <p className="mt-3 text-center text-sm text-red-600">{deleteError}</p>
              )}

              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={closeDelete}
                  disabled={deleting}
                  className="flex-1 rounded-xl bg-black/5 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-black/10 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="flex-1 rounded-xl bg-red-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-red-500/30 transition-all hover:bg-red-600 active:scale-[0.98] disabled:opacity-50"
                >
                  {deleting ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      <NsfwGate post={post} />
    </article>
  )
})
