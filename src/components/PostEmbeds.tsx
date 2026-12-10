'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { trackArtistInfo, trackPreviewUrl, type ArtistInfo } from '@/actions/music'
import {
  CATEGORY_TINTS,
  type CategoryTint,
  type PostCategory,
  type PostHeat,
  type PostMood,
  postCategory,
  postHeatLabel,
  postHeatLevel,
  postMoodIcon,
  postMoodLabel,
} from '@/lib/categories'
import { toCdnUrl } from '@/lib/cdn'
import { formatCount } from '@/lib/format'
import type { MemeData, PlaceData, PollData, TrackData } from '@/lib/serialize'

import { Avatar } from './Avatar'
import { BlurImage } from './BlurImage'
import { MOOD_ICONS } from './CategoryChip'
import { ExpandableText } from './ExpandableText'
import { FlameIcon, MapPinIcon, PauseIcon, PlayIcon, UtensilsIcon } from './icons'
import { PollBlock } from './PollBlock'
import { PlaceMapThumb, PostPlaceMap } from './PostPlaceMap'
import { VerdictBlock } from './VerdictBlock'
import { Spinner } from './Spinner'
import { useSheetDragClose } from './useSheetDrag'
import { EqBars } from './videoke/EqBars'

const CLOSE_MS = 300

// Per-mood glyph on the "feeling…" line — falls back to the heart if the
// stored mood predates a list change.
export function MoodGlyph({ mood, className }: { mood: string; className?: string }) {
  const Icon = MOOD_ICONS[postMoodIcon(mood) ?? 'heart']
  return <Icon className={className} />
}

// A 9GAG pick — animated memes play inline as a muted looping mp4 (GIF-style);
// still memes render the image. Embedded, not linked out.
// `bleed` cancels the PostCard's p-4 so the meme runs edge-to-edge; embedded
// shared posts and composer previews keep the inset frame (default off).
export function MemeEmbed({
  meme,
  compact = false,
  bleed = false,
}: {
  meme: MemeData
  compact?: boolean
  bleed?: boolean
}) {
  const imageSrc = toCdnUrl(meme.imageUrl) ?? meme.imageUrl
  const videoSrc = meme.videoUrl ? (toCdnUrl(meme.videoUrl) ?? meme.videoUrl) : undefined
  const mediaClass = compact ? 'max-h-36 w-full object-contain' : 'max-h-96 w-full object-contain'
  return (
    <div
      className={`mt-2 overflow-hidden bg-neutral-950 ${
        bleed ? '-mx-4 w-[calc(100%+2rem)]' : 'rounded-2xl border border-black/10'
      }`}
    >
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
  bleed = false,
}: {
  place: PlaceData
  tint: CategoryTint
  category: string | null | undefined
  bleed?: boolean
}) {
  const tints = CATEGORY_TINTS[tint]
  const hasMap = place.lat != null && place.lon != null
  // On the map the chrome is neutral so it reads on the scrim instead of
  // competing with the tiles; off-map it keeps the category tint.
  const mapChip =
    'border-black/15 bg-black/5 text-neutral-800 dark:border-white/25 dark:bg-white/10 dark:text-white/90'
  const typeChip = place.type && (
    <span
      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
        hasMap ? mapChip : tints.chip
      }`}
    >
      {placeTypeLabel(place.type)}
    </span>
  )

  const Icon = category === 'food' ? UtensilsIcon : MapPinIcon
  const eyebrow = category === 'food' ? 'Kain tayo sa' : category === 'gala' ? 'Gala sa' : null
  const card = (
    <div
      className={
        hasMap
          ? ''
          : `py-2.5 ${
              bleed
                ? `-mx-4 w-[calc(100%+2rem)] border-y px-4 ${tints.card}`
                : `rounded-2xl border px-3 ${tints.card}`
            }`
      }
    >
      <div className="flex items-center gap-2.5">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
            hasMap ? mapChip : tints.chip
          }`}
        >
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          {eyebrow && (
            <p
              className={`text-[10px] font-medium uppercase tracking-wide ${
                hasMap ? 'text-neutral-600 dark:text-white/60' : 'text-neutral-400'
              }`}
            >
              {eyebrow}
            </p>
          )}
          <p
            className={`truncate text-sm font-semibold leading-tight ${
              hasMap ? 'text-neutral-900 dark:text-white' : ''
            }`}
          >
            {place.name}
          </p>
          {place.label && (
            <p
              className={`mt-0.5 truncate text-xs ${
                hasMap ? 'text-neutral-700 dark:text-white/75' : 'text-neutral-500'
              }`}
            >
              {place.label}
            </p>
          )}
        </div>
        {typeChip}
      </div>
    </div>
  )
  // With coordinates the info rides unframed over the map's bottom gradient;
  // without a map it's the whole embed on a tinted surface.
  return hasMap ? (
    <PostPlaceMap place={place} overlay={card} bleed={bleed} />
  ) : (
    <div className="mt-2">{card}</div>
  )
}

