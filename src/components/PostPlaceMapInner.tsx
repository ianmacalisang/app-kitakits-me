'use client'

import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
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

export default function PostPlaceMapInner({ place }: { place: PlaceData }) {
  const lat = place.lat as number
  const lon = place.lon as number

  return (
    <div className="mt-2">
      <div className="overflow-hidden rounded-2xl border border-black/5">
        <MapContainer
          center={[lat, lon]}
          zoom={15}
          scrollWheelZoom={false}
          attributionControl={false}
          className="h-44 w-full"
        >
          <TileLayer url={OSM_TILES} />
          <Marker position={[lat, lon]} icon={pinIcon} />
        </MapContainer>
      </div>
      {place.label && (
        <p className="mt-1.5 truncate text-xs text-neutral-500">{place.label}</p>
      )}
    </div>
  )
}
