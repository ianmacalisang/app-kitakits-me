'use client'

import { useEffect, useState } from 'react'

import { fetchSpotifyCardColor } from '@/actions/links'

// Spotify's player card bakes a 12px radius into its own DOM — that can't be
// styled cross-origin, so the frame drops our chrome and paints the card's
// tinted background behind it; the card's transparent corners blend into it
// for a square look. `color` is the tint snapshotted at post time; posts
// without it (older rows, About blocks) fetch it lazily on mount. When no
// color lands the card sits naked and keeps its own rounded edge.
export function SpotifyEmbed({
  embedUrl,
  color,
  frameClass,
  title,
}: {
  embedUrl: string
  color?: string
  frameClass: string
  title: string
}) {
  const [fetched, setFetched] = useState<string | null>(null)
  useEffect(() => {
    if (color) return
    let cancelled = false
    void fetchSpotifyCardColor(embedUrl).then((c) => {
      if (!cancelled && c) setFetched(c)
    })
    return () => {
      cancelled = true
    }
  }, [embedUrl, color])
  const bg = color ?? fetched ?? undefined

  return (
    <iframe
      src={embedUrl}
      title={title}
      loading="lazy"
      allowFullScreen
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
      referrerPolicy="no-referrer-when-downgrade"
      style={bg ? { background: bg } : undefined}
      className={`block w-full border-0 ${frameClass}`}
    />
  )
}