// The map's stand-in when a Food trip/Gala post carries media — a mini
// place card riding inside the image/video container instead of the
// directions map: a map thumbnail flush at the left edge, then the
// check-in eyebrow and venue name. Dark glass chrome like the video
// play-count chip so it reads on any image. Tapping it opens the full
// directions map in a sheet; places without coordinates stay an inert
// chip since there's no map to show. `className` overrides the anchor
// for overlay layouts whose top-left is already taken (e.g. the Discover
// reel player).
export function PlaceMediaBadge({
  place,
  category,
  className,
}: {
  place: PlaceData
  category: string | null | undefined
  className?: string
}) {
  const [mapOpen, setMapOpen] = useState(false)
  const Icon = category === 'food' ? UtensilsIcon : MapPinIcon
  const hasMap = place.lat != null && place.lon != null
  const chrome = `flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full bg-black/50 py-0.5 pr-3 text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md ${
    hasMap ? 'pl-0.5' : 'pl-2.5'
  } ${className ?? 'absolute left-3 top-3 z-10'}`
  const chip = (
    <>
      {hasMap && (
        <PlaceMapThumb
          place={place}
          size={32}
          className="rounded-full ring-1 ring-white/40"
          marker={
            <Icon
              className={`h-3 w-3 ${
                category === 'food' ? 'text-orange-500' : 'text-emerald-600'
              }`}
            />
          }
        />
      )}
      <span className="min-w-0 text-left">
        <span className="block text-[9px] font-semibold uppercase tracking-wider text-white/55">
          {category === 'food' ? 'Foodtrip sa' : 'Checked in at'}
        </span>
        <span className="block truncate text-xs font-semibold leading-tight">
          {place.name}
        </span>
      </span>
    </>
  )
  if (!hasMap) {
    return <span className={`pointer-events-none ${chrome}`}>{chip}</span>
  }
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          // The chip floats over tappable media (lightbox, video) — keep
          // the tap from reaching the layer underneath.
          e.stopPropagation()
          setMapOpen(true)
        }}
        className={`${chrome} transition-transform active:scale-95`}
      >
        {chip}
      </button>
      <PlaceMapSheet
        place={place}
        category={category}
        open={mapOpen}
        onCloseAction={() => setMapOpen(false)}
      />
    </>
  )
}

