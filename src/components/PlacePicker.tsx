'use client'

import { useEffect, useRef, useState } from 'react'

import type { PlaceData } from '@/lib/serialize'

import { MapPinIcon, XIcon } from './icons'
import { SearchSheet } from './SearchSheet'
import { Spinner } from './Spinner'

// Photon — the hosted Komoot instance of the open-source OSM geocoder. The
// lat/lon params bias results toward the Philippines, and bbox hard-limits
// hits to PH bounds (lon_min,lat_min,lon_max,lat_max).
const PHOTON_URL = 'https://photon.komoot.io/api/'
const PH_BBOX = '116.9,4.5,126.7,21.2'
const SEARCH_DEBOUNCE_MS = 300
const MIN_QUERY = 3

interface PhotonFeature {
  properties: {
    name?: string
    osm_value?: string
    street?: string
    housenumber?: string
    city?: string
    district?: string
    state?: string
    country?: string
  }
  geometry: { coordinates: [number, number] }
}

const featureLabel = (p: PhotonFeature['properties']) =>
  [
    [p.street, p.housenumber].filter(Boolean).join(' '),
    p.city ?? p.district ?? p.state,
    p.country,
  ]
    .filter(Boolean)
    .join(', ')

// Geo-tagged place input for Food trip/Gala posts — typing searches Photon;
// picking a result attaches coordinates so the card can render the
// directions map. Plain text with no pick still saves (text-only place).
export function PlacePicker({
  value,
  onChangeAction,
  placeholder = 'Saan? Search a place…',
  label = 'Place',
  osmTags,
  accentClass = 'text-emerald-600',
  inSheet = false,
}: {
  value: PlaceData | null
  onChangeAction: (place: PlaceData | null) => void
  placeholder?: string
  label?: string
  // Photon `osm_tag` filters — each is OR'd, e.g. Food trip limits hits to
  // restaurants/cafes instead of any place.
  osmTags?: readonly string[]
  // Dropdown accent — the caller passes the active category's tint so the
  // results list matches the composer's card.
  accentClass?: string
  // Sheet mode — the input moves into a popup sheet; the field itself just
  // shows a trigger button so the composer stays compact.
  inSheet?: boolean
}) {
  const [results, setResults] = useState<PhotonFeature[]>([])
  const [searching, setSearching] = useState(false)
  const [open, setOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const query = value?.name ?? ''
  const pinned = value?.lat != null && value?.lon != null

  // Debounced lookup — a confirmed pick (coords present) doesn't re-search
  // until the author edits the name again, which clears the coords.
  useEffect(() => {
    const text = query.trim()
    const timer = setTimeout(async () => {
      if (text.length < MIN_QUERY || pinned) {
        setResults([])
        setSearching(false)
        return
      }
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      setSearching(true)
      const tagParams = (osmTags ?? [])
        .map((t) => `&osm_tag=${encodeURIComponent(t)}`)
        .join('')
      try {
        const res = await fetch(
          `${PHOTON_URL}?q=${encodeURIComponent(text)}&limit=5&lat=12.8&lon=121.7&bbox=${PH_BBOX}${tagParams}`,
          { signal: ctrl.signal },
        )
        if (!res.ok) return
        const json = (await res.json()) as { features?: PhotonFeature[] }
        setResults((json.features ?? []).filter((f) => f.properties.name))
        setOpen(true)
      } catch {
        // Aborted or offline — keep whatever results we had.
      } finally {
        // A superseded request (its controller was replaced by a newer
        // keystroke) must not hide the spinner for the in-flight search.
        if (abortRef.current === ctrl) setSearching(false)
      }
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [query, pinned, osmTags])

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const pick = (f: PhotonFeature) => {
    const [lon, lat] = f.geometry.coordinates
    onChangeAction({
      name: f.properties.name ?? query,
      label: featureLabel(f.properties) || undefined,
      type: f.properties.osm_value || undefined,
      lat,
      lon,
    })
    setResults([])
    setOpen(false)
  }

  return (
    <div ref={wrapRef}>
      <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-400">{label}</p>
      {inSheet ? (
        <>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="relative mt-1.5 flex w-full items-center rounded-xl border border-black/10 bg-white/80 py-2 pl-9 pr-3 text-left text-base transition-colors hover:bg-white/90 sm:text-sm"
          >
            <MapPinIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <span className={`truncate ${value?.name ? 'text-neutral-800' : 'text-neutral-400'}`}>
              {value?.name || placeholder}
            </span>
          </button>
          <SearchSheet open={sheetOpen} title={label} onCloseAction={() => setSheetOpen(false)}>
            {(closeSheet) => (
              <>
                <div className="shrink-0 px-4 pt-3 sm:px-5">
                  <div className="relative">
                    <MapPinIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="search"
                      enterKeyHint="search"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoFocus
                      value={query}
                      onChange={(e) => {
                        const text = e.target.value
                        onChangeAction(text ? { name: text } : null)
                        setSearching(text.trim().length >= MIN_QUERY)
                      }}
                      placeholder={placeholder}
                      maxLength={160}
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
                      {results.map((f, i) => (
                        <li key={`${f.properties.name}-${i}`}>
                          <button
                            type="button"
                            onClick={() => {
                              pick(f)
                              closeSheet()
                            }}
                            className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-black/[0.04]"
                          >
                            <MapPinIcon className={`mt-0.5 h-4 w-4 shrink-0 ${accentClass}`} />
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium">
                                {f.properties.name}
                              </span>
                              <span className="block truncate text-xs text-neutral-500">
                                {featureLabel(f.properties)}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : searching ? (
                    <div className="flex h-24 items-center justify-center">
                      <Spinner />
                    </div>
                  ) : query.trim().length >= MIN_QUERY && !pinned ? (
                    <p className="flex items-center gap-2 px-3 py-2.5 text-sm text-neutral-500">
                      <MapPinIcon className={`h-4 w-4 shrink-0 ${accentClass}`} />
                      No places found
                    </p>
                  ) : (
                    <p className="py-8 text-center text-sm text-neutral-400">
                      Type at least {MIN_QUERY} letters to search places — or just keep the
                      name as text.
                    </p>
                  )}
                </div>
              </>
            )}
          </SearchSheet>
        </>
      ) : (
        <div className="relative mt-1.5">
          <MapPinIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            enterKeyHint="search"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              const text = e.target.value
              onChangeAction(text ? { name: text } : null)
              setSearching(text.trim().length >= MIN_QUERY)
            }}
            onFocus={() => results.length > 0 && setOpen(true)}
            placeholder={placeholder}
            maxLength={160}
            className="w-full rounded-xl border border-black/10 bg-white/80 py-2 pl-9 pr-9 text-base outline-none transition-all placeholder:text-neutral-400 focus:border-accent-400 focus:bg-white/90 focus:ring-4 focus:ring-accent-500/10 sm:text-sm"
          />
        {searching ? (
          <span className="absolute right-3 top-1/2 -translate-y-1/2">
            <Spinner className="h-3.5 w-3.5 text-neutral-400" />
          </span>
        ) : (
          query && (
            <button
              type="button"
              onClick={() => {
                onChangeAction(null)
                setResults([])
              }}
              aria-label="Clear place"
              className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-neutral-400 transition-colors hover:text-neutral-700"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          )
        )}

        {open && results.length > 0 && (
          <div className="glass-pop absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-2xl p-1.5 motion-safe:animate-menu-pop">
            {results.map((f, i) => (
              <button
                key={`${f.properties.name}-${i}`}
                type="button"
                onClick={() => pick(f)}
                className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/70"
              >
                <MapPinIcon className={`mt-0.5 h-4 w-4 shrink-0 ${accentClass}`} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {f.properties.name}
                  </span>
                  <span className="block truncate text-xs text-neutral-500">
                    {featureLabel(f.properties)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
        {open && !searching && !pinned && results.length === 0 && query.trim().length >= MIN_QUERY && (
          <div className="glass-pop absolute left-0 right-0 top-full z-20 mt-1 rounded-2xl p-1.5 motion-safe:animate-menu-pop">
            <p className="flex items-center gap-2 px-3 py-2.5 text-sm text-neutral-500">
              <MapPinIcon className={`h-4 w-4 shrink-0 ${accentClass}`} />
              No places found
            </p>
          </div>
        )}
        </div>
      )}

      {pinned && (
        <p className="mt-1 flex items-center gap-1 text-xs text-emerald-700">
          <MapPinIcon className="h-3 w-3" />
          Pinned on the map{value?.label ? ` — ${value.label}` : ''}
        </p>
      )}
    </div>
  )
}
