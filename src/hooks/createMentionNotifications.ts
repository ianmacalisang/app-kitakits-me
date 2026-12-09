import type { CollectionAfterChangeHook } from 'payload'

import { extractMentionUsernames } from '../lib/mentions'
import { revalidateNavCounts } from '../lib/nav-cache'

const MAX_MENTIONS = 10

const idOf = (value: unknown): number | null => {
  if (typeof value === 'number') return value
  if (typeof value === 'string') return Number(value)
  if (typeof value === 'object' && value !== null) {
    return Number((value as { id: number | string }).id)
  }
  return null
}

// The recipient createCommentNotification picks for the same write —
// replies ping the answered comment's author, top-level comments the
// post's. Mentions skip that user so a reply that also @s them isn't a
// second notification for the same comment.
const primaryRecipient = async (
  doc: { post: unknown; parent: unknown; replyTo: unknown },
  postId: number,
  req: Parameters<CollectionAfterChangeHook>[0]['req'],
): Promise<number | null> => {
  const targetId = idOf(doc.replyTo) ?? idOf(doc.parent)
  if (targetId) {
    const target = await req.payload
      .findByID({ collection: 'comments', id: targetId, depth: 0, req })
      .catch(() => null)
    return target ? idOf(target.author) : null
  }
  const post = await req.payload
    .findByID({ collection: 'posts', id: postId, depth: 0, req })
    .catch(() => null)
  return post ? idOf(post.author) : null
}

// Pings users @-mentioned in a comment's content. Reuses the 'tag'
// notification type — the comment relationship being set is what makes the
// UI render it as a mention ("mentioned you in a comment") and route to the
// thread instead of the post. On edits only newly added mentions notify.
export const createMentionNotifications: CollectionAfterChangeHook = async ({
  doc,
  previousDoc,
  req,
  operation,
}) => {
  if (operation !== 'create' && operation !== 'update') return

  const postId = idOf(doc.post)
  const authorId = idOf(doc.author)
  if (!postId || !authorId) return

  const before = new Set(extractMentionUsernames(previousDoc?.content))
  const fresh = extractMentionUsernames(doc.content).filter((name) => !before.has(name))
  if (fresh.length === 0) return

  const mentioned = await req.payload.find({
    collection: 'users',
    where: { username: { in: fresh } },
    limit: fresh.length,
    depth: 0,
    pagination: false,
    req,
  })

  const skipId = operation === 'create' ? await primaryRecipient(doc, postId, req) : null

  let sent = 0
  for (const user of mentioned.docs) {
    const recipientId = user.id
    if (recipientId === authorId || recipientId === skipId) continue

    // An edit re-saving a mention, or one aimed at someone the comment
    // notification already pinged for this comment, stays silent.
    const existing = await req.payload.find({
      collection: 'notifications',
      where: {
        and: [{ recipient: { equals: recipientId } }, { comment: { equals: doc.id } }],
      },
      limit: 1,
      depth: 0,
      pagination: false,
      req,
    })
    if (existing.docs.length > 0) continue

    await req.payload.create({
      collection: 'notifications',
      data: {
        recipient: recipientId,
        actor: authorId,
        type: 'tag',
        post: postId,
        comment: doc.id,
      },
      req,
    })
    revalidateNavCounts(recipientId)
    if (++sent >= MAX_MENTIONS) break
  }
}