// Bottom sheet opened from the media check-in chip — the directions map
// the post would have embedded without media (same PlaceEmbed: venue card
// over the map's bottom scrim). Standard sheet chrome: drag-down,
// backdrop tap, or Escape to dismiss.
export function PlaceMapSheet({
  place,
  category,
  open,
  onCloseAction,
}: {
  place: PlaceData
  category: string | null | undefined
  open: boolean
  onCloseAction: () => void
}) {
  const [closing, setClosing] = useState(false)

  const close = useCallback(() => {
    if (closing) return
    setClosing(true)
    setTimeout(() => {
      onCloseAction()
      setClosing(false)
    }, CLOSE_MS)
  }, [closing, onCloseAction])

  const sheetDrag = useSheetDragClose(close)

  // Lock scroll and support Escape while the sheet is open.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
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
  }, [open, close])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center max-sm:pt-[env(safe-area-inset-top)] sm:items-center sm:p-4">
      <div
        className={`absolute inset-0 bg-accent-950/40 backdrop-blur-sm ${
          closing ? 'motion-safe:animate-fade-out' : 'motion-safe:animate-fade-in'
        }`}
        onClick={close}
      />
      <div
        {...sheetDrag}
        role="dialog"
        aria-label={place.name}
        className={`glass relative flex w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] ${
          closing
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
            onClick={close}
            className="w-14 shrink-0 text-left text-[15px] text-neutral-500 transition-colors hover:text-neutral-800"
          >
            Close
          </button>
          <h2 className="truncate px-2 text-[15px] font-semibold">{place.name}</h2>
          <span className="w-14 shrink-0" />
        </div>
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <PlaceEmbed
            place={place}
            tint={postCategory(category)?.tint ?? 'orange'}
            category={category}
          />
        </div>
      </div>
    </div>,
    document.body,
  )
}

// A mood pick — the Feels specialty: a rose-tinted card where the mood's
// glyph beats on a gradient badge, echoed by a giant ghost glyph fading
// off the card's edge; the post body rides inside the same surface.
export function MoodEmbed({
  mood,
  content,
  bleed = false,
}: {
  mood: string
  content?: string | null
  bleed?: boolean
}) {
  const tints = CATEGORY_TINTS.rose
  return (
    <div
      className={`relative mt-2 overflow-hidden py-2.5 ${
        bleed
          ? `-mx-4 w-[calc(100%+2rem)] border-y px-4 ${tints.card}`
          : `rounded-2xl border px-3 ${tints.card}`
      }`}
    >
      {/* Ghost glyph — the mood doubled as a watermark so the card doesn't
          read as plain chrome; clipped by overflow-hidden, inert to taps. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-5 -right-3 rotate-12 text-rose-500/10 dark:text-rose-400/10"
      >
        <MoodGlyph mood={mood} className="h-24 w-24" />
      </span>
      <div className="relative flex items-center gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-600 text-white shadow-md shadow-rose-600/30">
          <MoodGlyph mood={mood} className="h-5 w-5 motion-safe:animate-heart-pop" />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-wide text-rose-600/70 dark:text-rose-300/60">
            Feeling
          </p>
          <p className="truncate text-base font-bold leading-tight text-rose-950 dark:text-rose-50">
            {postMoodLabel(mood) ?? mood}
          </p>
        </div>
      </div>
      {content && <ExpandableText content={content} className="relative mt-2 text-sm" />}
    </div>
  )
}

// Badge gradient per heat level — the card literally heats up: amber for
// "medyo inis" through deep red at "nagliliyab na". Level 0 (unknown heat)
// clamps to the first rung.
const HEAT_BADGES = [
  'from-amber-400 to-orange-500 shadow-orange-500/30',
  'from-orange-400 to-orange-600 shadow-orange-600/30',
  'from-orange-500 to-red-500 shadow-red-500/30',
  'from-red-500 to-red-600 shadow-red-600/30',
  'from-red-600 to-red-800 shadow-red-700/40',
]

// Surface tint per heat level — same gradient-overlay trick as
// CATEGORY_TINTS cards so it reads over glass in both modes. The wash
// deepens with the heat: faint orange at "medyo inis", deep red at
// "nagliliyab na".
const RANT_TINTS = [
  'border-orange-500/15 bg-[linear-gradient(rgb(249_115_22/0.05),rgb(249_115_22/0.05))]',
  'border-orange-500/20 bg-[linear-gradient(rgb(249_115_22/0.09),rgb(249_115_22/0.09))]',
  'border-red-500/20 bg-[linear-gradient(rgb(239_68_68/0.10),rgb(239_68_68/0.10))]',
  'border-red-500/25 bg-[linear-gradient(rgb(239_68_68/0.14),rgb(239_68_68/0.14))]',
  'border-red-500/30 bg-[linear-gradient(rgb(239_68_68/0.18),rgb(239_68_68/0.18))]',
]

// A Rant post's whole specialty surface in one card — the "Init ng ulo"
// header with the level-scaled badge and flame meter up top, the rant text
// inside, and the "May point ba?" verdict as a bottom section when the
// author enabled it. Mirrors MoodEmbed: callers skip the standalone content
// when heat is set since the card renders it.
export function RantEmbed({
  heat,
  content,
  postId,
  poll,
  authenticated = true,
  bleed = false,
  verdict,
}: {
  heat: string
  content?: string | null
  postId?: number
  poll?: PollData
  authenticated?: boolean
  bleed?: boolean
  // Static stand-in for the verdict section (landing previews); renders in
  // place of the interactive VerdictBlock.
  verdict?: ReactNode
}) {
  const level = postHeatLevel(heat)
  const badge = HEAT_BADGES[Math.min(Math.max(level, 1), HEAT_BADGES.length) - 1]
  const tint = RANT_TINTS[Math.min(Math.max(level, 1), RANT_TINTS.length) - 1]
  const pad = bleed ? 'px-4' : 'px-3'
  const verdictBlock =
    verdict ??
    (poll != null && postId != null ? (
      <VerdictBlock embedded postId={postId} poll={poll} authenticated={authenticated} />
    ) : null)
  return (
    <div className={`mt-2 ${bleed ? '-mx-4 w-[calc(100%+2rem)]' : ''}`}>
      <div
        className={`relative overflow-hidden ${tint} ${bleed ? 'border-y' : 'rounded-2xl border'}`}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-5 -right-3 rotate-12 text-red-500/10 dark:text-red-400/10"
        >
          <FlameIcon filled className="h-24 w-24" />
        </span>
        <div className={`relative ${pad} py-2.5`}>
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-white shadow-md ${badge}`}
            >
              <FlameIcon filled className="h-5 w-5 motion-safe:animate-heart-pop" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-medium uppercase tracking-wide text-red-600/70 dark:text-red-300/60">
                Init ng ulo
              </p>
              <p className="truncate text-base font-bold leading-tight text-red-950 dark:text-red-50">
                {postHeatLabel(heat) ?? heat}
              </p>
              <span className="mt-1 flex items-center gap-1" aria-label={`${level} out of 5`}>
                {Array.from({ length: 5 }, (_, i) => (
                  <FlameIcon
                    key={i}
                    filled={i < level}
                    className={`h-3.5 w-3.5 ${
                      i < level ? 'text-red-500' : 'text-neutral-300 dark:text-neutral-600'
                    }`}
                  />
                ))}
              </span>
            </div>
          </div>
          {content && <ExpandableText content={content} className="mt-2 text-sm" />}
        </div>
        {verdictBlock && (
          <div className={`relative border-t border-red-500/15 ${pad} py-2.5`}>
            {verdictBlock}
          </div>
        )}
      </div>
    </div>
  )
}

