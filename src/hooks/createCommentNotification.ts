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

export const createCommentNotification: CollectionAfterChangeHook = async ({
  doc,
  req,
  operation,
}) => {
  if (operation !== 'create') return

  const postId = idOf(doc.post)
  const actorId = idOf(doc.author)
  if (!postId || !actorId) return

  // Replies notify the comment's author instead of the post's; a flattened
  // reply-to-reply notifies the `replyTo` target's author specifically.
  const parentId = idOf(doc.parent)
  const replyToId = idOf(doc.replyTo)
  let recipientId: number | null
  let type: 'comment' | 'reply'
  if (replyToId) {
    const target = await req.payload
      .findByID({ collection: 'comments', id: replyToId, depth: 0, req })
      .catch(() => null)
    recipientId = target ? idOf(target.author) : null
    type = 'reply'
  } else if (parentId) {
    const parent = await req.payload
      .findByID({ collection: 'comments', id: parentId, depth: 0, req })
      .catch(() => null)
    recipientId = parent ? idOf(parent.author) : null
    type = 'reply'
  } else {
    const post = await req.payload.findByID({
      collection: 'posts',
      id: postId,
      depth: 0,
      req,
    })
    recipientId = idOf(post.author)
    type = 'comment'
  }
  if (!recipientId || recipientId === actorId) return

  await req.payload.create({
    collection: 'notifications',
    data: {
      recipient: recipientId,
      actor: actorId,
      type,
      post: postId,
      comment: doc.id,
    },
    req,
  })

  revalidateNavCounts(recipientId)
}
