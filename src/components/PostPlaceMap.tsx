'use client'

import type { ReactNode } from 'react'

import type { PlaceData } from '@/lib/serialize'

// Open-source map stack: OpenStreetMap raster tiles, composited statically —
// the card is a location preview with all interaction disabled, so it skips
// Leaflet entirely. Each tile is a plain lazy <img> absolutely positioned by
// Web Mercator math; off-screen posts cost nothing until scrolled into view.
const ZOOM = 15
const TILE = 256
const osmTile = (x: number, y: number) =>
  `https://tile.openstreetmap.org/${ZOOM}/${x}/${y}.png`

// lat/lon → fractional tile coordinates at the fixed zoom. The fraction is
// the point's sub-tile offset, which is what keeps the pin centered.
const tileCoords = (lat: number, lon: number) => {
  const n = 2 ** ZOOM
  const clamped = Math.min(85.0511, Math.max(-85.0511, lat))
  const rad = (clamped * Math.PI) / 180
  return {
    x: ((lon + 180) / 360) * n,
    y: ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n,
  }
}

// CSS-drawn pin — same svg the Leaflet divIcon carried, anchored so its tip
// sits on the point (30px glyph, tip 28px down).
const Pin = () => (
  <svg
    viewBox="0 0 24 24"
    width={30}
    height={30}
    fill="#059669"
    stroke="#fff"
    strokeWidth={1}
    className="absolute left-1/2 top-1/2 z-10"
    style={{ transform: 'translate(-50%, -28px)' }}
    aria-hidden
  >
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
    <circle cx="12" cy="10" r="3" fill="#fff" />
  </svg>
)

// Thumbnail map for the media check-in chip — the same static-tile math
// shrunk to a small square centered on the pin. Only the tiles covering the
// crop render (usually one or two), with a dot standing in for the pin.
export function PlaceMapThumb({
  place,
  size = 36,
  className = 'rounded-lg ring-1 ring-white/50',
  marker,
}: {
  place: PlaceData
  size?: number
  className?: string
  // Center marker — defaults to a small emerald dot; callers can pass a
  // glyph (e.g. the category icon) drawn directly over the tiles.
  marker?: ReactNode
}) {
  if (place.lat == null || place.lon == null) return null
  const { x: fx, y: fy } = tileCoords(place.lat, place.lon)
  const n = 2 ** ZOOM
  // Tile indices covering [point - size/2, point + size/2] on each axis.
  const span = (f: number) => {
    const a = Math.floor(f - size / 2 / TILE)
    const b = Math.floor(f + size / 2 / TILE)
    const out: number[] = []
    for (let t = a; t <= b; t++) if (t >= 0 && t < n) out.push(t)
    return out
  }
  const xs = span(fx)
  const ys = span(fy)
  return (
    <span
      aria-hidden
      className={`relative block shrink-0 overflow-hidden bg-neutral-300/80 ${className}`}
      style={{ width: size, height: size }}
    >
      {ys.flatMap((y) =>
        xs.map((x) => (
          // eslint-disable-next-line @next/next/no-img-element -- fixed-size OSM tiles, the optimizer would add latency per tile
          <img
            key={`${x}:${y}`}
            src={osmTile(x, y)}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            width={TILE}
            height={TILE}
            className="absolute max-w-none select-none"
            style={{
              left: `calc(50% + ${(x - fx) * TILE}px)`,
              top: `calc(50% + ${(y - fy) * TILE}px)`,
            }}
          />
        )),
      )}
      {marker ? (
        <span className="absolute left-1/2 top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center drop-shadow-[0_0_2px_rgba(255,255,255,0.9)]">
          {marker}
        </span>
      ) : (
        <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-600 ring-1 ring-white" />
      )}
    </span>
  )
}

export function PostPlaceMap({
  place,
  overlay,
  bleed = false,
}: {
  place: PlaceData
  overlay?: ReactNode
  bleed?: boolean
}) {
  if (place.lat == null || place.lon == null) return null
  const { x: fx, y: fy } = tileCoords(place.lat, place.lon)
  const n = 2 ** ZOOM
  // ±3 columns (1792px) comfortably covers the widest feed card; ±1 row
  // (768px) covers the 256px-tall map plus overscan. Out-of-range indices at
  // the mercator edges clamp to the last row of tiles.
  const xs = [-3, -2, -1, 0, 1, 2, 3]
    .map((d) => Math.floor(fx) + d)
    .filter((x) => x >= 0 && x < n)
  const ys = [-1, 0, 1].map((d) => Math.floor(fy) + d).filter((y) => y >= 0 && y < n)

  return (
    <div className={`mt-2 ${bleed ? '-mx-4 w-[calc(100%+2rem)]' : ''}`}>
      <div
        className={`relative h-64 w-full overflow-hidden bg-neutral-200/60 ${
          bleed ? '' : 'rounded-2xl border border-black/5'
        }`}
      >
        {ys.flatMap((y) =>
          xs.map((x) => (
            // eslint-disable-next-line @next/next/no-img-element -- fixed-size OSM tiles, the optimizer would add latency per tile
            <img
              key={`${x}:${y}`}
              src={osmTile(x, y)}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
              width={TILE}
              height={TILE}
              className="absolute max-w-none select-none"
              style={{
                left: `calc(50% + ${(x - fx) * TILE}px)`,
                top: `calc(50% + ${(y - fy) * TILE}px)`,
              }}
            />
          )),
        )}
        <Pin />
        <span className="absolute right-1.5 top-1 z-10 rounded bg-white/70 px-1 text-[9px] text-neutral-500">
          © OpenStreetMap
        </span>
        {overlay && (
          <>
            {/* Bottom scrim — the venue info sits directly on the map, so a
                gradient guarantees readability regardless of tile color. It
                flips with the theme so the tinted chips keep working. */}
            <div
              aria-hidden
              className="absolute inset-x-0 bottom-0 z-10 h-24 bg-gradient-to-t from-white/95 via-white/60 to-transparent dark:from-black/85 dark:via-black/45"
            />
            <div className="absolute inset-x-3 bottom-2 z-10">{overlay}</div>
          </>
        )}
      </div>
      {/* The address lives in the place card (under the venue name) — it used
          to render here under the map and would now duplicate. */}
    </div>
  )
}
