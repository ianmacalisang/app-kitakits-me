import type { CollectionBeforeDeleteHook } from 'payload'

// Notifications pointing at a comment block its delete through the foreign
// key, so remove them first. Replies reference the comment through their
// own `parent` FK — delete them too (each fires this hook in turn, which is
// safe since replies can't have replies of their own). `replyTo` links from
// flattened replies are nulled instead so those replies survive the target.
export const deleteCommentDependents: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await req.payload.delete({
    collection: 'notifications',
    where: { comment: { equals: id } },
    req,
  })
  await req.payload.update({
    collection: 'comments',
    where: { replyTo: { equals: id } },
    data: { replyTo: null },
    req,
    overrideAccess: true,
  })
  await req.payload.delete({
    collection: 'comments',
    where: { parent: { equals: id } },
    req,
  })
}
