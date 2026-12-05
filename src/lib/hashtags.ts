// Hashtag grammar shared by extraction, rendering, and search: '#' followed
// by 1-30 letters/numbers/underscore (unicode-aware).
export const HASHTAG_RE = /#([\p{L}\p{N}_]{1,30})/gu

// Unique lowercase tags in order of appearance.
export function extractHashtags(content: string): string[] {
  const tags = new Set<string>()
  for (const match of content.matchAll(HASHTAG_RE)) {
    const tag = match[1]?.toLowerCase()
    if (tag) tags.add(tag)
  }
  return [...tags]
}

// Whole-query hashtag — e.g. the `?q=%23tag` a tag chip or caption link
// sends. Returns the lowercase tag (without '#') or null when the query
// isn't exactly one hashtag.
export function hashtagQuery(query: string): string | null {
  const match = /^#([\p{L}\p{N}_]{1,30})$/u.exec(query.trim())
  return match?.[1]?.toLowerCase() ?? null
}
