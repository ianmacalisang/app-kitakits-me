'use client'

import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { ReactNode } from 'react'
import { MapContainer, Marker, TileLayer } from 'react-leaflet'

import type { PlaceData } from '@/lib/serialize'

// Open-source map stack: OpenStreetMap tiles. The corner attribution and the
// directions footer are hidden — the card is a static location preview.
const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

// CSS-drawn pin so we don't depend on Leaflet's marker PNG assets, which
// bundlers never resolve correctly.
const pinIcon = L.divIcon({
  className: '',
  html: '<svg viewBox="0 0 24 24" width="30" height="30" fill="#059669" stroke="#fff" stroke-width="1"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3" fill="#fff"/></svg>',
  iconSize: [30, 30],
  iconAnchor: [15, 28],
})

export default function PostPlaceMapInner({
  place,
  overlay,
  bleed = false,
}: {
  place: PlaceData
  overlay?: ReactNode
  bleed?: boolean
}) {
  const lat = place.lat as number
  const lon = place.lon as number

  return (
    <div className={`mt-2 ${bleed ? '-mx-4 w-[calc(100%+2rem)]' : ''}`}>
      <div
        className={`relative overflow-hidden ${
          bleed ? '' : 'rounded-2xl border border-black/5'
        }`}
      >
        <MapContainer
          center={[lat, lon]}
          zoom={15}
          dragging={false}
          touchZoom={false}
          doubleClickZoom={false}
          scrollWheelZoom={false}
          boxZoom={false}
          keyboard={false}
          attributionControl={false}
          className="h-64 w-full"
        >
          <TileLayer url={OSM_TILES} />
          <Marker position={[lat, lon]} icon={pinIcon} />
        </MapContainer>
        {/* Above Leaflet's top/control panes (z-index 1000) so the card
            floats over the map surface. */}
        {overlay && <div className="absolute inset-x-2 bottom-2 z-[1000]">{overlay}</div>}
      </div>
      {/* The address lives in the place card (under the venue name) — it used
          to render here under the map and would now duplicate. */}
    </div>
  )
}
