import type { CollectionConfig } from 'payload'

import { canVote, isAuthenticated, isOwnerOrAdmin } from '../access'

// Votes on a Tanong post's poll options — one row per (user, post); `choice`
// is the option key from the post's pollOptions array. Toggling is handled by
// the votePoll action: same choice deletes, a different one updates.
export const PollVotes: CollectionConfig = {
  slug: 'poll-votes',
  admin: {
    defaultColumns: ['user', 'post', 'choice', 'createdAt'],
  },
  indexes: [{ unique: true, fields: ['user', 'post'] }],
  access: {
    create: canVote,
    read: isAuthenticated,
    update: isOwnerOrAdmin('user'),
    delete: isOwnerOrAdmin('user'),
  },
  hooks: {
    beforeValidate: [
      async ({ data, req, operation }) => {
        if (!data || operation !== 'create') return data
        if (req.user && (!data.user || req.user.role !== 'admin')) {
          data.user = req.user.id
        }
        return data
      },
    ],
  },
  fields: [
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
    },
    {
      name: 'post',
      type: 'relationship',
      relationTo: 'posts',
      required: true,
      index: true,
    },
    {
      name: 'choice',
      type: 'text',
      required: true,
    },
  ],
  timestamps: true,
}
