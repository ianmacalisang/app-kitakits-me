import type { Access, CollectionConfig } from 'payload'

import { isAdmin } from '../access'

// Admin-managed payout records for Kitakits Creators — one row per transfer
// covering a statement period. `status` + `provider`/`providerRef` +
// `destination` snapshot make the row self-contained so a disbursement
// provider (Xendit, PayMongo, …) can run batches off it without re-reading
// the user doc; `manual` stays the day-to-day flow until volume justifies
// wiring one in.
export const PAYOUT_STATUSES = [
  { label: 'Pending', value: 'pending' },
  { label: 'Processing', value: 'processing' },
  { label: 'Paid', value: 'paid' },
  { label: 'Failed', value: 'failed' },
  { label: 'Canceled', value: 'canceled' },
] as const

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
    defaultColumns: ['creator', 'amount', 'status', 'periodEnd', 'provider', 'method'],
  },
  access: {
    read: isCreatorOrAdmin,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    beforeValidate: [
      async ({ data, req, operation }) => {
        if (!data) return data

        // A paid payout must have a paid date — stamp it when the status
        // flips so providers (or admins) only need to set one field.
        if (data.status === 'paid' && !data.paidAt) {
          data.paidAt = new Date().toISOString()
        }
        if (data.status === 'processing' && !data.initiatedAt) {
          data.initiatedAt = new Date().toISOString()
        }

        // Snapshot the creator's payout destination onto the row at create
        // time — the batch disburses exactly what was reviewed, even if the
        // creator edits their details afterwards.
        if (operation === 'create' && data.creator && !data.destination) {
          const creatorId =
            typeof data.creator === 'object' ? data.creator.id : Number(data.creator)
          if (Number.isInteger(creatorId)) {
            const creator = await req.payload
              .findByID({ collection: 'users', id: creatorId, depth: 0, req })
              .catch(() => null)
            const c = creator?.creator
            if (c?.payoutMethod) {
              data.destination = {
                method: c.payoutMethod,
                accountName: c.payoutAccountName ?? undefined,
                accountNumber: c.payoutAccountNumber ?? undefined,
                bankName: c.payoutBankName ?? undefined,
              }
            }
          }
        }

        return data
      },
    ],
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
      name: 'status',
      type: 'select',
      options: [...PAYOUT_STATUSES],
      required: true,
      defaultValue: 'pending',
      index: true,
    },
    {
      name: 'amount',
      type: 'number',
      required: true,
      min: 0,
      admin: {
        description: 'PHP sent to the creator (net of platform fee).',
      },
    },
    {
      name: 'grossAmount',
      type: 'number',
      min: 0,
      admin: {
        description: 'PHP fans paid across the period, before the platform fee.',
      },
    },
    {
      name: 'platformFee',
      type: 'number',
      min: 0,
      admin: {
        description: "Platform's PHP share of grossAmount.",
      },
    },
    { name: 'periodStart', type: 'date', required: true },
    { name: 'periodEnd', type: 'date', required: true },
    { name: 'initiatedAt', type: 'date' },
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
      name: 'provider',
      type: 'select',
      options: [
        { label: 'Manual', value: 'manual' },
        { label: 'Xendit', value: 'xendit' },
        { label: 'PayMongo', value: 'paymongo' },
      ],
      required: true,
      defaultValue: 'manual',
      admin: {
        description: 'Who moves the money — manual until a disbursement provider is wired.',
      },
    },
    {
      name: 'providerRef',
      type: 'text',
      index: true,
      admin: {
        description: 'Provider-side payout/transaction id for reconciliation.',
      },
    },
    {
      name: 'destination',
      type: 'group',
      admin: {
        description:
          'Snapshot of the creator’s payout fields at create time — automation disburses from this, not the live user doc.',
      },
      fields: [
        {
          name: 'method',
          type: 'select',
          options: [
            { label: 'GCash', value: 'gcash' },
            { label: 'Maya', value: 'maya' },
            { label: 'Bank transfer', value: 'bank' },
          ],
        },
        { name: 'accountName', type: 'text', maxLength: 100 },
        { name: 'accountNumber', type: 'text', maxLength: 50 },
        { name: 'bankName', type: 'text', maxLength: 50 },
      ],
    },
    {
      name: 'reference',
      type: 'text',
      admin: {
        description: 'Transfer/transaction reference for the payout.',
      },
    },
    {
      name: 'failureReason',
      type: 'text',
      maxLength: 300,
      admin: {
        description: 'Why the payout failed — surfaced to admins for retry.',
      },
    },
    { name: 'note', type: 'textarea', maxLength: 500 },
  ],
  timestamps: true,
}
