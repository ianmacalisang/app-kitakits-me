import type { CollectionConfig } from 'payload'

import { isAdmin } from '../access'

// The team roster shown on the public /platform page — public to read so
// logged-out visitors see it, admin-only to edit.
export const TeamMembers: CollectionConfig = {
  slug: 'team-members',
  labels: { singular: 'Team Member', plural: 'Team Members' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'role', 'sort'],
  },
  access: {
    read: () => true,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
      maxLength: 120,
    },
    {
      name: 'role',
      type: 'text',
      maxLength: 120,
      admin: {
        description: 'Shown under the name — e.g. "Developer", "Designer".',
      },
    },
    {
      name: 'bio',
      type: 'textarea',
      maxLength: 600,
      admin: {
        description: 'Short blurb shown on the card.',
      },
    },
    {
      name: 'photo',
      type: 'upload',
      relationTo: 'media',
      admin: {
        description: 'Optional — falls back to an initial tile.',
      },
    },
    {
      name: 'links',
      type: 'array',
      maxRows: 6,
      admin: {
        description: 'Optional links shown as chips on the card.',
      },
      fields: [
        {
          name: 'label',
          type: 'text',
          required: true,
          maxLength: 40,
        },
        {
          name: 'url',
          type: 'text',
          required: true,
          maxLength: 300,
          validate: (value: unknown) =>
            typeof value === 'string' &&
            (value.startsWith('https://') || value.startsWith('/') || value.startsWith('mailto:'))
              ? true
              : 'Link must start with https://, mailto:, or /.',
        },
      ],
    },
    {
      name: 'sort',
      type: 'number',
      defaultValue: 0,
      admin: {
        position: 'sidebar',
        description: 'Lower sorts first on the Team section.',
      },
    },
  ],
  timestamps: true,
}
