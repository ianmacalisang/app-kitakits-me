import type { CollectionConfig } from 'payload'

import { canReport, isAdmin, isAdminField } from '../access'
import { createReportNotifications } from '../hooks/createReportNotifications'
import { REPORT_REASONS } from '../lib/reports'

const idOf = (value: unknown): number | string | null =>
  typeof value === 'object' && value !== null
    ? ((value as { id: number | string }).id ?? null)
    : ((value as number | string) ?? null)

export const Reports: CollectionConfig = {
  slug: 'reports',
  admin: {
    defaultColumns: ['post', 'reporter', 'reason', 'status', 'createdAt'],
  },
  // One report per user per post — moderators see a post's distinct
  // reporters rather than repeat submissions from the same account.
  indexes: [{ unique: true, fields: ['reporter', 'post'] }],
  access: {
    create: canReport,
    // The moderation queue is admin-only — reporters don't see it.
    read: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    beforeValidate: [
      async ({ data, req, operation }) => {
        if (!data || operation !== 'create') return data

        if (req.user && (!data.reporter || req.user.role !== 'admin')) {
          data.reporter = req.user.id
        }

        const reporterId = idOf(data.reporter)
        const postId = idOf(data.post)

        if (reporterId && postId) {
          const existing = await req.payload.count({
            collection: 'reports',
            where: {
              and: [{ reporter: { equals: reporterId } }, { post: { equals: postId } }],
            },
            req,
          })
          if (existing.totalDocs > 0) {
            throw new Error('You have already reported this post.')
          }
        }

        return data
      },
    ],
    afterChange: [createReportNotifications],
  },
  fields: [
    {
      name: 'reporter',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: {
        update: isAdminField,
      },
    },
    {
      name: 'post',
      type: 'relationship',
      relationTo: 'posts',
      required: true,
      index: true,
      access: {
        update: isAdminField,
      },
    },
    {
      name: 'reason',
      type: 'select',
      options: REPORT_REASONS.map((r) => ({ label: r.label, value: r.value })),
      required: true,
      index: true,
    },
    {
      name: 'details',
      type: 'textarea',
      maxLength: 500,
    },
    {
      name: 'status',
      type: 'select',
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'Resolved', value: 'resolved' },
        { label: 'Dismissed', value: 'dismissed' },
      ],
      defaultValue: 'pending',
      index: true,
      access: {
        update: isAdminField,
      },
    },
  ],
  timestamps: true,
}
