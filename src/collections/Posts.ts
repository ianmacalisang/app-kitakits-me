import type { CollectionConfig } from 'payload'

import { canReadPosts, isAdminField, isAuthenticated, isOwner } from '../access'
import { POST_CATEGORIES, POST_HEAT_LEVELS, POST_MOODS } from '../lib/categories'
import { getMutualFollowIds } from '../lib/chat'
import { MAX_TAGGED_USERS } from '../lib/tags'
import { parallelAfterChange } from '../hooks/afterChangeParallel'
import { createTagNotifications } from '../hooks/createTagNotifications'
import { deletePostDependents } from '../hooks/deletePostDependents'
import { deletePostMedia, deleteRemovedPostMedia } from '../hooks/deletePostMedia'
import { deletePostVideo, deleteRemovedPostVideo } from '../hooks/deletePostVideo'
import { shareCounterCreate, shareCounterDelete } from '../hooks/postCounters'
import { postPoints } from '../hooks/gamification'

const relIdOf = (value: unknown): number | null => {
  if (typeof value === 'number') return value
  if (typeof value === 'string') return Number(value) || null
  if (typeof value === 'object' && value !== null) return (value as { id: number }).id
  return null
}

export const Posts: CollectionConfig = {
  slug: 'posts',
  admin: {
    defaultColumns: ['author', 'content', 'createdAt'],
  },
  access: {
    create: isAuthenticated,
    read: canReadPosts,
    update: isOwner('author'),
    delete: isOwner('author'),
  },
  hooks: {
    beforeValidate: [
      async ({ data, req, operation, originalDoc }) => {
        if (!data) return data
        if (operation === 'create' && req.user) {
          if (!data.author || req.user.role !== 'admin') {
            data.author = req.user.id
          }
        }

        // Tagging is mutuals-only — anyone else the author names gets
        // rejected here so the REST API can't sneak arbitrary users in.
        if (data.taggedUsers !== undefined && req.user?.role !== 'admin') {
          const tagged = (Array.isArray(data.taggedUsers) ? data.taggedUsers : [])
            .map(relIdOf)
            .filter((id): id is number => id !== null)
          if (tagged.length > MAX_TAGGED_USERS) {
            throw new Error(`You can tag up to ${MAX_TAGGED_USERS} mutuals.`)
          }
          if (tagged.length > 0) {
            const authorId = relIdOf(data.author ?? originalDoc?.author)
            if (authorId === null) throw new Error('You can only tag mutuals.')
            const mutuals = new Set(await getMutualFollowIds(req.payload, authorId))
            if (tagged.some((id) => !mutuals.has(id))) {
              throw new Error('You can only tag mutuals.')
            }
          }
          data.taggedUsers = [...new Set(tagged)]
        }

        const content = data?.content ?? originalDoc?.content
        const image = data?.image ?? originalDoc?.image
        const video = data?.video ?? originalDoc?.video
        const sharedPost = data?.sharedPost ?? originalDoc?.sharedPost
        const link = data?.link ?? originalDoc?.link
        const imageCount = Array.isArray(image) ? image.length : image ? 1 : 0
        if (
          (!content || !content.trim()) &&
          imageCount === 0 &&
          !video &&
          !sharedPost &&
          !link
        ) {
          throw new Error('A post must have text or an image.')
        }

        return data
      },
    ],
    beforeDelete: [deletePostDependents],
    afterDelete: [deletePostMedia, deletePostVideo, shareCounterDelete],
    afterChange: [
      parallelAfterChange(
        deleteRemovedPostMedia,
        deleteRemovedPostVideo,
        shareCounterCreate,
        createTagNotifications,
        postPoints,
      ),
    ],
  },
  fields: [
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
      name: 'visibility',
      type: 'select',
      options: [
        { label: 'Public', value: 'public' },
        { label: 'Followers only', value: 'followers' },
        { label: 'Mutuals only', value: 'mutuals' },
        { label: 'Subscribers only', value: 'subscribers' },
      ],
      defaultValue: 'public',
      index: true,
    },
    {
      name: 'category',
      type: 'select',
      options: POST_CATEGORIES.map((c) => ({ label: c.label, value: c.value })),
      defaultValue: 'kwento',
      required: true,
      index: true,
    },
    {
      name: 'content',
      type: 'textarea',
      maxLength: 2000,
    },
    // Category specialties — each is only meaningful on its matching category;
    // the create/update actions clear them when the category doesn't match.
    {
      name: 'pollOptions',
      type: 'array',
      maxRows: 4,
      admin: { description: 'Tanong specialty — poll choices. Keys are stable ids votes point at.' },
      fields: [
        { name: 'key', type: 'text', required: true },
        { name: 'text', type: 'text', required: true, maxLength: 80 },
      ],
    },
    {
      name: 'mood',
      type: 'select',
      options: POST_MOODS.map((m) => ({ label: m.label, value: m.value })),
      admin: { description: 'Feels specialty — the mood badge on the card.' },
    },
    {
      name: 'heat',
      type: 'select',
      options: POST_HEAT_LEVELS.map((h) => ({ label: h.label, value: h.value })),
      admin: { description: 'Rant specialty — the 1-5 "Init ng ulo" meter on the card.' },
    },
    {
      name: 'place',
      type: 'group',
      admin: { description: 'Food trip/Gala specialty — lat/lon power the directions map.' },
      fields: [
        { name: 'name', type: 'text', maxLength: 160 },
        { name: 'label', type: 'text', maxLength: 255 },
        { name: 'type', type: 'text', maxLength: 40 },
        { name: 'lat', type: 'number' },
        { name: 'lon', type: 'number' },
      ],
    },
    {
      name: 'meme',
      type: 'group',
      admin: { description: 'Memes specialty — a meme picked from 9GAG.' },
      fields: [
        { name: 'title', type: 'text', maxLength: 160 },
        { name: 'url', type: 'text', maxLength: 500 },
        { name: 'imageUrl', type: 'text', maxLength: 500 },
        { name: 'videoUrl', type: 'text', maxLength: 500 },
      ],
    },
    {
      name: 'track',
      type: 'group',
      admin: { description: 'Tugtugan specialty — a Deezer track picked via search.' },
      fields: [
        { name: 'trackId', type: 'number' },
        { name: 'title', type: 'text', maxLength: 160 },
        { name: 'artist', type: 'text', maxLength: 160 },
        { name: 'url', type: 'text', maxLength: 500 },
        { name: 'coverUrl', type: 'text', maxLength: 500 },
      ],
    },
    {
      name: 'image',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
    },
    {
      name: 'video',
      type: 'relationship',
      relationTo: 'videos',
      index: true,
    },
    {
      name: 'sharedPost',
      type: 'relationship',
      relationTo: 'posts',
      index: true,
    },
    // First link detected in the content, snapshotted at post time —
    // { url, title?, description?, image?, siteName? }. Whitelisted embed
    // providers store only the url; the card derives the iframe from it.
    {
      name: 'link',
      type: 'json',
    },
    {
      name: 'taggedUsers',
      type: 'relationship',
      relationTo: 'users',
      hasMany: true,
      admin: {
        description: 'Mutuals tagged in this post — validated in beforeValidate.',
      },
    },
    {
      name: 'pinned',
      type: 'checkbox',
      defaultValue: false,
      index: true,
    },
    // Denormalized engagement counters — maintained by the counter hooks on
    // likes/comments/saves/posts so feeds read them off the row instead of
    // scanning the relations. Backfilled by scripts/backfill-post-counters.ts.
    {
      name: 'likeCount',
      type: 'number',
      defaultValue: 0,
      admin: { readOnly: true },
    },
    {
      name: 'commentCount',
      type: 'number',
      defaultValue: 0,
      admin: { readOnly: true },
    },
    {
      name: 'shareCount',
      type: 'number',
      defaultValue: 0,
      admin: { readOnly: true },
    },
    {
      name: 'saveCount',
      type: 'number',
      defaultValue: 0,
      admin: { readOnly: true },
    },
  ],
  timestamps: true,
}
