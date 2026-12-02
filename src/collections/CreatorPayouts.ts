import type { Access, CollectionConfig } from 'payload'

import { isAdmin } from '../access'

// Admin-managed payout records for Kitakits Creators — one row per manual
// GCash/bank transfer covering a statement period. Automation (a real payout
// provider) replaces this when volume justifies it.
const isCreatorOrAdmin: Access = ({ req }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true
  return { creator: { equals: user.id } }
}

export const CreatorPayouts: CollectionConfig = {
  slug: 'creator-payouts',
  admin: {
    useAsTitle: 'reference',
    defaultColumns: ['creator', 'amount', 'periodStart', 'periodEnd', 'paidAt', 'method'],
  },
  access: {
    read: isCreatorOrAdmin,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    {
      name: 'creator',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
    },
    {
      name: 'amount',
      type: 'number',
      required: true,
      min: 0,
      admin: {
        description: 'PHP sent to the creator.',
      },
    },
    { name: 'periodStart', type: 'date', required: true },
    { name: 'periodEnd', type: 'date', required: true },
    { name: 'paidAt', type: 'date' },
    {
      name: 'method',
      type: 'select',
      options: [
        { label: 'GCash', value: 'gcash' },
        { label: 'Maya', value: 'maya' },
        { label: 'Bank transfer', value: 'bank' },
        { label: 'Other', value: 'other' },
      ],
      required: true,
      defaultValue: 'gcash',
    },
    {
      name: 'reference',
      type: 'text',
      admin: {
        description: 'Transfer/transaction reference for the payout.',
      },
    },
    { name: 'note', type: 'textarea', maxLength: 500 },
  ],
  timestamps: true,
}
