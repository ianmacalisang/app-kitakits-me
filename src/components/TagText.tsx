'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'

import { HASHTAG_RE } from '@/lib/hashtags'

const DEFAULT_TAG_CLASS =
  'font-medium text-accent-600 transition-colors hover:text-accent-700 hover:underline'

// Post text with hashtags rendered as Explore links. Clicks stop propagation
// so a tag inside a card-level tap target (Explore tile, rail tile) navigates
// instead of triggering the card's own action.
export function TagText({
  content,
  tagClassName = DEFAULT_TAG_CLASS,
}: {
  content: string
  tagClassName?: string
}) {
  const nodes: ReactNode[] = []
  let last = 0
  for (const match of content.matchAll(HASHTAG_RE)) {
    if (match.index > last) nodes.push(content.slice(last, match.index))
    nodes.push(
      <Link
        key={match.index}
        href={`/explore?q=${encodeURIComponent(match[0])}`}
        onClick={(e) => e.stopPropagation()}
        className={tagClassName}
      >
        {match[0]}
      </Link>,
    )
    last = match.index + match[0].length
  }
  nodes.push(content.slice(last))
  return <>{nodes}</>
}
