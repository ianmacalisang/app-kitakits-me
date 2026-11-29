import type { Access, CollectionConfig, Where } from 'payload'

import { isAdmin, isAuthenticated } from '../access'

// Rooms are readable by members and invitees alike — an invitee needs to see
// who called them before deciding to accept. `invites.user` is an array-field
// dot path the Postgres adapter resolves but the generated Where type doesn't
// spell out — hence the cast.
const isRoomPartyOrAdmin: Access = ({ req }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true
  return {
    or: [{ members: { contains: user.id } }, { 'invites.user': { equals: user.id } }],
  } as Where
}

export const SpinRooms: CollectionConfig = {
  slug: 'spin-rooms',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'host', 'status', 'createdAt'],
  },
  access: {
    create: isAuthenticated,
    read: isRoomPartyOrAdmin,
    // All mutations (invites, spins, prompts, outcomes) go through server
    // actions that enforce their own rules and write with system access —
    // same shape as NhieRooms.
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    beforeValidate: [
      ({ data, req, operation }) => {
        if (!data || operation !== 'create') return data
        if (req.user) data.host = req.user.id
        data.members = req.user ? [req.user.id] : []
        data.invites = []
        data.status = 'open'
        return data
      },
    ],
  },
  fields: [
    {
      name: 'host',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
    },
    {
      name: 'name',
      type: 'text',
      maxLength: 80,
    },
    {
      name: 'members',
      type: 'relationship',
      relationTo: 'users',
      hasMany: true,
      required: true,
      index: true,
    },
    {
      name: 'invites',
      type: 'array',
      admin: {
        description: 'Pending invitations — invitee, who invited them, and when.',
      },
      fields: [
        {
          name: 'user',
          type: 'relationship',
          relationTo: 'users',
          required: true,
          index: true,
        },
        { name: 'invitedBy', type: 'relationship', relationTo: 'users' },
        { name: 'invitedAt', type: 'date' },
      ],
    },
    {
      name: 'status',
      type: 'select',
      options: ['open', 'ended'],
      defaultValue: 'open',
      index: true,
    },
    {
      name: 'game',
      type: 'group',
      fields: [
        {
          name: 'state',
          type: 'select',
          options: ['lobby', 'playing', 'finished'],
          defaultValue: 'lobby',
        },
        {
          // Bumps per game — deck dedupe is scoped by round.
          name: 'round',
          type: 'number',
          defaultValue: 0,
        },
        {
          name: 'seats',
          type: 'array',
          admin: {
            description: 'Seat order (turn rotation) — fixed at deal time for the game.',
          },
          fields: [
            { name: 'user', type: 'relationship', relationTo: 'users', required: true },
          ],
        },
        {
          // Index into seats — the player whose spin it is.
          name: 'turnSeat',
          type: 'number',
          defaultValue: 0,
        },
        {
          name: 'target',
          type: 'relationship',
          relationTo: 'users',
          admin: {
            description: 'Seat owner the bottle landed on — null while awaiting a spin.',
          },
        },
        {
          // The landed player's pick.
          name: 'choice',
          type: 'select',
          options: ['truth', 'dare'],
        },
        {
          name: 'prompt',
          type: 'group',
          fields: [
            { name: 'text', type: 'text', maxLength: 140 },
            { name: 'by', type: 'relationship', relationTo: 'users' },
            {
              name: 'source',
              type: 'select',
              options: ['deck', 'custom'],
              defaultValue: 'deck',
            },
            {
              name: 'kind',
              type: 'select',
              options: ['truth', 'dare'],
              defaultValue: 'truth',
            },
          ],
        },
        {
          // The landed player's verdict — set on resolve, cleared on advance.
          name: 'outcome',
          type: 'select',
          options: ['done', 'pass'],
        },
        {
          // Deck keys ("truth:0" / "dare:3") already drawn this game — kept so
          // a prompt never repeats before the deck recycles.
          name: 'usedPrompts',
          type: 'json',
        },
      ],
    },
  ],
  timestamps: true,
}
