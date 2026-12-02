import type { CollectionAfterChangeHook } from 'payload'

import { revalidateNavCounts } from '../lib/nav-cache'

const idOf = (value: unknown): number | null => {
  if (typeof value === 'number') return value
  if (typeof value === 'string') return Number(value)
  if (typeof value === 'object' && value !== null) {
    return Number((value as { id: number | string }).id)
  }
  return null
}

// A new report pings every admin in-app (and via push through the
// notifications collection's own hook) so the queue gets eyes fast.
export const createReportNotifications: CollectionAfterChangeHook = async ({
  doc,
  req,
  operation,
}) => {
  if (operation !== 'create') return

  const postId = idOf(doc.post)
  const reporterId = idOf(doc.reporter)
  if (!postId || !reporterId) return

  const admins = await req.payload.find({
    collection: 'users',
    where: { role: { equals: 'admin' } },
    limit: 100,
    depth: 0,
    pagination: false,
    req,
  })

  await Promise.all(
    admins.docs
      .filter((admin) => admin.id !== reporterId)
      .map(async (admin) => {
        await req.payload.create({
          collection: 'notifications',
          data: {
            recipient: admin.id,
            actor: reporterId,
            type: 'report',
            post: postId,
          },
          req,
        })
        revalidateNavCounts(admin.id)
      }),
  )
}
