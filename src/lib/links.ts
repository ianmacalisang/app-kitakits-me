// Scraped/synthesized link card attached to a post — `url` is what the card
// links to; the rest are Open Graph fields captured at post time.
export type LinkPreviewData = {
  url: string
  title?: string
  description?: string
  image?: string
  siteName?: string
  // Spotify embeds only — the card's tinted background, scraped from the
  // embed HTML so the frame can fill the card's baked-in rounded corners.
  embedColor?: string
}

// First URL in a post body — full URLs (scheme or www.) match whole; bare
// domains match too, unless preceded by an email/path character so
// "me@gmail.com" doesn't count. Trailing sentence punctuation is stripped.
const URL_RE =
  /(?:https?:\/\/|www\.)[^\s<>"']+|(?<![\w@/.-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:[/?#][^\s<>"']*)?/i

export function firstUrl(text: string): string | null {
  const match = text.match(URL_RE)
  return match ? match[0].replace(/[.,;:!?'")\]]+$/, '') : null
}

// Bare hosts typed without a scheme need one for URL parsing and hrefs.
export const withScheme = (url: string) => (url.startsWith('http') ? url : `https://${url}`)
