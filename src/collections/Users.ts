import type { CollectionConfig } from 'payload'

import {
  isAdmin,
  isAdminField,
  isAdminUser,
  isAuthenticated,
  isBirthdayWritable,
  isSelfOrAdmin,
} from '../access'
import { parallelAfterChange } from '../hooks/afterChangeParallel'
import { sendWelcomeEmail } from '../hooks/sendWelcomeEmail'
import { deleteGamificationData, profileBadgeCheck } from '../hooks/gamification'
import { deleteUserData } from '../lib/account'
import { emailLayout, emailParagraph, escapeHtml, resolveEmailBaseUrl } from '../lib/email'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'username',
  },
  auth: {
    // 30 days — the login "Remember me" checkbox only controls whether the
    // cookie persists across browser restarts; the JWT lifetime is this either
    // way.
    tokenExpiration: 60 * 60 * 24 * 30,
    // Brute-force protection — lock the account for 10 minutes after 5
    // consecutive failed logins.
    maxLoginAttempts: 5,
    lockTime: 10 * 60 * 1000,
    forgotPassword: {
      generateEmailHTML: ({ req, token, user } = {}) => {
        const brand = req?.payload.email?.defaultFromName || 'Kitakits'
        const baseURL = resolveEmailBaseUrl(req)
        const resetURL = escapeHtml(`${baseURL}/reset-password?token=${token}`)
        const name = typeof user?.name === 'string' ? escapeHtml(user.name) : ''

        return emailLayout({
          brand,
          baseURL,
          preheader:
            "This reset link expires in 1 hour — if you didn't request it, you can ignore this email.",
          heading: 'Reset your password',
          body:
            emailParagraph(
              `Hi${name ? ` ${name}` : ''}, we received a request to reset the password for
               your ${escapeHtml(brand)} account. Choose a new password below.`,
            ) +
            emailParagraph(
              `This link expires in <strong>1 hour</strong>. If the button doesn't work, paste
               this URL into your browser:<br />
               <a href="${resetURL}" style="color:#141414;word-break:break-all">${resetURL}</a>`,
              { muted: true },
            ),
          cta: { href: `${baseURL}/reset-password?token=${token}`, label: 'Reset password' },
          fineprint: `You received this email because a password reset was requested for your ${brand} account. Your password stays the same if you ignore it.`,
        })
      },
      generateEmailSubject: ({ req } = {}) =>
        `Reset your ${req?.payload.email?.defaultFromName || 'Kitakits'} password`,
    },
  },
  access: {
    admin: isAdminUser,
    create: () => true,
    read: isAuthenticated,
    update: isSelfOrAdmin,
    delete: isAdmin,
  },
  endpoints: [
    // Self-service account deletion for API clients (iOS app) — the web app
    // uses the deleteAccount server action, which shares the same cascade.
    // Identity is confirmed by the authenticated session + typed username.
    {
      path: '/delete-account',
      method: 'post',
      handler: async (req) => {
        const user = req.user
        if (!user) return Response.json({ message: 'Unauthorized' }, { status: 401 })

        let confirmation = ''
        try {
          const body = (await req.json?.()) as { confirmation?: unknown } | undefined
          if (typeof body?.confirmation === 'string') confirmation = body.confirmation
        } catch {
          // No/invalid JSON body — the confirmation check below rejects it.
        }

        if (confirmation.trim() !== user.username) {
          return Response.json(
            { message: 'The username you entered does not match.' },
            { status: 400 },
          )
        }

        const userId = user.id
        try {
          await deleteUserData(req.payload, userId)
        } catch (err) {
          req.payload.logger.error({ err, msg: 'Account deletion failed', userId })
          return Response.json(
            { message: 'Could not delete your account. Please try again.' },
            { status: 500 },
          )
        }

        return Response.json({ success: true })
      },
    },
  ],
  hooks: {
    afterChange: [parallelAfterChange(sendWelcomeEmail, profileBadgeCheck)],
    beforeDelete: [deleteGamificationData],
  },
  fields: [
    {
      name: 'email',
      type: 'email',
      required: true,
      unique: true,
      index: true,
      access: {
        update: isAdminField,
      },
    },
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'username',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      validate: (value: unknown) =>
        typeof value === 'string' && /^[a-zA-Z0-9_]{3,30}$/.test(value)
          ? true
          : 'Username must be 3–30 characters and contain only letters, numbers, and underscores.',
    },
    {
      name: 'avatar',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'cover',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'profileLayout',
      type: 'select',
      options: [
        { label: 'Classic', value: 'classic' },
        { label: 'Hero', value: 'hero' },
        { label: 'Minimal', value: 'minimal' },
      ],
      defaultValue: 'classic',
      admin: {
        description: 'Layout preset for the public /@username page.',
      },
    },
    {
      name: 'profileAccent',
      type: 'select',
      options: [
        { label: 'Charcoal', value: 'default' },
        { label: 'Ocean', value: 'ocean' },
        { label: 'Emerald', value: 'emerald' },
        { label: 'Sunset', value: 'sunset' },
        { label: 'Berry', value: 'berry' },
        { label: 'Gold', value: 'gold' },
      ],
      defaultValue: 'default',
      admin: {
        description: 'Accent color palette for the public /@username page.',
      },
    },
    {
      name: 'profileBackground',
      type: 'upload',
      relationTo: 'media',
      admin: {
        description: 'Full-page backdrop image for the public /@username page.',
      },
    },
    {
      name: 'profileCardStyle',
      type: 'select',
      options: [
        { label: 'Glass (frosted)', value: 'glass' },
        { label: 'Solid', value: 'solid' },
      ],
      defaultValue: 'glass',
      admin: {
        description: 'Card surface style for the public /@username page.',
      },
    },
    {
      name: 'profileTheme',
      type: 'select',
      options: [
        { label: 'Light', value: 'light' },
        { label: 'Dark', value: 'dark' },
      ],
      defaultValue: 'light',
      admin: {
        description: 'Light or dark theme for the public /@username page.',
      },
    },
    {
      name: 'profileFont',
      type: 'select',
      options: [
        { label: 'Poppins (default)', value: 'default' },
        { label: 'Playfair (serif)', value: 'serif' },
        { label: 'Nunito (rounded)', value: 'rounded' },
        { label: 'Space Grotesk (modern)', value: 'modern' },
        { label: 'JetBrains Mono (mono)', value: 'mono' },
        { label: 'Caveat (handwritten)', value: 'handwritten' },
      ],
      defaultValue: 'default',
      admin: {
        description: 'Font for the public /@username page.',
      },
    },
    {
      name: 'bio',
      type: 'textarea',
      maxLength: 300,
    },
    {
      name: 'website',
      type: 'text',
    },
    {
      name: 'birthday',
      type: 'date',
      access: {
        // Write-once for non-admins — verified when the member first opens
        // 18+ (NSFW) content, so it can't be re-rolled to bypass the gate.
        update: isBirthdayWritable,
      },
      admin: {
        date: { pickerAppearance: 'dayOnly' },
        description: 'Age check for NSFW content — set once, admin-editable after.',
      },
    },
    {
      name: 'about',
      type: 'blocks',
      maxRows: 25,
      blocks: [
        {
          slug: 'section',
          fields: [
            { name: 'heading', type: 'text', maxLength: 120 },
            { name: 'body', type: 'textarea', maxLength: 5000 },
          ],
        },
        {
          slug: 'list',
          fields: [
            { name: 'heading', type: 'text', maxLength: 120 },
            {
              name: 'items',
              type: 'array',
              maxRows: 30,
              fields: [
                { name: 'value', type: 'text', label: 'Title', required: true, maxLength: 200 },
                { name: 'description', type: 'text', maxLength: 300 },
              ],
            },
          ],
        },
        {
          slug: 'links',
          fields: [
            { name: 'heading', type: 'text', maxLength: 120 },
            {
              name: 'items',
              type: 'array',
              maxRows: 20,
              fields: [
                { name: 'label', type: 'text', required: true, maxLength: 80 },
                { name: 'url', type: 'text', required: true, maxLength: 500 },
              ],
            },
          ],
        },
        {
          slug: 'image',
          fields: [
            { name: 'image', type: 'upload', relationTo: 'media', required: true },
            { name: 'caption', type: 'text', maxLength: 300 },
          ],
        },
        {
          slug: 'embed',
          fields: [
            { name: 'url', type: 'text', required: true, maxLength: 500 },
            { name: 'caption', type: 'text', maxLength: 300 },
          ],
        },
        {
          slug: 'details',
          fields: [
            { name: 'heading', type: 'text', maxLength: 120 },
            {
              name: 'items',
              type: 'array',
              maxRows: 20,
              fields: [
                { name: 'label', type: 'text', required: true, maxLength: 60 },
                { name: 'value', type: 'text', required: true, maxLength: 160 },
              ],
            },
          ],
        },
        {
          slug: 'quote',
          fields: [
            { name: 'text', type: 'textarea', required: true, maxLength: 500 },
            { name: 'attribution', type: 'text', maxLength: 120 },
          ],
        },
        {
          slug: 'stats',
          fields: [
            { name: 'heading', type: 'text', maxLength: 120 },
            {
              name: 'items',
              type: 'array',
              maxRows: 8,
              fields: [
                { name: 'value', type: 'text', required: true, maxLength: 40 },
                { name: 'label', type: 'text', required: true, maxLength: 80 },
              ],
            },
          ],
        },
        {
          slug: 'gallery',
          fields: [
            { name: 'heading', type: 'text', maxLength: 120 },
            {
              name: 'items',
              type: 'array',
              maxRows: 12,
              fields: [
                { name: 'image', type: 'upload', relationTo: 'media', required: true },
                { name: 'caption', type: 'text', maxLength: 120 },
              ],
            },
          ],
        },
      ],
    },
    {
      name: 'isPrivate',
      type: 'checkbox',
      defaultValue: false,
      // Filtered in public-post queries and profile lookups.
      index: true,
    },
    {
      name: 'discoverable',
      type: 'checkbox',
      defaultValue: true,
      // Filtered in Explore search and suggested-people queries.
      index: true,
    },
    {
      name: 'publicProfile',
      type: 'checkbox',
      defaultValue: false,
      // Filtered in public /@handle profile lookups.
      index: true,
    },
    {
      name: 'profileViewTracking',
      type: 'checkbox',
      defaultValue: false,
      // Opt-in "Who viewed your profile" — while on, the member's views of
      // other opted-in surfaces are recorded AND they see their own viewers
      // in Activities. Filtered on profile-views viewer lookups.
      index: true,
    },
    {
      name: 'commentPermission',
      type: 'select',
      options: [
        { label: 'Everyone', value: 'everyone' },
        { label: 'Followers only', value: 'followers' },
        { label: 'Off', value: 'off' },
      ],
      defaultValue: 'everyone',
    },
    {
      name: 'testimonialPermission',
      type: 'select',
      options: [
        { label: 'Everyone', value: 'everyone' },
        { label: 'Followers only', value: 'followers' },
        { label: 'Off', value: 'off' },
      ],
      defaultValue: 'everyone',
    },
    {
      name: 'theme',
      type: 'select',
      options: [
        { label: 'System', value: 'system' },
        { label: 'Light', value: 'light' },
        { label: 'Dark', value: 'dark' },
      ],
      defaultValue: 'light',
    },
    {
      name: 'defaultPostVisibility',
      type: 'select',
      options: [
        { label: 'Public', value: 'public' },
        { label: 'Followers only', value: 'followers' },
        { label: 'Mutuals only', value: 'mutuals' },
        { label: 'Subscribers only', value: 'subscribers' },
      ],
      defaultValue: 'public',
      admin: {
        description: 'Audience preselected in the post composer.',
      },
    },
    {
      name: 'pushNotifications',
      type: 'group',
      label: 'Push notifications',
      admin: {
        description: 'Which events may push to the user\'s devices.',
      },
      fields: [
        { name: 'likes', type: 'checkbox', defaultValue: true },
        { name: 'comments', type: 'checkbox', defaultValue: true },
        { name: 'follows', type: 'checkbox', defaultValue: true },
        { name: 'testimonials', type: 'checkbox', defaultValue: true },
        { name: 'badges', type: 'checkbox', defaultValue: true },
        { name: 'hangouts', type: 'checkbox', defaultValue: true },
        { name: 'mail', type: 'checkbox', defaultValue: true },
      ],
    },
    {
      name: 'subscription',
      type: 'group',
      label: 'Platform subscription',
      admin: {
        description:
          'Suki/Alamat supporter tier — written by the RevenueCat webhook or admins only.',
        position: 'sidebar',
      },
      access: {
        update: isAdminField,
      },
      fields: [
        {
          name: 'tier',
          type: 'select',
          options: [
            { label: 'None', value: 'none' },
            { label: 'Suki', value: 'suki' },
            { label: 'Alamat', value: 'alamat' },
          ],
          defaultValue: 'none',
          index: true,
        },
        {
          name: 'status',
          type: 'select',
          options: [
            { label: 'Active', value: 'active' },
            { label: 'Canceled (runs to expiry)', value: 'canceled' },
            { label: 'Past due', value: 'past_due' },
            { label: 'Expired', value: 'expired' },
          ],
          defaultValue: 'expired',
        },
        { name: 'expiresAt', type: 'date' },
        {
          name: 'source',
          type: 'select',
          options: [
            { label: 'RevenueCat', value: 'revenuecat' },
            { label: 'Manual', value: 'manual' },
          ],
        },
        {
          name: 'revenuecatAppUserId',
          type: 'text',
          index: true,
        },
      ],
    },
    {
      name: 'creator',
      type: 'group',
      label: 'Kitakits Creator',
      admin: {
        description:
          'Subscription Profile settings — fans pay monthly for subscriber-only posts.',
        position: 'sidebar',
      },
      fields: [
        {
          name: 'enabled',
          type: 'checkbox',
          defaultValue: false,
          index: true,
          // Only the enableCreator action (which checks for an active Suki/
          // Alamat sub) or an admin may flip this — users can otherwise update
          // their own doc and would bypass the eligibility gate.
          access: {
            update: isAdminField,
          },
        },
        {
          name: 'pricePoint',
          type: 'select',
          options: [
            { label: '₱49/month', value: '49' },
            { label: '₱99/month', value: '99' },
            { label: '₱199/month', value: '199' },
          ],
          defaultValue: '49',
          admin: {
            condition: (data) => Boolean(data?.creator?.enabled),
          },
        },
        {
          name: 'pitch',
          type: 'textarea',
          maxLength: 500,
          admin: {
            condition: (data) => Boolean(data?.creator?.enabled),
            description: 'Shown on the locked gate — what subscribers get.',
          },
        },
        {
          name: 'coverImage',
          type: 'upload',
          relationTo: 'media',
          admin: {
            condition: (data) => Boolean(data?.creator?.enabled),
            description: 'Background photo for the creator card on the profile.',
          },
        },
        {
          name: 'enabledAt',
          type: 'date',
          access: {
            update: isAdminField,
          },
          admin: {
            readOnly: true,
            condition: (data) => Boolean(data?.creator?.enabled),
          },
        },
        {
          name: 'payoutMethod',
          type: 'select',
          options: [
            { label: 'GCash', value: 'gcash' },
            { label: 'Maya', value: 'maya' },
            { label: 'Bank transfer', value: 'bank' },
          ],
          // Self-editable like pitch — creators manage their own payout info;
          // admins read it when settling monthly creator-payouts.
          admin: {
            condition: (data) => Boolean(data?.creator?.enabled),
            description: 'Where monthly creator payouts are sent.',
          },
        },
        {
          name: 'payoutAccountName',
          type: 'text',
          maxLength: 100,
          admin: {
            condition: (data) => Boolean(data?.creator?.enabled),
            description: 'Name registered on the payout account.',
          },
        },
        {
          name: 'payoutAccountNumber',
          type: 'text',
          maxLength: 50,
          admin: {
            condition: (data) => Boolean(data?.creator?.enabled),
            description:
              'Mobile number for GCash/Maya, account number for bank transfers.',
          },
        },
        {
          name: 'payoutBankName',
          type: 'select',
          options: [
            { label: 'BDO Unibank', value: 'bdo' },
            { label: 'Bank of the Philippine Islands', value: 'bpi' },
            { label: 'Metrobank', value: 'metrobank' },
            { label: 'UnionBank', value: 'unionbank' },
            { label: 'Security Bank', value: 'security_bank' },
            { label: 'RCBC', value: 'rcbc' },
            { label: 'LANDBANK', value: 'landbank' },
            { label: 'PNB', value: 'pnb' },
            { label: 'Chinabank', value: 'chinabank' },
            { label: 'Other', value: 'other' },
          ],
          admin: {
            condition: (data) =>
              Boolean(data?.creator?.enabled) && data?.creator?.payoutMethod === 'bank',
            description: 'Required for bank-transfer payouts.',
          },
        },
        {
          name: 'payoutDetails',
          type: 'textarea',
          maxLength: 300,
          admin: {
            readOnly: true,
            condition: (data) => Boolean(data?.creator?.enabled),
            description:
              'Legacy free-form destination — superseded by the structured payout fields above.',
          },
        },
        {
          name: 'subscriberCount',
          type: 'number',
          defaultValue: 0,
          access: {
            update: isAdminField,
          },
          admin: {
            readOnly: true,
            condition: (data) => Boolean(data?.creator?.enabled),
            description: 'Denormalized — maintained by creator-subscriptions hooks.',
          },
        },
      ],
    },
    {
      name: 'onboardedAt',
      type: 'date',
      admin: {
        readOnly: true,
        position: 'sidebar',
        description: 'Set when the user finishes the onboarding flow.',
      },
    },
    {
      name: 'points',
      type: 'number',
      defaultValue: 0,
      // Gamification balance — bumped atomically in SQL by awardPoints; the
      // point-events ledger holds the per-action audit trail.
      index: true,
      admin: {
        readOnly: true,
        position: 'sidebar',
        description: 'Gamification points — maintained automatically.',
      },
      access: {
        update: isAdminField,
      },
    },
    {
      name: 'role',
      type: 'select',
      options: ['user', 'admin'],
      defaultValue: 'user',
      required: true,
      saveToJWT: true,
      access: {
        create: isAdminField,
        update: isAdminField,
      },
    },
  ],
}
