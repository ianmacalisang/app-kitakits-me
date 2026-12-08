// One-off backfill — snapshots each Spotify link embed's tinted card color
// into the post's `link` JSON so the frame can paint over the card's
// baked-in rounded corners. Run once after deploying embedColor:
//   pnpm tsx scripts/backfill-spotify-embed-color.ts
// Safe to re-run — it skips posts whose link already carries embedColor.
// Writes via SQL so the collection hooks (counters, notifications) don't
// fire on what is effectively a read-only enrichment.
import 'dotenv/config'

import { sql } from '@payloadcms/db-postgres'
import { getPayload } from 'payload'

import configPromise from '../src/payload.config'
import { getEmbed } from '../src/lib/embed'
import { scrapeSpotifyCardColor } from '../src/lib/linkPreview'

const PAGE = 200

const main = async () => {
  const payload = await getPayload({ config: configPromise })
  const db = (payload.db as unknown as { drizzle: { execute: (q: unknown) => Promise<unknown> } })
    .drizzle

  let updated = 0
  let skipped = 0
  for (let page = 1; ; page++) {
    const res = await payload.find({
      collection: 'posts',
      page,
      limit: PAGE,
      depth: 0,
      select: { link: true },
    })
    for (const post of res.docs) {
      const link = post.link as { url?: string; embedColor?: string } | null
      if (!link?.url || link.embedColor) continue
      const embed = getEmbed(link.url)
      if (embed?.provider !== 'Spotify') continue
      const embedColor = await scrapeSpotifyCardColor(embed.embedUrl)
      if (!embedColor) {
        skipped++
        console.log(`post ${post.id}: no color scraped — ${link.url}`)
        continue
      }
      await db.execute(
        sql`UPDATE posts SET link = link || ${JSON.stringify({ embedColor })}::jsonb WHERE id = ${post.id}`,
      )
      updated++
      console.log(`post ${post.id}: ${embedColor}`)
    }
    if (!res.hasNextPage) break
  }
  console.log(`done — ${updated} updated, ${skipped} skipped`)
  process.exit(0)
}

void main()