// A song pick — plays the 30s preview inline over the artist's picture,
// which fills the card as a blurred backdrop (the album cover stands in
// until the artist lookup lands) behind a larger cover thumbnail and a
// small artist byline. The mp3 URL is signed with a short expiry, so it's
// fetched lazily on first play instead of being stored. `compact` shrinks
// the card for the height-constrained Discover tiles.
export function TrackEmbed({
  track,
  bleed = false,
  compact = false,
}: {
  track: TrackData
  bleed?: boolean
  compact?: boolean
}) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [loading, setLoading] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [artist, setArtist] = useState<ArtistInfo | null>(null)

  // Artist snapshot (picture + fan count) powers the backdrop and the
  // byline; falls back to the album cover while it loads or if it fails.
  useEffect(() => {
    let cancelled = false
    trackArtistInfo(track.trackId)
      .then((a) => {
        if (!cancelled) setArtist(a)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [track.trackId])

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
  const backdropSrc = artist?.pictureUrl ?? coverSrc

  return (
    <div
      className={`relative mt-2 overflow-hidden border-violet-500/15 ${
        bleed ? '-mx-4 w-[calc(100%+2rem)] border-y' : 'rounded-2xl border'
      }`}
    >
      {/* Blurred cover backdrop — the blur sits on this wrapper because
          BlurImage's inline `filter` would override a blur-* class on the
          image itself. Scale hides the softened edges. */}
      <div aria-hidden className="absolute inset-0 scale-150 blur-2xl">
        <BlurImage
          src={backdropSrc}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      </div>
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-br from-violet-950/75 via-black/55 to-black/70"
      />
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
      <div
        className={`relative flex items-center ${compact ? 'gap-3' : 'gap-4'} ${
          compact ? (bleed ? 'px-4 py-3' : 'p-3') : 'p-4'
        }`}
      >
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? 'Pause preview' : 'Play preview'}
          className={`group relative shrink-0 overflow-hidden rounded-xl shadow-xl ring-1 ring-white/25 transition-transform active:scale-95 ${
            compact ? 'h-16 w-16' : 'h-24 w-24'
          }`}
        >
          <BlurImage
            src={coverSrc}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/40">
            <span
              className={`flex items-center justify-center rounded-full bg-black/65 text-white shadow-lg ring-1 ring-white/50 backdrop-blur-sm transition-transform group-hover:scale-105 ${
                compact ? 'h-8 w-8' : 'h-11 w-11'
              }`}
            >
              {loading ? (
                <Spinner className={compact ? 'h-3.5 w-3.5' : 'h-5 w-5'} />
              ) : playing ? (
                <PauseIcon className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
              ) : (
                <PlayIcon className={`${compact ? 'h-4 w-4' : 'h-5 w-5'} translate-x-px`} />
              )}
            </span>
          </span>
        </button>
        <div className="min-w-0 flex-1">
          {artist?.fans != null && (
            <span className="mb-1 inline-flex rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-white/60">
              {formatCount(artist.fans)} fans
            </span>
          )}
          <p
            className={`truncate font-bold text-white ${compact ? 'text-sm' : 'text-base'}`}
          >
            {track.title}
          </p>
          <div className="mt-1 flex min-w-0 items-center gap-1.5">
            <Avatar src={artist?.pictureUrl} name={track.artist} size="xs" />
            <p className={`truncate text-white/70 ${compact ? 'text-xs' : 'text-sm'}`}>
              {track.artist}
              {' · '}30s preview
            </p>
          </div>
        </div>
        <EqBars
          playing={playing}
          className={`shrink-0 text-violet-300 ${compact ? 'h-4' : 'h-5'}`}
        />
      </div>
      {(playing || progress > 0) && (
        <div className="relative h-1 bg-white/15">
          <div
            className="h-full bg-gradient-to-r from-violet-400 to-fuchsia-300 transition-[width] duration-200"
            style={{ width: `${Math.min(100, progress * 100)}%` }}
          />
        </div>
      )}
    </div>
  )
}

// Every category specialty a card can render — mood badge, place + map,
// meme, track, heat meter, poll/verdict — so each post surface doesn't
// re-list them. The post shape is structural so an embedded shared post
// fits too; `authenticated` overrides `post.viewerAuthenticated`, which
// embeds don't carry.
export function SpecialtyEmbeds({
  post,
  compact = false,
  authenticated,
  placeOnMedia = false,
}: {
  post: {
    id: number
    content: string | null
    category: PostCategory | null
    mood?: PostMood | null
    heat?: PostHeat | null
    place?: PlaceData | null
    meme?: MemeData | null
    track?: TrackData | null
    poll?: PollData
    viewerAuthenticated?: boolean
  }
  compact?: boolean
  authenticated?: boolean
  // The place already rides as a check-in chip inside the media container —
  // set on media posts so the embed doesn't also render the map.
  placeOnMedia?: boolean
}) {
  const entry = postCategory(post.category)
  const authed = authenticated ?? post.viewerAuthenticated ?? false
  return (
    <>
      {post.mood && <MoodEmbed mood={post.mood} content={post.content} />}
      {post.place && !placeOnMedia && (
        <PlaceEmbed
          place={post.place}
          tint={entry?.tint ?? 'orange'}
          category={post.category}
        />
      )}
      {post.meme && <MemeEmbed meme={post.meme} compact={compact} />}
      {post.track && <TrackEmbed track={post.track} compact={compact} />}
      {post.heat ? (
        <RantEmbed
          heat={post.heat}
          content={post.content}
          postId={post.id}
          poll={post.poll}
          authenticated={authed}
        />
      ) : (
        post.poll &&
          (post.category === 'rant' ? (
            <VerdictBlock postId={post.id} poll={post.poll} authenticated={authed} />
          ) : (
            <PollBlock
              postId={post.id}
              poll={post.poll}
              authenticated={authed}
              tint={entry?.tint ?? 'sky'}
            />
          ))
      )}
    </>
  )
}
