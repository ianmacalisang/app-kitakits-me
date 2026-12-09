import type { Access, CollectionConfig } from 'payload'

import { isAuthenticated, isOwner } from '../access'

// Impression rows powering the unseen-first home feed — one row per
// (viewer, post) pair. createdAt is the first view (the feed freezes its
// exclusion set on it), updatedAt the most recent; re-views bump the row.
const isViewerOrAdmin: Access = ({ req }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true
  return { viewer: { equals: user.id } }
}

export const PostViews: CollectionConfig = {
  slug: 'post-views',
  admin: {
    defaultColumns: ['viewer', 'post', 'viewCount', 'updatedAt'],
  },
  indexes: [
    { unique: true, fields: ['viewer', 'post'] },
    // Cascade lookup when a post is deleted.
    { fields: ['post'] },
  ],
  access: {
    create: isAuthenticated,
    read: isViewerOrAdmin,
    update: isOwner('viewer'),
    delete: isViewerOrAdmin,
  },
  hooks: {
    beforeValidate: [
      async ({ data, req, operation }) => {
        if (!data || operation !== 'create') return data
        if (req.user && (!data.viewer || req.user.role !== 'admin')) {
          data.viewer = req.user.id
        }
        return data
      },
    ],
  },
  fields: [
    {
      name: 'viewer',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: {
        update: () => false,
      },
    },
    {
      name: 'post',
      type: 'relationship',
      relationTo: 'posts',
      required: true,
      index: true,
      access: {
        update: () => false,
      },
    },
    {
      name: 'viewCount',
      type: 'number',
      defaultValue: 1,
      min: 1,
    },
  ],
  timestamps: true,
}
