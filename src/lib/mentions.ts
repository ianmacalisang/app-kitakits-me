// Mention grammar shared by rendering and notification extraction:
// '@' + 3–30 letters/numbers/underscore — the same shape the Users
// collection validates usernames against. The lookarounds keep emails
// (name@host) and over-long runs from matching.
export const MENTION_RE = /(?<![\w@])@([a-zA-Z0-9_]{3,30})(?![a-zA-Z0-9_])/gu

// Unique usernames in order of appearance.
export function extractMentionUsernames(content: unknown): string[] {
  if (typeof content !== 'string') return []
  const names = new Set<string>()
  for (const match of content.matchAll(MENTION_RE)) {
    const name = match[1]
    if (name) names.add(name)
  }
  return [...names]
}
