import type { Access, CollectionConfig, Where } from 'payload'

import { isAdmin } from '../access'

// Fan→creator subscription rows. A fan paying a creator's monthly price gets
// `visibility: 'subscribers'` posts unlocked for the row's lifetime. Writes
// always flow through the RevenueCat webhook or the subscribeToCreator action
// (both verify the purchase server-side) — never directly from clients.
export const CREATOR_SUB_STATUSES = [
  { label: 'Active', value: 'active' },
  { label: 'Canceled (runs to expiry)', value: 'canceled' },
  { label: 'Past due', value: 'past_due' },
  { label: 'Expired', value: 'expired' },
] as const

// A sub currently grants access while it's paid-through — 'canceled' and
// 'past_due' keep working until expiresAt, mirroring store billing retry.
export const GRANTING_STATUSES = ['active', 'canceled', 'past_due'] as const

// A fan can audit their own subs, a creator can see who subscribes to them,
// admins see everything.
const isPartyOrAdmin: Access = ({ req }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true
  const constraint: Where = {
    or: [{ subscriber: { equals: user.id } }, { creator: { equals: user.id } }],
  }
  return constraint
}

export const CreatorSubscriptions: CollectionConfig = {
  slug: 'creator-subscriptions',
  admin: {
    defaultColumns: ['subscriber', 'creator', 'status', 'pricePoint', 'expiresAt'],
  },
  access: {
    read: isPartyOrAdmin,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    beforeValidate: [
      async ({ data, req, operation }) => {
        // One row per (subscriber, creator) pair — renewals update in place.
        if (operation !== 'create' || !data) return data
        const existing = await req.payload.find({
          collection: 'creator-subscriptions',
          where: {
            and: [
              { subscriber: { equals: data.subscriber } },
              { creator: { equals: data.creator } },
            ],
          },
          limit: 1,
          depth: 0,
          req,
        })
        if (existing.totalDocs > 0) {
          throw new Error('A subscription already exists for this subscriber and creator.')
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        // Keep the creator's denormalized subscriberCount in sync — counts
        // subs that currently grant access (active/canceled but unexpired).
        const creatorId =
          typeof doc.creator === 'object' && doc.creator !== null ? doc.creator.id : doc.creator
        if (typeof creatorId !== 'number') return

        const granting = (d: typeof doc | undefined) =>
          Boolean(
            d &&
              GRANTING_STATUSES.includes(d.status) &&
              d.expiresAt &&
              new Date(d.expiresAt).getTime() > Date.now(),
          )
        const was = granting(previousDoc)
        const is = granting(doc)
        if (was === is) return

        const current = await req.payload.findByID({
          collection: 'users',
          id: creatorId,
          depth: 0,
          req,
        })
        const count = Math.max(0, (current.creator?.subscriberCount ?? 0) + (is ? 1 : -1))
        await req.payload.update({
          collection: 'users',
          id: creatorId,
          data: { creator: { ...current.creator, subscriberCount: count } },
          req,
        })
      },
    ],
  },
  fields: [
    {
      name: 'subscriber',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
    },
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
      options: [...CREATOR_SUB_STATUSES],
      required: true,
      defaultValue: 'active',
      index: true,
    },
    {
      // PHP amount the fan locked in at purchase — creator price changes
      // grandfather existing subs, so renewals must bill the snapshot.
      name: 'pricePoint',
      type: 'number',
      required: true,
      min: 0,
    },
    {
      name: 'expiresAt',
      type: 'date',
      required: true,
      index: true,
    },
    {
      name: 'source',
      type: 'select',
      options: [
        { label: 'RevenueCat', value: 'revenuecat' },
        { label: 'Manual', value: 'manual' },
      ],
      required: true,
      defaultValue: 'revenuecat',
    },
    {
      name: 'productId',
      type: 'text',
      index: true,
      admin: {
        description: 'Store product purchased — maps the row to renewal events.',
      },
    },
    {
      name: 'revenuecatTransactionId',
      type: 'text',
      index: true,
      admin: {
        description: 'Dedupe key — a transaction can only credit one row.',
      },
    },
  ],
  timestamps: true,
}
