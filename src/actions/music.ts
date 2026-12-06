'use server'

import type { TrackData } from '@/lib/serialize'

// Deezer public API — free, keyless, CORS-free; covers the OPM catalog well
// (the no-key alternatives don't). Kept server-side to normalize errors and
// stay consistent with the other specialty searches.
const DEEZER_API = 'https://api.deezer.com'
const SEARCH_TIMEOUT_MS = 8000
const RESULT_LIMIT = 10
const MIN_QUERY = 2

interface DeezerTrack {
  id: number
  title?: string
  preview?: string
  link?: string
  artist?: { name?: string }
  album?: { cover_medium?: string; cover_big?: string }
}

const toTrack = (t: DeezerTrack): TrackData | null => {
  const url = t.link
  const coverUrl = t.album?.cover_medium ?? t.album?.cover_big
  if (!t.id || !url || !coverUrl) return null
  return {
    trackId: t.id,
    title: (t.title ?? '').slice(0, 160),
    artist: (t.artist?.name ?? '').slice(0, 160),
    url,
    coverUrl,
  }
}

export async function searchMusic(query: string): Promise<TrackData[]> {
  const q = query.trim().slice(0, 80)
  if (q.length < MIN_QUERY) return []
  try {
    const res = await fetch(
      `${DEEZER_API}/search?q=${encodeURIComponent(q)}&limit=${RESULT_LIMIT}`,
      { signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS), next: { revalidate: 60 } },
    )
    if (!res.ok) return []
    const json = (await res.json()) as { data?: DeezerTrack[] }
    return (json.data ?? []).map(toTrack).filter((t): t is TrackData => t !== null)
  } catch {
    return []
  }
}

// Deezer signs preview mp3s with a short (~13min) expiry, so the post stores
// only the track id — the card calls this lazily when someone hits play.
export async function trackPreviewUrl(trackId: number): Promise<string | null> {
  if (!Number.isFinite(trackId) || trackId <= 0) return null
  try {
    const res = await fetch(`${DEEZER_API}/track/${trackId}`, {
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      next: { revalidate: 300 },
    })
    if (!res.ok) return null
    const json = (await res.json()) as { preview?: string }
    return json.preview ?? null
  } catch {
    return null
  }
}
