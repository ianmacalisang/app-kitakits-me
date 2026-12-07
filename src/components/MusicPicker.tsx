'use client'

import { useEffect, useRef, useState } from 'react'

import { searchMusic } from '@/actions/music'
import { toCdnUrl } from '@/lib/cdn'
import type { TrackData } from '@/lib/serialize'

import { BlurImage } from './BlurImage'
import { MusicIcon, SearchIcon, XIcon } from './icons'
import { SearchSheet } from './SearchSheet'
import { Spinner } from './Spinner'

const SEARCH_DEBOUNCE_MS = 300
const MIN_QUERY = 2

// Deezer track search for Tugtugan posts — debounced server-side search,
// list of cover+title+artist rows, and picking one attaches it to the post.
export function MusicPicker({
  value,
  onChangeAction,
  label = 'Song',
  accentClass = 'text-neutral-400',
  inSheet = false,
}: {
  value: TrackData | null
  onChangeAction: (track: TrackData | null) => void
  label?: string
  // Dropdown accent — the caller passes the active category's tint so the
  // results list matches the composer's card.
  accentClass?: string
  // Sheet mode — the input moves into a popup sheet; the field itself just
  // shows a trigger button so the composer stays compact.
  inSheet?: boolean
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<TrackData[]>([])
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
        const found = await searchMusic(text)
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

  const pick = (track: TrackData) => {
    onChangeAction(track)
    setQuery('')
    setResults([])
    setOpen(false)
  }

  return (
    <div ref={wrapRef}>
      <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-400">{label}</p>

      {value && (
        <div className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-black/10 bg-white/70 p-2">
          <BlurImage
            src={toCdnUrl(value.coverUrl) ?? value.coverUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="h-10 w-10 shrink-0 rounded-lg object-cover"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{value.title}</span>
            <span className="block truncate text-xs text-neutral-500">{value.artist}</span>
          </span>
          <button
            type="button"
            onClick={() => onChangeAction(null)}
            aria-label="Remove song"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-neutral-400 transition-colors hover:text-neutral-700"
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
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
            {value ? 'Change song…' : 'Anong kanta? Search…'}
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
                      placeholder="Anong kanta? Search…"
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
                    <ul className="flex flex-col gap-1">
                      {results.map((t) => (
                        <li key={t.trackId}>
                          <button
                            type="button"
                            onClick={() => {
                              pick(t)
                              closeSheet()
                            }}
                            className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-black/[0.04]"
                          >
                            <BlurImage
                              src={toCdnUrl(t.coverUrl) ?? t.coverUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded-md object-cover"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">{t.title}</span>
                              <span className="block truncate text-xs text-neutral-500">
                                {t.artist}
                              </span>
                            </span>
                            <MusicIcon className={`h-3.5 w-3.5 shrink-0 ${accentClass}`} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : searching ? (
                    <div className="flex h-24 items-center justify-center">
                      <Spinner />
                    </div>
                  ) : query.trim().length >= MIN_QUERY ? (
                    <p className="flex items-center gap-2 px-3 py-2.5 text-sm text-neutral-500">
                      <MusicIcon className={`h-4 w-4 shrink-0 ${accentClass}`} />
                      No songs found
                    </p>
                  ) : (
                    <p className="py-8 text-center text-sm text-neutral-400">
                      Type at least {MIN_QUERY} letters to search for a song.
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
            placeholder="Anong kanta? Search…"
            maxLength={80}
            className="w-full rounded-xl border border-black/10 bg-white/80 py-2 pl-9 pr-9 text-base outline-none transition-all placeholder:text-neutral-400 focus:border-accent-400 focus:bg-white/90 focus:ring-4 focus:ring-accent-500/10 sm:text-sm"
          />
          {searching && (
            <span className="absolute right-3 top-1/2 -translate-y-1/2">
              <Spinner className="h-3.5 w-3.5 text-neutral-400" />
            </span>
          )}

        {/* Results overlay the card instead of growing it — an inline list
            would stretch the sheet and scroll the composer. */}
        {open && results.length > 0 && (
          <div className="glass-pop absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-2xl p-1.5 motion-safe:animate-menu-pop">
            {results.map((t) => (
              <button
                key={t.trackId}
                type="button"
                onClick={() => pick(t)}
                className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-white/70"
              >
                <BlurImage
                  src={toCdnUrl(t.coverUrl) ?? t.coverUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 shrink-0 rounded-md object-cover"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{t.title}</span>
                  <span className="block truncate text-xs text-neutral-500">{t.artist}</span>
                </span>
                <MusicIcon className={`h-3.5 w-3.5 shrink-0 ${accentClass}`} />
              </button>
            ))}
          </div>
        )}
        {open && !searching && results.length === 0 && query.trim().length >= MIN_QUERY && (
          <div className="glass-pop absolute left-0 right-0 top-full z-20 mt-1 rounded-2xl p-1.5 motion-safe:animate-menu-pop">
            <p className="flex items-center gap-2 px-3 py-2.5 text-sm text-neutral-500">
              <MusicIcon className={`h-4 w-4 shrink-0 ${accentClass}`} />
              No songs found
            </p>
          </div>
        )}
        </div>
      )}
    </div>
  )
}
