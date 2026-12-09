'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'

import { HASHTAG_RE } from '@/lib/hashtags'
import { MENTION_RE } from '@/lib/mentions'

const DEFAULT_TAG_CLASS =
  'font-medium text-accent-600 transition-colors hover:text-accent-700 hover:underline'

// Post/comment text with hashtags rendered as Explore links and @mentions
// as profile links. Clicks stop propagation so a tag inside a card-level
// tap target (Explore tile, rail tile) navigates instead of triggering the
// card's own action.
export function TagText({
  content,
  tagClassName = DEFAULT_TAG_CLASS,
}: {
  content: string
  tagClassName?: string
}) {
  // '#' and '@' can never overlap in a single match, so the two match sets
  // just merge by index.
  const links = [
    ...[...content.matchAll(HASHTAG_RE)].map((m) => ({
      index: m.index,
      text: m[0],
      href: `/explore?q=${encodeURIComponent(m[0])}`,
    })),
    ...[...content.matchAll(MENTION_RE)].map((m) => ({
      index: m.index,
      text: m[0],
      href: `/profile/${m[1]}`,
    })),
  ].sort((a, b) => a.index - b.index)

  const nodes: ReactNode[] = []
  let last = 0
  for (const link of links) {
    if (link.index > last) nodes.push(content.slice(last, link.index))
    nodes.push(
      <Link
        key={link.index}
        href={link.href}
        onClick={(e) => e.stopPropagation()}
        className={tagClassName}
      >
        {link.text}
      </Link>,
    )
    last = link.index + link.text.length
  }
  nodes.push(content.slice(last))
  return <>{nodes}</>
}
