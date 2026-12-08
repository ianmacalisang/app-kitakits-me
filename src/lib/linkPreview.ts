import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

import { type LinkPreviewData, withScheme } from './links'

// OG scraper for post link cards. Fetches run server-side only — guards below
// keep this from becoming an SSRF proxy: public DNS only, http/https on
// standard ports, redirects re-validated per hop, body capped at 256 KB.
const MAX_REDIRECTS = 3
const MAX_BYTES = 256 * 1024
const FETCH_TIMEOUT_MS = 8000
const USER_AGENT = 'Mozilla/5.0 (compatible; KitakitsBot/1.0; +https://kitakits.me)'

function privateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b, c] = ip.split('.').map(Number)
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && c === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    )
  }
  const lower = ip.toLowerCase()
  // IPv4-mapped IPv6 — check the embedded v4 address.
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return privateIp(mapped[1])
  return (
    lower === '::' ||
    lower === '::1' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe8') ||
    lower.startsWith('fe9') ||
    lower.startsWith('fea') ||
    lower.startsWith('feb')
  )
}

// Parses and validates a candidate URL — returns null for anything that
// isn't a public http(s) page on a standard port.
async function publicUrl(raw: string): Promise<URL | null> {
  let url: URL
  try {
    url = new URL(withScheme(raw))
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password) return null
  const port = url.port || (url.protocol === 'https:' ? '443' : '80')
  if (port !== '80' && port !== '443') return null

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.lan') ||
    host.endsWith('.home') ||
    host.endsWith('.corp')
  ) {
    return null
  }
  if (isIP(host)) return privateIp(host) ? null : url

  // DNS rebinding guard — resolve and reject if any answer is private.
  try {
    const addrs = await lookup(host, { all: true })
    if (addrs.length === 0 || addrs.some((a) => privateIp(a.address))) return null
  } catch {
    return null
  }
  return url
}

async function readCapped(res: Response, max: number): Promise<string> {
  if (!res.body) return res.text()
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      size += value.byteLength
      if (size >= max) break
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
  const buf = new Uint8Array(Math.min(size, max))
  let offset = 0
  for (const chunk of chunks) {
    const slice = chunk.subarray(0, buf.length - offset)
    buf.set(slice, offset)
    offset += slice.byteLength
    if (offset >= buf.length) break
  }
  return new TextDecoder().decode(buf)
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, body: string) => {
    if (body[0] === '#') {
      const code =
        body[1] === 'x' || body[1] === 'X'
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : entity
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? entity
  })
}

const attr = (tag: string, name: string): string | undefined =>
  tag.match(new RegExp(`${name}=["']([^"']*)["']`, 'i'))?.[1]

const clean = (value: string | undefined, max: number): string | undefined => {
  if (!value) return undefined
  const text = decodeEntities(value).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
  if (!text) return undefined
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

// Pulls OG/Twitter meta plus <title>/description fallbacks out of the HTML.
function parsePreview(html: string, finalUrl: string): LinkPreviewData {
  const meta = new Map<string, string>()
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const key = (attr(tag, 'property') ?? attr(tag, 'name'))?.toLowerCase()
    const content = attr(tag, 'content')
    if (key && content && !meta.has(key)) meta.set(key, content)
  }

  const title =
    clean(meta.get('og:title'), 200) ??
    clean(meta.get('twitter:title'), 200) ??
    clean(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1], 200)
  const description =
    clean(meta.get('og:description'), 300) ??
    clean(meta.get('twitter:description'), 300) ??
    clean(meta.get('description'), 300)
  const siteName =
    clean(meta.get('og:site_name'), 80) ??
    clean(meta.get('application-name'), 80) ??
    new URL(finalUrl).hostname.replace(/^www\./, '')

  let image: string | undefined
  const rawImage = meta.get('og:image') ?? meta.get('twitter:image')
  if (rawImage) {
    try {
      const resolved = new URL(decodeEntities(rawImage.trim()), finalUrl)
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        image = resolved.href
      }
    } catch {
      // Relative/invalid og:image — drop it.
    }
  }

  return { url: finalUrl, title, description, image, siteName }
}

// Fetches a page and returns its preview card data — null when the URL isn't
// a public page, the fetch fails, or the response isn't HTML.
export async function scrapeLinkPreview(raw: string): Promise<LinkPreviewData | null> {
  let current = await publicUrl(raw)
  if (!current) return null

  let res: Response | null = null
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    try {
      res = await fetch(current, {
        redirect: 'manual',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*' },
      })
    } catch {
      return null
    }
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location')
      void res.body?.cancel().catch(() => {})
      if (!location) return null
      // Re-validate every hop — a redirect to an internal host must fail.
      current = await publicUrl(new URL(location, current).href)
      if (!current) return null
      continue
    }
    break
  }
  if (!res || !res.ok) {
    void res?.body?.cancel().catch(() => {})
    return null
  }

  const type = res.headers.get('content-type') ?? ''
  if (type && !type.includes('text/html')) {
    void res.body?.cancel().catch(() => {})
    return null
  }

  try {
    return parsePreview(await readCapped(res, MAX_BYTES), current.href)
  } catch {
    return null
  }
}

// Spotify tints each embed card from the album art and ships the color in the
// embed HTML as `background-base:rgba(r, g, b, a)`. Painting the iframe this
// color fills the card's transparent rounded corners — the one way to square
// them off, since the cross-origin card can't be styled directly.
export async function scrapeSpotifyCardColor(raw: string): Promise<string | null> {
  const url = await publicUrl(raw)
  if (!url || url.hostname !== 'open.spotify.com') return null
  let res: Response
  try {
    res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*' },
    })
  } catch {
    return null
  }
  if (!res.ok) {
    void res.body?.cancel().catch(() => {})
    return null
  }
  try {
    const m = (await readCapped(res, MAX_BYTES)).match(
      /background-base:\s*rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/,
    )
    return m ? `rgb(${m[1]}, ${m[2]}, ${m[3]})` : null
  } catch {
    return null
  }
}
