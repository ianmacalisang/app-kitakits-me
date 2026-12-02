'use client'

import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'

import { reportPost } from '@/actions/reports'
import { REPORT_REASONS, type ReportReason } from '@/lib/reports'

import { CheckIcon, FlagIcon } from './icons'
import { useSheetDragClose } from './useSheetDrag'
import { useVisualViewportSheet } from './useVisualViewportSheet'

const CLOSE_MS = 300

// Reason-picker bottom sheet behind every "Report post" entry point. Mounted
// by the parent when the entry fires; plays its own exit animation before
// calling onCloseAction (same contract as ActionSheet).
export function ReportPostSheet({
  postId,
  onCloseAction,
}: {
  postId: number
  onCloseAction: () => void
}) {
  const [closing, setClosing] = useState(false)
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [details, setDetails] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [pending, startTransition] = useTransition()

  const close = useCallback(() => {
    if (closing || pending) return
    setClosing(true)
    setTimeout(() => {
      onCloseAction()
      setClosing(false)
    }, CLOSE_MS)
  }, [closing, pending, onCloseAction])

  const sheetDrag = useSheetDragClose(close)

  // Keep the sheet above the software keyboard while the details box is
  // focused (same pattern as the edit sheet in PostCard).
  const overlayRef = useRef<HTMLDivElement>(null)
  useVisualViewportSheet(overlayRef, true)

  // Lock scroll and support Escape while the sheet is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    // overflow:hidden on <body> resets the page's scroll offset on some
    // mobile browsers — pin it back while locked (PostCard pattern).
    const scrollY = window.scrollY
    document.body.style.overflow = 'hidden'
    if (window.scrollY !== scrollY) window.scrollTo(0, scrollY)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      if (window.scrollY !== scrollY) window.scrollTo(0, scrollY)
    }
  }, [close])

  const submit = () => {
    if (!reason || pending) return
    setError(null)
    startTransition(async () => {
      const result = await reportPost(postId, reason, details)
      if (result.error) setError(result.error)
      else setSubmitted(true)
    })
  }

  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-4"
    >
      <div
        className={`absolute inset-0 bg-accent-950/40 backdrop-blur-sm ${
          closing ? 'motion-safe:animate-fade-out' : 'motion-safe:animate-fade-in'
        }`}
        onClick={close}
      />
      <div
        {...sheetDrag}
        role="dialog"
        aria-label="Report post"
        className={`glass relative flex max-h-[85dvh] w-full max-w-sm flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] ${
          closing
            ? 'motion-safe:animate-sheet-down sm:motion-safe:animate-dialog-out'
            : 'motion-safe:animate-sheet-up sm:motion-safe:animate-dialog-in'
        }`}
      >
        <div
          data-sheet-handle
          className="mx-auto mb-1 mt-2 h-1.5 w-10 shrink-0 rounded-full bg-neutral-300/80 sm:hidden"
        />

        {submitted ? (
          <div className="flex flex-col items-center gap-2 p-6 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500">
              <CheckIcon className="h-5 w-5" />
            </span>
            <h2 className="text-[15px] font-semibold">Report submitted</h2>
            <p className="text-sm text-neutral-500">
              Thanks — our team will review this post.
            </p>
            <button
              type="button"
              onClick={close}
              className="mt-4 w-full rounded-xl bg-black/5 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-black/10"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <div
              data-sheet-handle
              className="flex shrink-0 items-center justify-between border-b border-black/5 px-5 pb-3 pt-1 sm:pt-3"
            >
              <button
                type="button"
                onClick={close}
                disabled={pending}
                className="w-14 text-left text-[15px] text-neutral-500 transition-colors hover:text-neutral-800 disabled:opacity-50"
              >
                Cancel
              </button>
              <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                <FlagIcon className="h-4 w-4 text-red-500" />
                Report post
              </h2>
              <span className="w-14" />
            </div>

            <div data-sheet-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-none">
              <div className="p-1.5">
                {REPORT_REASONS.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setReason(r.value)}
                    aria-pressed={reason === r.value}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-[15px] font-medium transition-colors ${
                      reason === r.value ? 'bg-black/5' : 'hover:bg-black/5'
                    }`}
                  >
                    {r.label}
                    {reason === r.value && <CheckIcon className="h-4 w-4 text-accent-600" />}
                  </button>
                ))}
              </div>
              <div className="px-5 pb-2">
                <textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Add details (optional)"
                  className="w-full resize-none rounded-xl border border-black/10 bg-white/60 px-3 py-2.5 text-sm outline-none transition-colors placeholder:text-neutral-400 focus:border-accent-400"
                />
              </div>
            </div>

            {error && <p className="px-6 pb-1 text-center text-sm text-red-600">{error}</p>}

            <div className="flex shrink-0 gap-2 border-t border-black/5 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={submit}
                disabled={!reason || pending}
                className="flex-1 rounded-xl bg-red-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-red-500/30 transition-all hover:bg-red-600 active:scale-[0.98] disabled:opacity-50"
              >
                {pending ? 'Submitting…' : 'Submit report'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
