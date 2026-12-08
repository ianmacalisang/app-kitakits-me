import { useEffect, useMemo, useRef, useState } from 'react'

import { fetchLinkPreview } from '@/actions/links'
import { getEmbed } from '@/lib/embed'
import { type LinkPreviewData, firstUrl, withScheme } from '@/lib/links'

const DEBOUNCE_MS = 500

export interface ComposerLink {
  // Resolved card — embed or scraped OG data; the form renders + submits it.
  attached: LinkPreviewData | null
  // A URL was detected and is still resolving (debounce or fetch in flight).
  pending: boolean
  // The author dismissed the current card — the form sends nolink.
  dismissed: boolean
  dismiss: () => void
  // Post succeeded — drop the card (and its raw) but keep suppressions.
  reset: () => void
}

// Watches composer text for a URL. Once a card resolves — synchronously for
// whitelisted embed providers, debounce-scraped otherwise — `onAttach(raw)`
// lets the form strip the raw URL from the text, and the card then lives in
// `attached` independent of the content. Failed scrapes leave the text as-is
// and don't retry; dismissed or failed URLs won't re-attach.
export function useLinkPreview(
  content: string,
  initial?: LinkPreviewData | null,
  onAttach?: (rawUrl: string) => void,
): ComposerLink {
  const url = useMemo(() => firstUrl(content), [content])
  const embed = useMemo(() => (url ? getEmbed(url) : null), [url])
  const [attached, setAttached] = useState<LinkPreviewData | null>(initial ?? null)
  // raw = the URL as written in the text (pre-redirect); the stored card's
  // url may be the final resolved one.
  const [attachedRaw, setAttachedRaw] = useState<string | null>(null)
  const [suppressed, setSuppressed] = useState<Set<string>>(() => new Set())
  const onAttachRef = useRef(onAttach)
  useEffect(() => {
    onAttachRef.current = onAttach
  })

  useEffect(() => {
    if (attached || !url || suppressed.has(url)) return
    let cancelled = false
    const timer = setTimeout(() => {
      if (embed) {
        setAttached({ url: withScheme(url) })
        setAttachedRaw(url)
        onAttachRef.current?.(url)
        // Spotify's card color comes back async — merge it into the card so
        // the preview squares off the corners like the posted card will.
        if (embed.provider === 'Spotify') {
          void fetchLinkPreview(url).then((data) => {
            if (!cancelled && data?.embedColor) {
              setAttached((prev) => (prev ? { ...prev, embedColor: data.embedColor } : prev))
            }
          })
        }
        return
      }
      void fetchLinkPreview(url).then((data) => {
        if (cancelled) return
        if (data) {
          setAttached(data)
          setAttachedRaw(url)
          onAttachRef.current?.(url)
        } else {
          setSuppressed((prev) => new Set(prev).add(url))
        }
      })
    }, DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [url, embed, attached, suppressed])

  return {
    attached,
    pending: !attached && url !== null && !suppressed.has(url),
    dismissed: !attached && suppressed.size > 0,
    dismiss: () => {
      setSuppressed((prev) => {
        const next = new Set(prev)
        if (attachedRaw) next.add(attachedRaw)
        if (attached?.url) next.add(attached.url)
        if (url) next.add(url)
        return next
      })
      setAttached(null)
      setAttachedRaw(null)
    },
    reset: () => {
      setAttached(null)
      setAttachedRaw(null)
    },
  }
}
