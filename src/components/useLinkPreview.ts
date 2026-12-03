import { useEffect, useMemo, useState } from 'react'

import { fetchLinkPreview } from '@/actions/links'
import { type EmbedInfo, getEmbed } from '@/lib/embed'
import { type LinkPreviewData, firstUrl } from '@/lib/links'

const DEBOUNCE_MS = 500

export interface ComposerLink {
  url: string | null
  embed: EmbedInfo | null
  preview: LinkPreviewData | null
  loading: boolean
  dismissed: boolean
  dismiss: () => void
}

// Watches composer text for a URL and resolves what the post would attach:
// whitelisted providers resolve synchronously to an iframe embed, other URLs
// are debounce-scraped server-side for their OG card. `initial` seeds the
// edit form's existing card so it doesn't flicker a rescan.
export function useLinkPreview(
  content: string,
  initial?: LinkPreviewData | null,
): ComposerLink {
  const url = useMemo(() => firstUrl(content), [content])
  const embed = useMemo(() => (url ? getEmbed(url) : null), [url])
  const [fetched, setFetched] = useState<{ url: string; data: LinkPreviewData | null } | null>(
    initial ? { url: url ?? initial.url, data: initial } : null,
  )
  // Dismissals are per-URL — editing the text to a different link revives it.
  const [dismissedUrl, setDismissedUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!url || embed || fetched?.url === url) return
    let cancelled = false
    const timer = setTimeout(() => {
      void fetchLinkPreview(url).then((data) => {
        if (cancelled) return
        setFetched({ url, data })
      })
    }, DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [url, embed, fetched?.url])

  return {
    url,
    embed,
    preview: fetched?.url === url ? fetched.data : null,
    // Debounce + in-flight fetch both read as "loading" — the URL hasn't
    // resolved to a card (or a failed scrape) yet.
    loading: Boolean(url) && !embed && fetched?.url !== url,
    dismissed: dismissedUrl === url,
    dismiss: () => setDismissedUrl(url),
  }
}
