import type { CollectionConfig } from 'payload'

import { canComment, canReadComments, isAdminField, isOwner } from '../access'
import { parallelAfterChange } from '../hooks/afterChangeParallel'
import { createCommentNotification } from '../hooks/createCommentNotification'
import { createMentionNotifications } from '../hooks/createMentionNotifications'
import { deleteCommentDependents } from '../hooks/deleteCommentDependents'
import { commentCounter } from '../hooks/postCounters'
import { commentPoints } from '../hooks/gamification'

const relIdOf = (value: unknown): number | null => {
  if (typeof value === 'number') return value
  if (typeof value === 'object' && value !== null) {
    return Number((value as { id: number | string }).id)
  }
  return null
}

export const Comments: CollectionConfig = {
  slug: 'comments',
  admin: {
    defaultColumns: ['author', 'post', 'content', 'createdAt'],
  },
  // Serves the activities feed's author_id IN (...) ORDER BY created_at.
  indexes: [{ fields: ['author', 'createdAt'] }],
  access: {
    create: canComment,
    read: canReadComments,
    update: isOwner('author'),
    delete: isOwner('author'),
  },
  hooks: {
    beforeValidate: [
      async ({ data, req, operation }) => {
        if (!data) return data
        if (operation === 'create' && req.user) {
          if (!data.author || req.user.role !== 'admin') {
            data.author = req.user.id
          }
        }
        // `replyTo` is the specific comment being answered — it may itself
        // be a reply. The thread still nests one level: the comment's
        // `parent` is always the target's thread root, derived here so a
        // reply-to-reply can't create deeper nesting.
        if (operation === 'create' && data.replyTo) {
          const target = await req.payload
            .findByID({
              collection: 'comments',
              id: relIdOf(data.replyTo) ?? -1,
              depth: 0,
              req,
            })
            .catch(() => null)
          if (!target) throw new Error('The comment you are replying to no longer exists.')
          if (relIdOf(target.post) !== relIdOf(data.post)) {
            throw new Error('You cannot reply to a comment on another post.')
          }
          const threadRoot = relIdOf(target.parent) ?? target.id
          if (data.parent && relIdOf(data.parent) !== threadRoot) {
            throw new Error('That reply belongs to a different comment thread.')
          }
          data.parent = threadRoot
        }
        // Replies point at a top-level comment on the same post — one
        // level of nesting only, so replies can never be parents.
        if (operation === 'create' && data.parent) {
          const parent = await req.payload
            .findByID({
              collection: 'comments',
              id: relIdOf(data.parent) ?? -1,
              depth: 0,
              req,
            })
            .catch(() => null)
          if (!parent) throw new Error('The comment you are replying to no longer exists.')
          if (relIdOf(parent.post) !== relIdOf(data.post)) {
            throw new Error('You cannot reply to a comment on another post.')
          }
          if (parent.parent) {
            throw new Error('You can only reply to top-level comments.')
          }
        }
        return data
      },
    ],
    afterChange: [
      parallelAfterChange(
        createCommentNotification,
        createMentionNotifications,
        commentCounter.onCreate,
        commentPoints,
      ),
    ],
    beforeDelete: [deleteCommentDependents],
    afterDelete: [commentCounter.onDelete],
  },
  fields: [
    {
      name: 'post',
      type: 'relationship',
      relationTo: 'posts',
      required: true,
      index: true,
    },
    {
      name: 'author',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: {
        update: isAdminField,
      },
    },
    {
      name: 'content',
      type: 'textarea',
      required: true,
      maxLength: 1000,
    },
    {
      name: 'parent',
      type: 'relationship',
      relationTo: 'comments',
      index: true,
      access: {
        update: isAdminField,
      },
    },
    {
      // The comment directly answered — may be a reply inside the same
      // thread. Drives both the reply notification's recipient and the
      // "@author" prefix the flattened reply renders with.
      name: 'replyTo',
      type: 'relationship',
      relationTo: 'comments',
      index: true,
      access: {
        update: isAdminField,
      },
    },
  ],
  timestamps: true,
}
