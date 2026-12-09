import type { CollectionBeforeDeleteHook, Where } from 'payload'

// Deleting a post cascades to everything that references it — share posts
// (whose sharedPost points here), comments, likes and notifications —
// because the foreign keys would otherwise reject the delete.
export const deletePostDependents: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const shares = await req.payload.find({
    collection: 'posts',
    where: { sharedPost: { equals: id } },
    limit: 0,
    depth: 0,
    req,
  })
  const postIds = [id, ...shares.docs.map((share) => share.id)]

  const comments = await req.payload.find({
    collection: 'comments',
    where: { post: { in: postIds } },
    limit: 0,
    depth: 0,
    req,
  })
  const commentIds = comments.docs.map((comment) => comment.id)

  const notificationOr: Where[] = [{ post: { in: postIds } }]
  if (commentIds.length > 0) notificationOr.push({ comment: { in: commentIds } })

  await req.payload.delete({
    collection: 'notifications',
    where: { or: notificationOr },
    req,
  })
  // Ledger rows reference the post — drop them before the post row so the
  // FK doesn't reject the delete. Points already earned stay on the
  // users' balances (delete-and-recreate can't re-earn the same key).
  await req.payload.delete({
    collection: 'point-events',
    where: { post: { in: postIds } },
    req,
  })
  // Replies carry a parent_id FK to another comment — remove them before
  // their parents, since the bulk delete's order isn't guaranteed.
  await req.payload.delete({
    collection: 'comments',
    where: { and: [{ post: { in: postIds } }, { parent: { exists: true } }] },
    req,
  })
  await req.payload.delete({
    collection: 'comments',
    where: { post: { in: postIds } },
    req,
  })
  await req.payload.delete({
    collection: 'likes',
    where: { post: { in: postIds } },
    req,
  })
  await req.payload.delete({
    collection: 'saves',
    where: { post: { in: postIds } },
    req,
  })
  await req.payload.delete({
    collection: 'poll-votes',
    where: { post: { in: postIds } },
    req,
  })
  // Feed impression rows reference the post — drop them so the FK doesn't
  // reject the delete.
  await req.payload.delete({
    collection: 'post-views',
    where: { post: { in: postIds } },
    req,
  })
  await req.payload.delete({
    collection: 'reports',
    where: { post: { in: postIds } },
    req,
  })
  await req.payload.delete({
    collection: 'posts',
    where: { sharedPost: { equals: id } },
    req,
  })
}
