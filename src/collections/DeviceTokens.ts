import type { CollectionConfig } from 'payload'

import { isAdminField, isAuthenticated, isOwnerOrAdmin } from '../access'

// Push device tokens registered by the Capacitor app shells. Rows are
// upserted through /api/native/push-token (the REST create access alone
// can't express "update an existing token row"), so direct creates stay
// limited to signed-in users and writes are forced onto req.user.
export const DeviceTokens: CollectionConfig = {
  slug: 'device-tokens',
  admin: {
    defaultColumns: ['user', 'platform', 'updatedAt'],
  },
  indexes: [{ fields: ['user'] }],
  access: {
    create: isAuthenticated,
    read: isOwnerOrAdmin('user'),
    update: isOwnerOrAdmin('user'),
    delete: isOwnerOrAdmin('user'),
  },
  hooks: {
    beforeChange: [
      ({ req, data }) => {
        // Never trust a client-supplied owner — the token belongs to the
        // signed-in user.
        if (req.user) data.user = req.user.id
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
      access: {
        update: isAdminField,
      },
    },
    {
      name: 'token',
      type: 'text',
      required: true,
      unique: true,
      index: true,
    },
    {
      name: 'platform',
      type: 'select',
      options: ['ios', 'android'],
      required: true,
    },
  ],
  timestamps: true,
}
