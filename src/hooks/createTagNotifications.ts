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

const taggedIds = (value: unknown): number[] =>
  (Array.isArray(value) ? value : [])
    .map(idOf)
    .filter((id): id is number => typeof id === 'number' && Number.isFinite(id))

// Notifies users newly tagged on a post — a create pings everyone tagged,
// an update only pings additions (untagging/re-saving stays silent).
export const createTagNotifications: CollectionAfterChangeHook = async ({
  doc,
  previousDoc,
  req,
}) => {
  const authorId = idOf(doc.author)
  if (!authorId) return
  const before = new Set(taggedIds(previousDoc?.taggedUsers))
  const fresh = taggedIds(doc.taggedUsers).filter((id) => id !== authorId && !before.has(id))

  for (const recipientId of fresh) {
    await req.payload.create({
      collection: 'notifications',
      data: {
        recipient: recipientId,
        actor: authorId,
        type: 'tag',
        post: doc.id,
      },
      req,
    })
    revalidateNavCounts(recipientId)
  }
}
