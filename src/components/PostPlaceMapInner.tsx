'use client'

import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useState } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet'

import type { PlaceData } from '@/lib/serialize'

import { ExternalLink } from './ExternalLink'
import { MapPinIcon } from './icons'
import { Spinner } from './Spinner'

// Open-source map stack: OpenStreetMap tiles (attribution is required and
// rendered by the map itself) and the OSRM demo router for directions.
const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const OSRM_ROUTE = 'https://router.project-osrm.org/route/v1/driving'

const osmDirectionsUrl = (lat: number, lon: number) =>
  `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=;${lat},${lon}`

// CSS-drawn pin so we don't depend on Leaflet's marker PNG assets, which
// bundlers never resolve correctly.
const pinIcon = L.divIcon({
  className: '',
  html: '<svg viewBox="0 0 24 24" width="30" height="30" fill="#059669" stroke="#fff" stroke-width="1"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3" fill="#fff"/></svg>',
  iconSize: [30, 30],
  iconAnchor: [15, 28],
})

interface Route {
  points: [number, number][]
  km: number
  mins: number
}

// Re-frames the map when a route appears so both ends stay visible.
function FitBounds({ route }: { route: Route | null }) {
  const map = useMap()
  useEffect(() => {
    if (route && route.points.length > 0) {
      map.fitBounds(route.points, { padding: [28, 28] })
    }
  }, [map, route])
  return null
}

export default function PostPlaceMapInner({ place }: { place: PlaceData }) {
  const [route, setRoute] = useState<Route | null>(null)
  const [locating, setLocating] = useState(false)
  const [routeError, setRouteError] = useState<string | null>(null)

  const lat = place.lat as number
  const lon = place.lon as number

  const openExternal = () => window.open(osmDirectionsUrl(lat, lon), '_blank', 'noopener')

  // Browser geolocation → OSRM driving route drawn on the map. Denied
  // permission or no route falls back to OSM's own directions page, which
  // lets the reader pick a start point.
  const getDirections = () => {
    setRouteError(null)
    if (!('geolocation' in navigator)) {
      openExternal()
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords
        try {
          const res = await fetch(
            `${OSRM_ROUTE}/${longitude},${latitude};${lon},${lat}?overview=full&geometries=geojson`,
          )
          const json = (await res.json()) as {
            routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[]
          }
          const r = json.routes?.[0]
          if (!r || r.geometry.coordinates.length === 0) throw new Error('no route')
          setRoute({
            points: r.geometry.coordinates.map(([rlon, rlat]) => [rlat, rlon]),
            km: r.distance / 1000,
            mins: Math.max(1, Math.round(r.duration / 60)),
          })
        } catch {
          setRouteError("Couldn't get directions — try opening them in OpenStreetMap.")
        } finally {
          setLocating(false)
        }
      },
      () => {
        setLocating(false)
        openExternal()
      },
      { timeout: 10_000 },
    )
  }

  return (
    <div className="mt-2">
      <div className="overflow-hidden rounded-2xl border border-black/5">
        <MapContainer
          center={[lat, lon]}
          zoom={15}
          scrollWheelZoom={false}
          className="h-44 w-full"
        >
          <TileLayer url={OSM_TILES} attribution={OSM_ATTRIBUTION} />
          <Marker position={[lat, lon]} icon={pinIcon} />
          {route && <Polyline positions={route.points} color="#059669" weight={4} opacity={0.8} />}
          <FitBounds route={route} />
        </MapContainer>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs text-neutral-500">
          {route ? `≈${route.km.toFixed(1)} km · ${route.mins} min drive` : (place.label ?? '')}
        </p>
        <button
          type="button"
          onClick={getDirections}
          disabled={locating}
          className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-600/10 px-2.5 py-1 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-600/20 active:scale-95 disabled:opacity-60"
        >
          {locating ? <Spinner className="h-3 w-3" /> : <MapPinIcon className="h-3 w-3" />}
          {locating ? 'Locating…' : 'Get directions'}
        </button>
      </div>
      {routeError && (
        <p className="mt-1 text-xs text-red-600">
          {routeError}{' '}
          <ExternalLink href={osmDirectionsUrl(lat, lon)} className="font-medium underline">
            Open directions
          </ExternalLink>
        </p>
      )}
    </div>
  )
}
