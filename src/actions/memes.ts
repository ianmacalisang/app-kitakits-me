'use server'

import type { MemeData } from '@/lib/serialize'

// Unofficial 9GAG JSON endpoint (no official public API exists — this is the
// one open-source clients use). It sits behind Cloudflare, which blocks
// Node's fetch by TLS fingerprint, so the request goes through the Jina AI
// reader — a free relay that fetches with a real browser engine and returns
// the page body. Browsers can't hit 9GAG directly either (CORS), so the
// search stays server-side.
const NINEGAG_SEARCH_URL = 'https://9gag.com/v1/search-posts'
const JINA_READER_URL = 'https://r.jina.ai/'
const SEARCH_TIMEOUT_MS = 15000
const RESULT_LIMIT = 12
const MIN_QUERY = 2

interface NineGagPost {
  id: string
  title?: string
  url?: string
  type?: string
  nsfw?: number
  images?: Record<string, { url?: string } | undefined>
}

const toMeme = (p: NineGagPost): MemeData | null => {
  const url = p.url?.replace(/^http:/, 'https:')
  const imageUrl = p.images?.image700?.url ?? p.images?.image460?.url
  if (!url || !imageUrl) return null
  // Animated memes carry an mp4 alongside the poster image.
  const videoUrl = p.type === 'Animated' ? p.images?.image460sv?.url : undefined
  return { title: (p.title ?? '').slice(0, 160), url, imageUrl, videoUrl }
}

export async function search9gag(query: string): Promise<MemeData[]> {
  const q = query.trim().slice(0, 80)
  if (q.length < MIN_QUERY) return []
  try {
    const target = `${NINEGAG_SEARCH_URL}?query=${encodeURIComponent(q)}&c=${RESULT_LIMIT}`
    const res = await fetch(`${JINA_READER_URL}${target}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      next: { revalidate: 60 },
    })
    if (!res.ok) return []
    // The reader wraps the page — the 9GAG JSON arrives as a string in
    // data.content and needs a second parse.
    const outer = (await res.json()) as { code?: number; data?: { content?: string } }
    if (outer.code !== 200 || !outer.data?.content) return []
    const inner = JSON.parse(outer.data.content) as {
      meta?: { status?: string }
      data?: { posts?: NineGagPost[] }
    }
    // Memes isn't an NSFW surface — drop flagged posts outright.
    return (inner.data?.posts ?? [])
      .filter((p) => p.nsfw !== 1)
      .map(toMeme)
      .filter((m): m is MemeData => m !== null)
  } catch {
    return []
  }
}
