'use client'

import { useEffect, useRef, useState } from 'react'

import { search9gag } from '@/actions/memes'
import { toCdnUrl } from '@/lib/cdn'
import type { MemeData } from '@/lib/serialize'

import { BlurImage } from './BlurImage'
import { PlayIcon, SearchIcon, XIcon } from './icons'
import { SearchSheet } from './SearchSheet'
import { Spinner } from './Spinner'

const SEARCH_DEBOUNCE_MS = 300
const MIN_QUERY = 2

// 9GAG meme search for Memes posts — debounced server-side search, thumbnails
// in a grid, and picking one attaches it to the post. Animated memes carry an
// mp4 and get a play badge.
export function MemePicker({
  value,
  onChangeAction,
  label = 'Meme',
  accentClass = 'text-neutral-400',
  inSheet = false,
}: {
  value: MemeData | null
  onChangeAction: (meme: MemeData | null) => void
  label?: string
  // Dropdown accent — the caller passes the active category's tint so the
  // results list matches the composer's card.
  accentClass?: string
  // Sheet mode — the input moves into a popup sheet; the field itself just
  // shows a trigger button so the composer stays compact.
  inSheet?: boolean
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<MemeData[]>([])
  const [searching, setSearching] = useState(false)
  const [open, setOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  // Server actions can't be aborted — discard stale responses by generation.
  const generation = useRef(0)

  useEffect(() => {
    const text = query.trim()
    const gen = ++generation.current
    const timer = setTimeout(async () => {
      if (text.length < MIN_QUERY) {
        setResults([])
        setSearching(false)
        return
      }
      setSearching(true)
      try {
        const found = await search9gag(text)
        if (generation.current === gen) {
          setResults(found)
          setOpen(true)
        }
      } finally {
        if (generation.current === gen) setSearching(false)
      }
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const pick = (meme: MemeData) => {
    onChangeAction(meme)
    setQuery('')
    setResults([])
    setOpen(false)
  }

  return (
    <div ref={wrapRef}>
      <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-400">{label}</p>

      {value && (
        <div className="relative mt-1.5 overflow-hidden rounded-xl border border-black/10 bg-neutral-950">
          <BlurImage
            src={toCdnUrl(value.imageUrl) ?? value.imageUrl}
            alt={value.title || 'Meme'}
            referrerPolicy="no-referrer"
            className="max-h-64 w-full object-contain"
          />
          <button
            type="button"
            onClick={() => onChangeAction(null)}
            aria-label="Remove meme"
            className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80"
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
          <p className="bg-black/40 px-3 py-1.5 text-xs text-white/90">
            {value.title || 'Meme'}
          </p>
        </div>
      )}

      {inSheet ? (
        <>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="relative mt-1.5 flex w-full items-center rounded-xl border border-black/10 bg-white/80 py-2 pl-9 pr-3 text-left text-base text-neutral-400 transition-colors hover:bg-white/90 sm:text-sm"
          >
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
            {value ? 'Change meme…' : 'Search memes…'}
          </button>
          <SearchSheet open={sheetOpen} title={label} onCloseAction={() => setSheetOpen(false)}>
            {(closeSheet) => (
              <>
                <div className="shrink-0 px-4 pt-3 sm:px-5">
                  <div className="relative">
                    <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="search"
                      enterKeyHint="search"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoFocus
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value)
                        setSearching(e.target.value.trim().length >= MIN_QUERY)
                      }}
                      placeholder="Search memes…"
                      maxLength={80}
                      className="w-full rounded-xl border border-black/10 bg-white/80 py-2 pl-9 pr-9 text-base outline-none transition-all placeholder:text-neutral-400 focus:border-accent-400 focus:bg-white/90 focus:ring-4 focus:ring-accent-500/10 sm:text-sm"
                    />
                    {searching && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2">
                        <Spinner className="h-3.5 w-3.5 text-neutral-400" />
                      </span>
                    )}
                  </div>
                </div>
                <div
                  data-sheet-scroll
                  className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-none px-4 pb-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5"
                >
                  {results.length > 0 ? (
                    <div className="grid grid-cols-3 gap-1.5">
                      {results.map((m) => (
                        <button
                          key={m.url}
                          type="button"
                          onClick={() => {
                            pick(m)
                            closeSheet()
                          }}
                          title={m.title || 'Meme'}
                          className="relative overflow-hidden rounded-lg border border-black/5 bg-neutral-100 transition-transform active:scale-95"
                        >
                          <BlurImage
                            src={toCdnUrl(m.imageUrl) ?? m.imageUrl}
                            alt={m.title || 'Meme'}
                            referrerPolicy="no-referrer"
                            className="aspect-square w-full object-cover"
                          />
                          {m.videoUrl && (
                            <PlayIcon className="absolute bottom-1.5 right-1.5 h-4 w-4 text-white drop-shadow" />
                          )}
                        </button>
                      ))}
                    </div>
                  ) : searching ? (
                    <div className="flex h-24 items-center justify-center">
                      <Spinner />
                    </div>
                  ) : query.trim().length >= MIN_QUERY ? (
                    <p className="flex items-center gap-2 px-3 py-2.5 text-sm text-neutral-500">
                      <SearchIcon className={`h-4 w-4 shrink-0 ${accentClass}`} />
                      No memes found
                    </p>
                  ) : (
                    <p className="py-8 text-center text-sm text-neutral-400">
                      Type at least {MIN_QUERY} letters to search for a meme.
                    </p>
                  )}
                </div>
              </>
            )}
          </SearchSheet>
        </>
      ) : (
        <div className="relative mt-1.5">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            enterKeyHint="search"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSearching(e.target.value.trim().length >= MIN_QUERY)
            }}
            onFocus={() => results.length > 0 && setOpen(true)}
            placeholder="Search memes…"
            maxLength={80}
            className="w-full rounded-xl border border-black/10 bg-white/80 py-2 pl-9 pr-9 text-base outline-none transition-all placeholder:text-neutral-400 focus:border-accent-400 focus:bg-white/90 focus:ring-4 focus:ring-accent-500/10 sm:text-sm"
          />
          {searching && (
            <span className="absolute right-3 top-1/2 -translate-y-1/2">
              <Spinner className="h-3.5 w-3.5 text-neutral-400" />
            </span>
          )}

          {/* Results overlay the card instead of growing it — an inline grid
              would stretch the sheet and scroll the composer. */}
          {open && results.length > 0 && (
            <div className="glass-pop absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-2xl p-1.5 motion-safe:animate-menu-pop">
              <div className="grid grid-cols-3 gap-1.5">
                {results.map((m) => (
                  <button
                    key={m.url}
                    type="button"
                    onClick={() => pick(m)}
                    title={m.title || 'Meme'}
                    className="relative overflow-hidden rounded-lg border border-black/5 bg-neutral-100 transition-transform active:scale-95"
                  >
                    <BlurImage
                      src={toCdnUrl(m.imageUrl) ?? m.imageUrl}
                      alt={m.title || 'Meme'}
                      referrerPolicy="no-referrer"
                      className="aspect-square w-full object-cover"
                    />
                    {m.videoUrl && (
                      <PlayIcon className="absolute bottom-1.5 right-1.5 h-4 w-4 text-white drop-shadow" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
          {open && !searching && results.length === 0 && query.trim().length >= MIN_QUERY && (
            <div className="glass-pop absolute left-0 right-0 top-full z-20 mt-1 rounded-2xl p-1.5 motion-safe:animate-menu-pop">
              <p className="flex items-center gap-2 px-3 py-2.5 text-sm text-neutral-500">
                <SearchIcon className={`h-4 w-4 shrink-0 ${accentClass}`} />
                No memes found
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
