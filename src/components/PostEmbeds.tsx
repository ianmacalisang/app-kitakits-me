'use client'

import { useRef, useState } from 'react'

import { trackPreviewUrl } from '@/actions/music'
import { CATEGORY_TINTS, type CategoryTint, postMoodIcon, postMoodLabel } from '@/lib/categories'
import { toCdnUrl } from '@/lib/cdn'
import type { MemeData, PlaceData, TrackData } from '@/lib/serialize'

import { BlurImage } from './BlurImage'
import { MOOD_ICONS } from './CategoryChip'
import { ExpandableText } from './ExpandableText'
import { MapPinIcon, PauseIcon, PlayIcon, UtensilsIcon } from './icons'
import { PostPlaceMap } from './PostPlaceMap'
import { Spinner } from './Spinner'
import { EqBars } from './videoke/EqBars'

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
    <div
      className={`py-2.5 ${
        hasMap
          ? 'glass rounded-2xl px-3'
          : bleed
            ? `-mx-4 w-[calc(100%+2rem)] border-y px-4 ${tints.card}`
            : `rounded-2xl border px-3 ${tints.card}`
      }`}
    >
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
          {place.label && (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-neutral-500">
              <MapPinIcon className="h-3 w-3 shrink-0 text-neutral-400" />
              {place.label}
            </p>
          )}
        </div>
        {typeChip}
      </div>
    </div>
  )
  // With coordinates the card floats over the map's bottom edge on glass;
  // without a map it's the whole embed.
  return hasMap ? (
    <PostPlaceMap place={place} overlay={card} bleed={bleed} />
  ) : (
    <div className="mt-2">{card}</div>
  )
}

// A mood pick — the Feels specialty: a quiet neutral strip, beating emoji
// next to the mood label.
export function MoodEmbed({
  mood,
  content,
  bleed = false,
}: {
  mood: string
  content?: string | null
  bleed?: boolean
}) {
  return (
    <div
      className={`mt-2 bg-black/[0.04] py-2.5 dark:bg-white/[0.06] ${
        bleed ? '-mx-4 w-[calc(100%+2rem)] px-4' : 'rounded-xl px-3'
      }`}
    >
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
export function TrackEmbed({ track, bleed = false }: { track: TrackData; bleed?: boolean }) {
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
      className={`mt-2 overflow-hidden bg-white/80 ${CATEGORY_TINTS.violet.card} ${
        bleed ? '-mx-4 w-[calc(100%+2rem)] border-y' : 'rounded-2xl border'
      }`}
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
      <div className={`flex items-center gap-3 ${bleed ? 'px-4 py-2.5' : 'p-2.5'}`}>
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
