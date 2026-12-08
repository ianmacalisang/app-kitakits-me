'use server'

import { getCurrentUser } from '@/lib/auth'
import { getEmbed } from '@/lib/embed'
import { scrapeLinkPreview, scrapeSpotifyCardColor } from '@/lib/linkPreview'
import { type LinkPreviewData, withScheme } from '@/lib/links'

// Composer link preview — auth-gated so the scraper isn't an open proxy.
// Whitelisted embed providers skip the OG scrape; Spotify additionally grabs
// the card's tinted background so the frame can square off its corners.
export async function fetchLinkPreview(url: string): Promise<LinkPreviewData | null> {
  const user = await getCurrentUser()
  if (!user || !url || url.length > 2048) return null
  const embed = getEmbed(url)
  if (embed) {
    const embedColor =
      embed.provider === 'Spotify' ? await scrapeSpotifyCardColor(embed.embedUrl) : null
    return embedColor ? { url: withScheme(url), embedColor } : { url: withScheme(url) }
  }
  return scrapeLinkPreview(url)
}

// The card tint alone — the fetch is pinned to open.spotify.com inside
// scrapeSpotifyCardColor, so this can't be used as an open proxy and can
// serve logged-out viewers on posts that predate the stored embedColor.
export async function fetchSpotifyCardColor(embedUrl: string): Promise<string | null> {
  if (!embedUrl || embedUrl.length > 2048) return null
  return scrapeSpotifyCardColor(embedUrl)
}
