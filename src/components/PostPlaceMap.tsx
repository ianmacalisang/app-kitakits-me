'use client'

import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'

import type { PlaceData } from '@/lib/serialize'

// Leaflet must never touch the server — the real map lives in the
// dynamically imported inner component.
const Inner = dynamic(() => import('./PostPlaceMapInner'), {
  ssr: false,
  loading: () => (
    <div className="h-44 w-full animate-pulse rounded-2xl border border-black/5 bg-neutral-200/60" />
  ),
})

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
  return <Inner place={place} overlay={overlay} bleed={bleed} />
}
