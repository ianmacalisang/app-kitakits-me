'use client'

import { type ReactNode, useCallback, useEffect, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'

import { saveBirthday } from '@/actions/users'
import { impactTick } from '@/lib/haptics'
import type { PostCardData } from '@/lib/serialize'

import { AuthPrompt } from './AuthPrompt'
import { CalendarIcon, EyeIcon, EyeOffIcon, LockIcon } from './icons'

const CLOSE_MS = 300

// Post ids the viewer already cleared this session — module scope so a
// reveal survives card remounts (tab switches, sheet re-opens). Confirming
// one post never reveals another.
const revealedPosts = new Set<number>()

const isNsfwPost = (post: PostCardData) =>
  post.category === 'nsfw' || post.sharedPost?.category === 'nsfw'

// Movie-rating style badge — a bordered "18+" lozenge.
function AgeBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border-2 border-fuchsia-400/80 px-1.5 py-0.5 text-[10px] font-extrabold leading-none tracking-widest text-fuchsia-300 ${className}`}
    >
      18+
    </span>
  )
}

// Icon in a frosted tile — the squircle badge the dialogs reuse.
function IconTile({ children }: { children: ReactNode }) {
  return (
    <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10 shadow-lg backdrop-blur-md">
      {children}
    </span>
  )
}

// Blur cover for NSFW-category posts (and shares embedding one). The card
// renders normally underneath — the overlay blurs it and swallows all
// interaction until the viewer clears the age gate:
//   signed out      → AuthPrompt (age can't be verified without an account)
//   no birthday     → birthday sheet → saveBirthday → reveal or 18+ block
//   birthday + 18+  → one-tap confirm → reveal
//   birthday + <18  → permanently blocked for this post
// The post's own author (canEdit) never sees the gate.
export function NsfwGate({ post }: { post: PostCardData }) {
  const [revealed, setRevealed] = useState(() => revealedPosts.has(post.id))
  const [fading, setFading] = useState(false)
  const [blocked, setBlocked] = useState(
    () => Boolean(post.viewerHasBirthday) && !post.viewerIsAdult,
  )
  const [dialog, setDialog] = useState<'confirm' | 'birthday' | null>(null)
  const [closing, setClosing] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [birthday, setBirthday] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, startSave] = useTransition()

  const openGate = () => {
    impactTick()
    if (!post.viewerAuthenticated) {
      setAuthOpen(true)
    } else if (post.viewerHasBirthday && post.viewerIsAdult) {
      setDialog('confirm')
    } else {
      setDialog('birthday')
    }
  }

  const close = useCallback(() => {
    if (closing || saving) return
    setClosing(true)
    setTimeout(() => {
      setDialog(null)
      setClosing(false)
      setError(null)
    }, CLOSE_MS)
  }, [closing, saving])

  // Lock scroll and support Escape while a dialog is open.
  useEffect(() => {
    if (!dialog) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [dialog, close])

  const reveal = () => {
    revealedPosts.add(post.id)
    setDialog(null)
    // Fade the cover out instead of snapping it off.
    setFading(true)
    setTimeout(() => setRevealed(true), CLOSE_MS)
  }

  const submitBirthday = () => {
    setError(null)
    startSave(async () => {
      const result = await saveBirthday(birthday)
      if (result.error) {
        setError(result.error)
      } else if (result.isAdult) {
        reveal()
      } else {
        // Verified under 18 — the cover flips to its blocked copy.
        setDialog(null)
        setBlocked(true)
      }
    })
  }

  if (!isNsfwPost(post) || post.canEdit || revealed) return null

  return (
    <>
      <div
        data-nsfw-gate
        className={`absolute inset-0 z-30 flex flex-col items-center justify-center gap-3.5 overflow-hidden p-6 text-center backdrop-blur-[140px] backdrop-brightness-75 backdrop-saturate-150 ${
          fading ? 'pointer-events-none motion-safe:animate-fade-out' : ''
        }`}
      >
        {/* Scrim + soft fuchsia glow (the NSFW category tint) */}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-neutral-950/90" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_35%,rgb(217_70_239/0.18),transparent_75%)]"
        />

        {blocked ? (
          <>
            <IconTile>
              <LockIcon className="h-6 w-6 text-white" />
            </IconTile>
            <div className="relative flex flex-col items-center gap-1">
              <p className="text-sm font-semibold text-white">18+ only</p>
              <p className="text-xs text-white/60">
                This content is for viewers 18 and up.
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="relative">
              <IconTile>
                <EyeOffIcon className="h-6 w-6 text-white" />
              </IconTile>
              <AgeBadge className="absolute -right-3 -top-2 bg-neutral-950/80" />
            </div>
            <div className="relative flex flex-col items-center gap-1">
              <p className="text-sm font-semibold text-white">Sensitive content</p>
              <p className="text-xs text-white/60">
                This post is marked NSFW — viewer discretion advised.
              </p>
            </div>
            <button
              type="button"
              onClick={openGate}
              className="relative flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black shadow-lg shadow-black/25 transition-transform hover:scale-105 active:scale-95"
            >
              <EyeIcon className="h-4 w-4" />
              Tap to view
            </button>
          </>
        )}
      </div>

      <AuthPrompt open={authOpen} onCloseAction={() => setAuthOpen(false)} />

      {dialog &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-end justify-center max-sm:pt-[env(safe-area-inset-top)] sm:items-center sm:p-4">
            <div
              className={`absolute inset-0 bg-accent-950/40 backdrop-blur-sm ${
                closing ? 'motion-safe:animate-fade-out' : 'motion-safe:animate-fade-in'
              }`}
              onClick={close}
            />
            <div
              role="alertdialog"
              aria-label={dialog === 'confirm' ? 'View NSFW content' : 'Verify your age'}
              className={`glass relative flex w-full max-w-sm flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] ${
                closing
                  ? 'motion-safe:animate-sheet-down sm:motion-safe:animate-dialog-out'
                  : 'motion-safe:animate-sheet-up sm:motion-safe:animate-dialog-in'
              }`}
            >
              {/* Fuchsia accent line — the NSFW category tint */}
              <div className="h-1 w-full bg-gradient-to-r from-fuchsia-600/70 via-fuchsia-400 to-fuchsia-600/70" />

              <div className="mx-auto mb-1 mt-2 h-1 w-10 shrink-0 rounded-full bg-neutral-300/80 sm:hidden" />

              <div className="p-6 pt-4 max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                {dialog === 'confirm' ? (
                  <>
                    <div className="flex flex-col items-center gap-2 text-center">
                      <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-fuchsia-500/10 text-fuchsia-500">
                        <EyeOffIcon className="h-5 w-5" />
                        <AgeBadge className="absolute -right-2.5 -top-1.5 bg-white dark:bg-neutral-900" />
                      </span>
                      <h2 className="text-[15px] font-semibold">Sensitive content</h2>
                      <p className="text-sm text-neutral-500">
                        This post is marked NSFW and intended for viewers 18 and
                        up. Continue viewing it?
                      </p>
                    </div>
                    <div className="mt-5 flex gap-2">
                      <button
                        type="button"
                        onClick={close}
                        className="flex-1 rounded-xl bg-black/5 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-black/10"
                      >
                        Not now
                      </button>
                      <button
                        type="button"
                        onClick={reveal}
                        className="flex-1 rounded-xl bg-fuchsia-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-fuchsia-600/30 transition-all hover:bg-fuchsia-500 active:scale-[0.98]"
                      >
                        View post
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-col items-center gap-2 text-center">
                      <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-fuchsia-500/10 text-fuchsia-500">
                        <CalendarIcon className="h-5 w-5" />
                        <AgeBadge className="absolute -right-2.5 -top-1.5 bg-white dark:bg-neutral-900" />
                      </span>
                      <h2 className="text-[15px] font-semibold">Verify your age</h2>
                      <p className="text-sm text-neutral-500">
                        Enter your birthday to view 18+ content. It&apos;s saved
                        once and can&apos;t be changed later.
                      </p>
                    </div>

                    <label className="mt-4 block">
                      <span className="mb-1.5 block text-xs font-medium text-neutral-500">
                        Birthday
                      </span>
                      <input
                        type="date"
                        value={birthday}
                        onChange={(e) => setBirthday(e.target.value)}
                        max={new Date().toISOString().slice(0, 10)}
                        min="1900-01-01"
                        className="glass-input w-full"
                      />
                    </label>
                    {error && (
                      <p className="mt-3 text-center text-sm text-red-600 dark:text-red-400">{error}</p>
                    )}

                    <div className="mt-5 flex gap-2">
                      <button
                        type="button"
                        onClick={close}
                        disabled={saving}
                        className="flex-1 rounded-xl bg-black/5 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-black/10 disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={submitBirthday}
                        disabled={saving || !birthday}
                        className="flex-1 rounded-xl bg-fuchsia-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-fuchsia-600/30 transition-all hover:bg-fuchsia-500 active:scale-[0.98] disabled:opacity-50"
                      >
                        {saving ? 'Checking…' : 'Verify'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
