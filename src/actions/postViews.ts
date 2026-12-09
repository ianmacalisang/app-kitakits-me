'use server'

import { sql } from '@payloadcms/db-postgres'

import { getCurrentUser } from '@/lib/auth'
import { drizzleOf } from '@/lib/db'
import { getPayloadClient } from '@/lib/payload'
import { rateLimitIP } from '@/lib/rate-limit'

const MAX_IDS = 100

// Batched feed impressions — the home feed's IntersectionObserver queues ids
// and flushes them here. One upserted row per (viewer, post): created_at is
// the first-seen timestamp the feed's exclusion filter keys on, so the
// conflict path bumps updated_at/count without ever touching it.
export async function recordPostViews(postIds: number[]): Promise<void> {
  const user = await getCurrentUser()
  if (!user) return
  if (!(await rateLimitIP('post-views', 60, 60_000))) return

  const ids = [...new Set(postIds)]
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, MAX_IDS)
  if (ids.length === 0) return

  const payload = await getPayloadClient()
  const db = drizzleOf(payload)
  if (!db) return
  try {
    const rows = sql.join(
      ids.map((id) => sql`(${user.id}, ${id}, 1, now(), now())`),
      sql`, `,
    )
    await db.execute(sql`
      INSERT INTO post_views (viewer_id, post_id, view_count, created_at, updated_at)
      VALUES ${rows}
      ON CONFLICT (viewer_id, post_id)
      DO UPDATE SET updated_at = now(), view_count = post_views.view_count + 1
    `)
  } catch {
    // Best-effort — a lost flush just lets a post resurface once.
  }
}
