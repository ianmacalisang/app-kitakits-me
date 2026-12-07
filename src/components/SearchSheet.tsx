'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { useSheetDragClose } from './useSheetDrag'

const CLOSE_MS = 300

// Popup sheet hosting the composer's search specialties (song/meme/place) —
// bottom sheet on mobile, centered dialog on desktop, one layer above the
// composer/edit sheets that open it (they portal at z-40). Children may be a
// function receiving `close` so picking a result can animate the sheet away.
export function SearchSheet({
  open,
  title,
  onCloseAction,
  children,
}: {
  open: boolean
  title: string
  onCloseAction: () => void
  children: ReactNode | ((close: () => void) => ReactNode)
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

  // Escape closes only this sheet — capture phase + stopPropagation keeps the
  // parent composer's own Escape handler from firing underneath it.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [open, close])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center max-sm:pt-[env(safe-area-inset-top)] sm:items-center sm:p-4">
      <div
        className={`absolute inset-0 bg-accent-950/40 backdrop-blur-sm ${
          closing ? 'motion-safe:animate-fade-out' : 'motion-safe:animate-fade-in'
        }`}
        onClick={close}
      />
      <div
        {...sheetDrag}
        className={`glass relative flex max-h-[70dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] ${
          closing
            ? 'motion-safe:animate-sheet-down sm:motion-safe:animate-dialog-out'
            : 'motion-safe:animate-sheet-up sm:motion-safe:animate-dialog-in'
        }`}
      >
        {/* iOS sheet drag handle (mobile) */}
        <div
          data-sheet-handle
          className="mx-auto mb-1 mt-2 h-1.5 w-10 shrink-0 rounded-full bg-neutral-300/80 sm:hidden"
        />

        {/* Header: Cancel / title / Done */}
        <div
          data-sheet-handle
          className="flex shrink-0 items-center justify-between border-b border-black/5 px-5 pb-3 pt-1 sm:pt-3"
        >
          <button
            type="button"
            onClick={close}
            className="w-14 text-left text-[15px] text-neutral-500 transition-colors hover:text-neutral-800"
          >
            Cancel
          </button>
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <button
            type="button"
            onClick={close}
            className="w-14 text-right text-[15px] font-semibold text-accent-600 transition-colors hover:text-accent-700"
          >
            Done
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          {typeof children === 'function' ? children(close) : children}
        </div>
      </div>
    </div>,
    document.body,
  )
}
