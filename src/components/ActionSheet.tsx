'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { useSheetDragClose } from './useSheetDrag'

const CLOSE_MS = 300

export interface ActionSheetItem {
  key: string
  label: string
  icon?: React.ReactNode
  danger?: boolean
  onSelect: () => void
}

// iOS-style action sheet — bottom sheet of tappable rows, drag-down or
// backdrop to dismiss. Mounted by the parent when the gesture fires and it
// plays its own exit animation before calling onCloseAction.
export function ActionSheet({
  items,
  onCloseAction,
}: {
  items: ActionSheetItem[]
  onCloseAction: () => void
}) {
  const [closing, setClosing] = useState(false)

  const close = useCallback(() => {
    if (closing) return
    setClosing(true)
    setTimeout(onCloseAction, CLOSE_MS)
  }, [closing, onCloseAction])

  const sheetDrag = useSheetDragClose(close)

  // Lock scroll and support Escape while the sheet is up (same pattern as
  // the edit/delete sheets in PostCard).
  useEffect(() => {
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
  }, [close])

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
        role="menu"
        aria-label="Post actions"
        className={`glass relative flex w-full max-w-sm flex-col rounded-t-[28px] pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 sm:rounded-[28px] sm:pb-4 ${
          closing
            ? 'motion-safe:animate-sheet-down sm:motion-safe:animate-dialog-out'
            : 'motion-safe:animate-sheet-up sm:motion-safe:animate-dialog-in'
        }`}
      >
        <div
          data-sheet-handle
          className="mx-auto mb-1 h-1.5 w-10 shrink-0 rounded-full bg-neutral-300/80 sm:hidden"
        />
        <div className="p-1.5">
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              onClick={() => {
                item.onSelect()
                close()
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-[15px] font-medium transition-colors ${
                item.danger ? 'text-red-500 hover:bg-red-500/10' : 'hover:bg-black/5'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}
