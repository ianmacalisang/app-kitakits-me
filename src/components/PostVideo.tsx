'use client'

import { Capacitor } from '@capacitor/core'
import { memo, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

import { getVideoStatus, recordVideoPlay } from '@/actions/videos'
import { LIVE_EVENT, type LiveEventDetail } from '@/lib/events'
import { formatCount } from '@/lib/format'
import type { PostVideoData } from '@/lib/serialize'

import {
  ArrowUpRightIcon,
  MaximizeIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
  VideoIcon,
  VolumeIcon,
  VolumeXIcon,
  XIcon,
} from './icons'
import { Spinner } from './Spinner'

// Status normally arrives via the pushed 'video:status' event the moment the
// encode flips — the poll is fallback: fast while an encode is likely about
// to land, then slow. Max ~9 minutes total, then stop.
const POLL_FAST_MS = 5_000
const POLL_SLOW_MS = 15_000
const FAST_POLLS = 6
const MAX_POLLS = 40
const CONTROLS_HIDE_MS = 2500

// Only one video in the feed plays at a time — starting one pauses the other.
let activeVideo: HTMLVideoElement | null = null

// Only one mini-player floats at a time — a new floater dismisses the old.
let dismissFloater: (() => void) | null = null

// Reels share one sound preference for the session — once the viewer
// unmutes (or mutes) a reel, the next ones autoplay the same way instead
// of resetting per card. null = no explicit choice yet.
let reelMutedPref: boolean | null = null

// The corner dock a floated player is reparented into — bottom-left on
// mobile above the nav dock (drops to the safe-area edge when the chrome
// auto-hides, like the FABs), bottom-right at sm+.
const FLOAT_DOCK_CLASSES =
  'fixed bottom-[calc(var(--dock-clearance)+0.75rem)] left-3 z-50 aspect-video w-56 overflow-hidden rounded-xl bg-neutral-950 shadow-2xl shadow-black/40 ring-1 ring-white/15 motion-safe:animate-fade-in sm:bottom-5 sm:left-auto sm:right-5 sm:w-[20rem]'

const fmtTime = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return '0:00'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = Math.floor(s % 60)
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`
}

// Plays a Bunny Stream video in the post card. While Bunny transcodes, a
// processing placeholder polls getVideoStatus until the HLS playlist is
// ready. Playback prefers MSE/hls.js (identical everywhere) and falls back
// to native HLS where MSE doesn't exist (iOS/WKWebView).
export const PostVideo = memo(function PostVideo({
  video,
  variant = 'card',
  appChrome = false,
  bleed = false,
  overlay,
  observeTarget,
}: {
  video: PostVideoData
  // 'reel' fills its parent edge-to-edge (object-cover, minimal chrome) for
  // the reels-style Videos feed; 'card' is the standard in-post player.
  variant?: 'card' | 'reel'
  // Reel-mode chrome (mute, seek, play count) offsets for the in-app nav
  // dock + header on mobile. Public surfaces (Discover, /p permalinks) have
  // no chrome — leave this off so the controls sit flush instead of
  // floating mid-card.
  appChrome?: boolean
  // Cancels the PostCard's p-4 so the player runs edge-to-edge. Off inside
  // embedded shared posts, which keep their inset frame.
  bleed?: boolean
  // Absolutely-positioned chrome inside the player frame (e.g. the place
  // check-in chip that replaces the map on media posts). Lives in the slot
  // so it stays on the card while the player floats in the corner dock.
  overlay?: ReactNode
  // Reels inside content-visibility:auto cards (post-card-cv) pass the card
  // boundary element here — the skipped subtree is "never intersecting" to
  // an IntersectionObserver, so observing a node inside it means off-screen
  // reels never start loading. The boundary element itself always has real
  // geometry (same rect as the inset-0 slot).
  observeTarget?: RefObject<HTMLElement | null>
}) {
  const [data, setData] = useState(video)
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  // Count one play per watch-through — pause/resume doesn't recount, but a
  // replay after `ended` does.
  const playCountedRef = useRef(false)

  const [playing, setPlaying] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(video.duration ?? 0)
  const [muted, setMuted] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [fsSupported, setFsSupported] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const seekingRef = useRef(false)
  // Mini-player: `floating` is latched once a playing card video scrolls
  // out of view; `floatingRef` mirrors it for the IntersectionObserver
  // before the re-render lands.
  const [floating, setFloating] = useState(false)
  const floatingRef = useRef(false)
  const slotRef = useRef<HTMLDivElement>(null)
  const dockRef = useRef<HTMLDivElement | null>(null)
  const reel = variant === 'reel'
  // Reels lazy-load: only cards within about a screen of the viewport
  // fetch segments — every reel in the list is mounted, and letting them
  // all buffer at once starves the one actually playing.
  const hlsRef = useRef<import('hls.js').default | null>(null)
  const nearRef = useRef(!reel)
  const pendingSrcRef = useRef<string | null>(null)

  // Pick up a refreshed video prop (e.g. after router.refresh()).
  useEffect(() => setData(video), [video])

  useEffect(() => {
    if (data.status !== 'processing') return
    let cancelled = false
    let polls = 0
    let timer: ReturnType<typeof setTimeout> | null = null

    // Applies a fetched status — returns false once terminal so the caller
    // knows to stop scheduling.
    const apply = (next: PostVideoData | null) => {
      if (cancelled || !next) return true
      setData(next)
      return next.status === 'processing'
    }
    const schedule = () => {
      timer = setTimeout(run, polls < FAST_POLLS ? POLL_FAST_MS : POLL_SLOW_MS)
    }
    const run = () => {
      if (cancelled) return
      // Hidden tabs don't burn polls — the wake listener refetches instead.
      if (document.hidden) return schedule()
      if (++polls > MAX_POLLS) return
      void getVideoStatus(video.id)
        .then((next) => {
          if (cancelled) return
          // Failed/null responses keep polling; terminal status stops.
          if (apply(next)) schedule()
        })
        // Failed fetches (dev recompile cuts the stream, offline) — retry
        // on the next tick instead of leaking an unhandled rejection.
        .catch(() => schedule())
    }

    // Push path — the server relays video:status when the webhook (or the
    // throttled Bunny check) flips the doc.
    const onLive = (e: Event) => {
      const detail = (e as CustomEvent<LiveEventDetail>).detail
      if (detail?.type !== 'video:status' || detail.videoId !== video.id) return
      void getVideoStatus(video.id)
        .then(apply)
        .catch(() => {})
    }
    const onVisible = () => {
      if (!document.hidden)
        void getVideoStatus(video.id)
          .then(apply)
          .catch(() => {})
    }
    window.addEventListener(LIVE_EVENT, onLive)
    document.addEventListener('visibilitychange', onVisible)

    schedule()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      window.removeEventListener(LIVE_EVENT, onLive)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [data.status, video.id])

  useEffect(() => {
    const el = videoRef.current
    if (!el || data.status !== 'ready' || !data.hlsUrl) return

    // Bunny's edge serves .m3u8 pre-compressed and corrupts Range responses
    // on them, so playlists are fetched through our /api/stream proxy which
    // decodes + rewrites them; segments still come straight from Bunny.
    const src = `/api/stream/${data.hlsUrl.replace(/^https?:\/\/[^/]+\//, '')}`

    let hls: import('hls.js').default | undefined
    let cancelled = false
    void import('hls.js').then(({ default: Hls }) => {
      if (cancelled || !el.isConnected) return
      // Prefer MSE/hls.js whenever available — it demuxes TS segments
      // itself and behaves identically across browsers. Native HLS is
      // only the fallback for environments without MSE (iOS/WKWebView).
      if (Hls.isSupported()) {
        // Reels start idle (the proximity observer kicks off loading) and
        // keep a short forward buffer so swiping on doesn't drag a long
        // download tail behind it.
        hls = new Hls(
          reel ? { autoStartLoad: false, maxBufferLength: 12, maxMaxBufferLength: 30 } : undefined,
        )
        hlsRef.current = hls
        hls.on(Hls.Events.ERROR, (_event, details) => {
          // hls.js emits non-fatal errors as part of normal recovery
          // (seek holes, retryable network hiccups) — keep them at debug
          // level and only surface the ones it can't recover from.
          if (!details.fatal) {
            console.debug('[PostVideo] hls.js:', details.details)
            return
          }
          console.error(
            '[PostVideo] fatal hls.js error:',
            details.type,
            details.details,
            details.response,
          )
          setData((d) => ({ ...d, status: 'failed' }))
        })
        hls.loadSource(src)
        hls.attachMedia(el)
        if (reel && nearRef.current) hls.startLoad()
      } else if (el.canPlayType('application/vnd.apple.mpegurl')) {
        // Native HLS (iOS) — far-off reels hold their source until near.
        if (reel && !nearRef.current) pendingSrcRef.current = src
        else el.src = src
      } else {
        console.error('[PostVideo] no HLS support in this browser')
        setData((d) => ({ ...d, status: 'failed' }))
      }
    })
    return () => {
      cancelled = true
      hls?.destroy()
      hlsRef.current = null
      pendingSrcRef.current = null
    }
  }, [data.status, data.hlsUrl, reel])

  // Reel proximity — start loading when the card comes within one screen
  // of the viewport, stop when it drifts further away.
  useEffect(() => {
    if (!reel) return
    const container = observeTarget?.current ?? containerRef.current
    if (!container) return
    const io = new IntersectionObserver(
      ([entry]) => {
        nearRef.current = entry.isIntersecting
        const el = videoRef.current
        if (entry.isIntersecting) {
          hlsRef.current?.startLoad()
          if (el && pendingSrcRef.current) {
            el.src = pendingSrcRef.current
            pendingSrcRef.current = null
          }
        } else {
          hlsRef.current?.stopLoad()
        }
      },
      { rootMargin: '100% 0px' },
    )
    io.observe(container)
    return () => io.disconnect()
  }, [reel, data.status, observeTarget])

  // Release the active-video slot, stop playback (a detached <video> can
  // keep playing audio), and drop the corner dock when unmounting while
  // floated. `container` is captured at mount — refs are already detached
  // by the time unmount cleanups run.
  useEffect(() => {
    const container = containerRef.current
    return () => {
      if (activeVideo && container?.contains(activeVideo)) activeVideo = null
      container?.querySelector('video')?.pause()
      dockRef.current?.remove()
      dockRef.current = null
    }
  }, [])

  // Auto-hide the control bar while playing; always visible when paused.
  useEffect(() => {
    if (!playing || !showControls) return
    const t = setTimeout(() => setShowControls(false), CONTROLS_HIDE_MS)
    return () => clearTimeout(t)
  }, [playing, showControls])

  // Track fullscreen so the fixed-height container can expand. iPhone
  // Safari has no element-level Fullscreen API — it fires webkit-prefixed
  // events on the <video> for native fullscreen instead.
  useEffect(() => {
    const el = videoRef.current as
      (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement))
    const onWebkitFs = () =>
      setFullscreen(
        Boolean(
          (el as (HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }) | null)
            ?.webkitDisplayingFullscreen,
        ),
      )
    document.addEventListener('fullscreenchange', onFs)
    el?.addEventListener('webkitbeginfullscreen', onWebkitFs)
    el?.addEventListener('webkitendfullscreen', onWebkitFs)
    // Fullscreen is offered wherever a working path exists: the native
    // player (iOS/WKWebView), the DOM API outside the shell, or — on the
    // Capacitor Android WebView, which declines fullscreen natively while
    // Blink still flips fullscreenElement — the fixed-overlay pseudo
    // fullscreen toggleFullscreen implements instead.
    setFsSupported(
      Boolean(el?.webkitEnterFullscreen) ||
        (Capacitor.isNativePlatform()
          ? Capacitor.getPlatform() === 'android'
          : document.fullscreenEnabled),
    )
    return () => {
      document.removeEventListener('fullscreenchange', onFs)
      el?.removeEventListener('webkitbeginfullscreen', onWebkitFs)
      el?.removeEventListener('webkitendfullscreen', onWebkitFs)
    }
  }, [data.status])

  // Float state always flows through this so the ref mirror stays in sync
  // before the re-render lands (the observer reads it, not the state).
  const applyFloat = (next: boolean) => {
    if (floatingRef.current === next) return
    floatingRef.current = next
    setFloating(next)
  }

  const closeFloat = () => {
    videoRef.current?.pause()
    applyFloat(false)
  }

  const returnToPost = () => {
    slotRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  // Float once a playing card video scrolls fully out of view; dock back
  // the moment any part of the slot re-enters the viewport — even if the
  // mini-player was left paused. Reels never float.
  useEffect(() => {
    if (reel) return
    const slot = slotRef.current
    if (!slot) return
    const io = new IntersectionObserver(
      ([entry]) => {
        const el = videoRef.current
        if (entry.isIntersecting) applyFloat(false)
        else if (el && !el.paused && !fullscreen) applyFloat(true)
      },
      { threshold: 0 },
    )
    io.observe(slot)
    return () => io.disconnect()
  }, [reel, fullscreen])

  // Reels never float — the dominant card autoplays on snap-in and pauses
  // once it scrolls mostly out of view, like TikTok's one-visible-player
  // model. Browsers may block unmuted autoplay, so a rejected play()
  // retries muted (the volume state syncs back through onVolumeChange and
  // the corner button unmutes).
  useEffect(() => {
    if (!reel) return
    const container = observeTarget?.current ?? containerRef.current
    if (!container) return
    const io = new IntersectionObserver(
      ([entry]) => {
        const el = videoRef.current
        if (!el || fullscreen) return
        if (entry.intersectionRatio >= 0.5) {
          if (!el.paused) return
          if (reelMutedPref !== null) el.muted = reelMutedPref
          void el.play().catch(() => {
            el.muted = true
            void el.play().catch(() => {})
          })
        } else if (!el.paused) {
          el.pause()
        }
      },
      { threshold: [0, 0.5, 1] },
    )
    io.observe(container)
    return () => io.disconnect()
  }, [reel, fullscreen, data.status, observeTarget])

  // Keep the screen awake while a video plays — the OS would otherwise
  // dim/sleep mid-watch (most visible in reels, which plays hands-free).
  // The system drops the lock on tab hide, so re-acquire when visible.
  const wakeLockRef = useRef<WakeLockSentinel | null>(null)
  useEffect(() => {
    if (!playing || !('wakeLock' in navigator)) return
    let cancelled = false
    const acquire = () => {
      navigator.wakeLock
        .request('screen')
        .then((lock) => {
          if (cancelled) void lock.release()
          else wakeLockRef.current = lock
        })
        .catch(() => {})
    }
    acquire()
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return
      if (wakeLockRef.current && !wakeLockRef.current.released) return
      acquire()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      void wakeLockRef.current?.release()
      wakeLockRef.current = null
    }
  }, [playing])

  // Reparent the container into the body-level dock while floating —
  // moving the node keeps the same <video> element, so playback and the
  // hls.js attachment never skip a beat. (Fixed positioning in place
  // doesn't work: post cards use content-visibility, whose paint
  // containment traps fixed descendants inside the card.)
  useEffect(() => {
    const container = containerRef.current
    const slot = slotRef.current
    if (!container || !slot) return
    if (!floating) {
      if (container.parentElement !== slot) slot.appendChild(container)
      dockRef.current?.remove()
      dockRef.current = null
      return
    }
    dismissFloater?.()
    const mine = () => applyFloat(false)
    dismissFloater = mine
    let dock = dockRef.current
    if (!dock) {
      dock = document.createElement('div')
      dock.className = FLOAT_DOCK_CLASSES
      document.body.appendChild(dock)
      dockRef.current = dock
    }
    dock.appendChild(container)
    return () => {
      if (dismissFloater === mine) dismissFloater = null
    }
  }, [floating])

  const handlePlay = () => {
    const el = videoRef.current
    if (!el) return
    if (activeVideo && activeVideo !== el) activeVideo.pause()
    activeVideo = el
    setPlaying(true)
    if (!playCountedRef.current) {
      playCountedRef.current = true
      void recordVideoPlay(video.id)
        .then(({ playCount }) => {
          if (playCount !== undefined) setData((d) => ({ ...d, playCount }))
        })
        .catch(() => {})
    }
  }

  const handlePause = () => {
    if (activeVideo === videoRef.current) activeVideo = null
    setPlaying(false)
  }

  const handleEnded = () => {
    handlePause()
    playCountedRef.current = false
  }

  const togglePlay = () => {
    const el = videoRef.current
    if (!el) return
    if (el.paused) void el.play()
    else el.pause()
  }

  const toggleMute = () => {
    const el = videoRef.current
    if (!el) return
    el.muted = !el.muted
    if (reel) reelMutedPref = el.muted
  }

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen()
      return
    }
    // Native player fullscreen (iOS/WKWebView) — leaves the page layout
    // untouched, unlike DOM fullscreen which resizes this container.
    const el = videoRef.current as
      (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    if (el?.webkitEnterFullscreen) {
      el.webkitEnterFullscreen()
      return
    }
    // The Capacitor Android WebView declines fullscreen natively but Blink
    // still flips fullscreenElement — requesting it would expand this
    // container in-page and stretch the layout. Fake it with a fixed overlay
    // (see .video-pseudo-fs in globals.css); the hardware back button exits
    // via the app:exit-pseudo-fs event NativeBridge dispatches.
    if (Capacitor.isNativePlatform()) {
      const container = containerRef.current
      if (!container) return
      const entering = container.classList.toggle('video-pseudo-fs')
      setFullscreen(entering)
      if (entering) {
        const exit = () => {
          container.classList.remove('video-pseudo-fs')
          setFullscreen(false)
          window.removeEventListener('app:exit-pseudo-fs', exit)
        }
        window.addEventListener('app:exit-pseudo-fs', exit)
      }
      return
    }
    void containerRef.current?.requestFullscreen()
  }

  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = videoRef.current
    if (!el || !duration) return
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    el.currentTime = ratio * duration
    setCurrentTime(el.currentTime)
  }

  const ready = data.status === 'ready'

  const seekBar = (
    <div
      role="slider"
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(currentTime)}
      className="group/seek relative flex h-4 cursor-pointer items-center"
      onPointerDown={(e) => {
        seekingRef.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        seek(e)
      }}
      onPointerMove={(e) => {
        if (seekingRef.current) seek(e)
      }}
      onPointerUp={() => {
        seekingRef.current = false
      }}
    >
      <div
        className={`w-full overflow-hidden rounded-full bg-white/30 transition-all group-hover/seek:h-2 ${
          reel ? 'h-1.5' : 'h-1'
        }`}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-accent-400 to-accent-300 shadow-[0_0_6px_rgba(255,255,255,0.35)]"
          style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }}
        />
      </div>
      <div
        className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 rounded-full bg-accent-300 opacity-0 shadow transition-opacity group-hover/seek:opacity-100"
        style={{ left: `${duration ? (currentTime / duration) * 100 : 0}%` }}
      />
    </div>
  )

  return (
    // The slot owns the layout footprint and never moves — the player
    // container inside it is reparented into the corner dock while
    // floating, so this box must keep the space (and hint at where the
    // video went) to avoid scroll jumps.
    <div
      ref={slotRef}
      className={
        reel
          ? 'absolute inset-0'
          : `relative mt-3 h-[260px] overflow-hidden bg-neutral-950 sm:h-[420px] ${
              bleed ? '-mx-4 w-[calc(100%+2rem)]' : 'w-full rounded-2xl border border-black/5'
            }`
      }
    >
      <div
        ref={containerRef}
        onPointerMove={() => setShowControls(true)}
        className={`h-full w-full overflow-hidden bg-neutral-950 ${
          reel ? 'absolute inset-0' : 'relative'
        } ${ready && playing && !showControls && !floating ? 'cursor-none' : ''}`}
      >
        {/* Blurred thumbnail backdrop — fills the letterbox space for portrait
            or odd-aspect videos instead of plain black bars. */}
        {data.thumbnailUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={data.thumbnailUrl}
            alt=""
            aria-hidden
            // Very short clips may have fewer than 3 generated thumbnails —
            // fall back to Bunny's default thumbnail rather than showing nothing.
            onError={(e) => {
              const el = e.currentTarget
              if (!el.src.endsWith('/thumbnail.jpg')) {
                el.src = data.thumbnailUrl.replace('thumbnail_3.jpg', 'thumbnail.jpg')
              }
            }}
            className="absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-2xl"
          />
        )}
        {ready ? (
          <>
            <video
              ref={videoRef}
              playsInline
              loop={reel}
              preload="metadata"
              poster={data.thumbnailUrl || undefined}
              onPlay={handlePlay}
              onPause={handlePause}
              onEnded={handleEnded}
              onClick={togglePlay}
              onTimeUpdate={(e) => {
                if (!seekingRef.current) setCurrentTime(e.currentTarget.currentTime)
              }}
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
              onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
              onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
              onWaiting={() => setBuffering(true)}
              onPlaying={() => setBuffering(false)}
              onCanPlay={() => setBuffering(false)}
              onError={() => {
                const err = videoRef.current?.error
                console.error('[PostVideo] media error:', err?.code, err?.message)
              }}
              className="relative h-full w-full object-contain"
            />

            {/* Center affordance — big play button when paused, spinner while
                buffering. Clicking anywhere on the video also toggles. */}
            {buffering ? (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/40 backdrop-blur-md">
                  <Spinner className="h-6 w-6 text-white" />
                </span>
              </span>
            ) : (
              !playing && (
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label="Play video"
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30 backdrop-blur-md transition-transform hover:scale-105 active:scale-95">
                    <PlayIcon className="ml-1 h-7 w-7 text-white" />
                  </span>
                </button>
              )
            )}

            {/* Reel mode: slim always-visible progress bar + mute toggle —
                transport controls live in the card player only. */}
            {reel ? (
              <>
                {/* Top scrim — keeps the exit / mute / play-count controls
                    legible over bright footage on phones. */}
                {appChrome && (
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[calc(var(--chrome-clearance)+4.5rem)] bg-gradient-to-b from-black/45 to-transparent sm:hidden" />
                )}
                <div
                  className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-3 pb-1.5 pt-6 ${
                    appChrome
                      ? 'max-sm:bottom-(--dock-clearance) max-sm:pl-[calc(0.75rem+env(safe-area-inset-left))] max-sm:pr-[calc(0.75rem+env(safe-area-inset-right))]'
                      : ''
                  }`}
                >
                  {seekBar}
                </div>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  className={`absolute left-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/70 ${
                    appChrome
                      ? 'max-sm:left-[calc(4.25rem+env(safe-area-inset-left))] max-sm:top-[calc(var(--chrome-clearance)+0.5rem)] max-sm:h-11 max-sm:w-11'
                      : ''
                  }`}
                >
                  {muted ? <VolumeXIcon className="h-4 w-4" /> : <VolumeIcon className="h-4 w-4" />}
                </button>
              </>
            ) : floating ? (
              /* Mini-player chrome — tap the video to toggle play; the
                 corner buttons scroll back to the post or close (pause +
                 dock back). */
              <>
                <div className="absolute right-1.5 top-1.5 flex gap-1">
                  <button
                    type="button"
                    onClick={returnToPost}
                    aria-label="Back to post"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
                  >
                    <ArrowUpRightIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={closeFloat}
                    aria-label="Close mini player"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-2 pb-1 pt-5">
                  {seekBar}
                </div>
              </>
            ) : (
              /* Bottom control bar — gradient scrim + seek + transport */
              <div
                className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pb-2.5 pt-8 transition-opacity duration-200 ${
                  showControls || !playing ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
              >
                {seekBar}

                <div className="mt-0.5 flex items-center gap-2 text-white">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={playing ? 'Pause' : 'Play'}
                    className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15"
                  >
                    {playing ? (
                      <PauseIcon className="h-4.5 w-4.5" />
                    ) : (
                      <PlayIcon className="h-4.5 w-4.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? 'Unmute' : 'Mute'}
                    className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15"
                  >
                    {muted ? (
                      <VolumeXIcon className="h-4.5 w-4.5" />
                    ) : (
                      <VolumeIcon className="h-4.5 w-4.5" />
                    )}
                  </button>
                  <span className="text-[11px] font-medium tabular-nums text-white/85">
                    {fmtTime(currentTime)} / {fmtTime(duration)}
                  </span>
                  {fsSupported && (
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                      className="ml-auto flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15"
                    >
                      {fullscreen ? (
                        <MinimizeIcon className="h-4.5 w-4.5" />
                      ) : (
                        <MaximizeIcon className="h-4.5 w-4.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        ) : data.status === 'processing' ? (
          <div className="relative flex h-full w-full flex-col items-center justify-center gap-3 overflow-hidden">
            {/* Breathing accent wash behind the icon */}
            <div className="absolute -inset-10 bg-[radial-gradient(ellipse_at_center,rgba(64,64,64,0.22),rgba(20,20,20,0.1)_45%,transparent_70%)] motion-safe:animate-processing-glow" />

            <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/20 backdrop-blur-md">
              <VideoIcon className="h-6 w-6 text-accent-300" />
            </span>
            <div className="relative flex flex-col items-center gap-0.5 px-4 text-center">
              <span className="text-[13px] font-medium text-white">Processing video…</span>
              <span className="text-[11px] text-white/50">
                It&apos;ll start playing here once it&apos;s ready
              </span>
            </div>

            {/* Indeterminate sweep — Bunny doesn't report encode progress */}
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10">
              <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-accent-400 to-accent-400 motion-safe:animate-processing-sweep" />
            </div>
          </div>
        ) : (
          <div className="relative flex h-full w-full flex-col items-center justify-center gap-2 text-neutral-400">
            <VideoIcon className="h-6 w-6" />
            <span className="text-xs">Video unavailable</span>
          </div>
        )}
        {ready && data.playCount > 0 && !floating && (
          <span
            className={`pointer-events-none absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm ${reel && appChrome ? 'max-sm:right-[calc(0.75rem+env(safe-area-inset-right))] max-sm:top-[calc(var(--chrome-clearance)+1.125rem)]' : ''}`}
          >
            <PlayIcon className="h-3 w-3" />
            {formatCount(data.playCount)}
          </span>
        )}
      </div>
      {overlay}
      {/* Slot placeholder — shown while the player floats in the corner
          dock. Rendered after the container and toggled by class only, so
          React never needs the moved node as an insertion anchor. */}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-0 items-center justify-center gap-1.5 text-xs font-medium text-white/50 ${
          floating ? 'flex' : 'hidden'
        }`}
      >
        <VideoIcon className="h-4 w-4" />
        Playing in mini player
      </span>
    </div>
  )
})
