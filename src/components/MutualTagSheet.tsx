'use client'

import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

import { getChatMutuals } from '@/actions/chat'
import { toast } from '@/lib/events'
import type { MutualHead } from '@/lib/mutuals'
import type { PostTagData } from '@/lib/serialize'
import { MAX_TAGGED_USERS } from '@/lib/tags'

import { Avatar } from './Avatar'
import { CheckIcon, SearchIcon } from './icons'
import { Spinner } from './Spinner'
import { useSheetDragClose } from './useSheetDrag'

const CLOSE_MS = 300
const PAGE = 12
// One fetch covers essentially every roster — hangout pages use the same cap.
const ROSTER_LIMIT = 200

// Multi-select mutual picker for post tagging — bottom sheet on mobile,
// centered dialog on desktop, one layer above the composer/edit sheets that
// open it (they portal at z-40). The roster lazy-loads on first open.
export const MutualTagSheet = memo(function MutualTagSheet({
  open,
  selected,
  onToggleAction,
  onCloseAction,
}: {
  open: boolean
  selected: PostTagData[]
  onToggleAction: (user: MutualHead) => void
  onCloseAction: () => void
}) {
  const [closing, setClosing] = useState(false)
  const [mutuals, setMutuals] = useState<MutualHead[] | null>(null)
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)

  const close = useCallback(() => {
    if (closing) return
    setClosing(true)
    setTimeout(() => {
      onCloseAction()
      setClosing(false)
    }, CLOSE_MS)
  }, [closing, onCloseAction])

  const sheetDrag = useSheetDragClose(close)

  // Lazy-load the mutual roster the first time the sheet opens.
  useEffect(() => {
    if (!open || mutuals !== null) return
    let cancelled = false
    void getChatMutuals(1, ROSTER_LIMIT)
      .then((res) => {
        if (!cancelled) setMutuals(res.items)
      })
      .catch(() => {
        if (!cancelled) setMutuals([])
      })
    return () => {
      cancelled = true
    }
  }, [open, mutuals])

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

  const selectedIds = useMemo(() => new Set(selected.map((u) => u.id)), [selected])

  const q = query.trim().toLowerCase()
  const filtered = (mutuals ?? []).filter(
    (m) =>
      !q || m.name.toLowerCase().includes(q) || m.username.toLowerCase().includes(q),
  )
  const visible = filtered.slice(0, shown)
  const remaining = filtered.length - visible.length

  const toggle = (user: MutualHead) => {
    if (!selectedIds.has(user.id) && selected.length >= MAX_TAGGED_USERS) {
      toast(`You can tag up to ${MAX_TAGGED_USERS} mutuals.`)
      return
    }
    onToggleAction(user)
  }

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
        className={`glass relative flex max-h-[80dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] ${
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
          <h2 className="text-[15px] font-semibold">Tag mutuals</h2>
          <button
            type="button"
            onClick={close}
            className="w-14 text-right text-[15px] font-semibold text-accent-600 transition-colors hover:text-accent-700"
          >
            Done
          </button>
        </div>

        {/* Search */}
        <div className="shrink-0 px-5 pt-3">
          <div className="flex items-center gap-2 rounded-full bg-black/5 px-4 py-2 focus-within:ring-2 focus-within:ring-accent-500/40">
            <SearchIcon className="h-4 w-4 shrink-0 text-neutral-400" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setShown(PAGE)
              }}
              placeholder="Search mutuals…"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-neutral-400"
            />
          </div>
        </div>

        {/* Scrollable mutual list */}
        <div
          data-sheet-scroll
          className="min-h-0 flex-1 overflow-y-auto overscroll-none p-5 pt-3 max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          {mutuals === null ? (
            <div className="flex h-32 items-center justify-center">
              <Spinner />
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              {q ? 'No mutuals match your search.' : 'No mutuals to tag yet.'}
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {visible.map((user) => {
                const picked = selectedIds.has(user.id)
                return (
                  <li key={user.id}>
                    <button
                      type="button"
                      onClick={() => toggle(user)}
                      aria-pressed={picked}
                      className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-black/[0.04]"
                    >
                      <Avatar src={user.avatarUrl} name={user.name} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{user.name}</span>
                        <span className="block truncate text-xs text-neutral-500">
                          @{user.username}
                        </span>
                      </span>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          picked
                            ? 'border-accent-500 bg-accent-500 text-white'
                            : 'border-neutral-300 text-transparent'
                        }`}
                      >
                        <CheckIcon className="h-3 w-3" />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {remaining > 0 && (
            <button
              type="button"
              onClick={() => setShown((s) => s + PAGE)}
              className="mt-2 w-full rounded-xl px-2.5 py-2 text-xs font-semibold text-accent-600 transition-colors hover:bg-accent-500/10"
            >
              Show {Math.min(remaining, PAGE)} more · {remaining} left
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
})
