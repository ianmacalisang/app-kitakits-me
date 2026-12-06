import { cache } from 'react'

import type { Access, FieldAccess, PayloadRequest, Where } from 'payload'

// Boolean-only variant for spots that don't accept Where queries (e.g. `access.admin`).
export const isAdminUser = ({ req }: { req: PayloadRequest }): boolean => req.user?.role === 'admin'

export const isAdmin: Access = ({ req }) => req.user?.role === 'admin'

export const isAdminField: FieldAccess = ({ req }) => req.user?.role === 'admin'

export const isAuthenticated: Access = ({ req }) => Boolean(req.user)

// Birthday verifies NSFW access — non-admins can set it only while it's
// still empty so the age check can't be re-rolled through the REST API.
export const isBirthdayWritable: FieldAccess = ({ req, doc }) =>
  req.user?.role === 'admin' || !doc?.birthday

// Users can update/delete their own document; admins can do anything.
// `field` is the relationship field on the doc that holds the owner (e.g. 'author', 'follower').
export const isOwnerOrAdmin =
  (field: string): Access =>
  ({ req }) => {
    const user = req.user
    if (!user) return false
    if (user.role === 'admin') return true
    return {
      [field]: { equals: user.id },
    }
  }

// Strict owner-only variant — even admins can't update/delete others' docs.
export const isOwner =
  (field: string): Access =>
  ({ req }) => {
    const user = req.user
    if (!user) return false
    return {
      [field]: { equals: user.id },
    }
  }

// For the Users collection itself: users can update their own doc, admins can update any.
export const isSelfOrAdmin: Access = ({ req }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true
  return {
    id: { equals: user.id },
  }
}

// IDs of every user the viewer follows, deduped per request via React cache —
// a single page render or action can trigger several access checks that would
// otherwise each re-run this query. Keyed on (payload, userId) because req
// objects differ between Local API calls in the same request.
// Capped at 2000 (the feed's followee ceiling) so the generated IN() clause
// stays bounded instead of scaling with the user's social graph.
// pagination: false skips the COUNT query — access checks run once per
// access-controlled find, so a count on follows would double their cost.
const followedIdsByUser = cache(
  async (payload: PayloadRequest['payload'], userId: number): Promise<number[]> => {
    const follows = await payload.find({
      collection: 'follows',
      where: { follower: { equals: userId } },
      limit: 2000,
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    return follows.docs.map((follow) =>
      typeof follow.following === 'object' ? follow.following.id : follow.following,
    )
  },
)

const followedIds = (req: PayloadRequest): Promise<number[]> =>
  req.user ? followedIdsByUser(req.payload, req.user.id) : Promise.resolve([])

// IDs of the viewer's mutuals — users the viewer follows who also follow
// back. Reuses the cached followee list so the pair of access queries costs
// two finds per request instead of three; cached and capped like
// followedIdsByUser for the same reasons.
const mutualIdsByUser = cache(
  async (payload: PayloadRequest['payload'], userId: number): Promise<number[]> => {
    const [followed, followers] = await Promise.all([
      followedIdsByUser(payload, userId),
      payload.find({
        collection: 'follows',
        where: { following: { equals: userId } },
        limit: 2000,
        depth: 0,
        pagination: false,
        overrideAccess: true,
      }),
    ])
    const followerSet = new Set(
      followers.docs.map((follow) =>
        typeof follow.follower === 'object' ? follow.follower.id : follow.follower,
      ),
    )
    return followed
      .filter((id): id is number => typeof id === 'number' && followerSet.has(id))
      .slice(0, 2000)
  },
)

const mutualIds = (req: PayloadRequest): Promise<number[]> =>
  req.user ? mutualIdsByUser(req.payload, req.user.id) : Promise.resolve([])

// IDs of creators the viewer's fan subscriptions currently unlock — paid-
// through rows only (active or canceled-but-unexpired). Cached and capped
// like the follow lookups; a user realistically subscribes to few creators.
const subscribedCreatorIdsByUser = cache(
  async (payload: PayloadRequest['payload'], userId: number): Promise<number[]> => {
    const subs = await payload.find({
      collection: 'creator-subscriptions',
      where: {
        and: [
          { subscriber: { equals: userId } },
          { status: { in: ['active', 'canceled', 'past_due'] } },
          { expiresAt: { greater_than: new Date().toISOString() } },
        ],
      },
      limit: 2000,
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    return subs.docs.map((sub) =>
      typeof sub.creator === 'object' ? sub.creator.id : sub.creator,
    )
  },
)

const subscribedCreatorIds = (req: PayloadRequest): Promise<number[]> =>
  req.user ? subscribedCreatorIdsByUser(req.payload, req.user.id) : Promise.resolve([])

// For callers that don't have a PayloadRequest (e.g. the activities feed's
// own visibility mirror) — same cached lookup keyed on user id.
export const getSubscribedCreatorIds = (
  payload: PayloadRequest['payload'],
  userId: number,
): Promise<number[]> => subscribedCreatorIdsByUser(payload, userId)

// Per-doc variant for like/comment/save/report checks — does the viewer hold
// a paid-through subscription to this post's author?
const isAuthorOrSubscriber = async (req: PayloadRequest, authorId: number): Promise<boolean> => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin' || user.id === authorId) return true
  const rel = await req.payload.count({
    collection: 'creator-subscriptions',
    where: {
      and: [
        { subscriber: { equals: user.id } },
        { creator: { equals: authorId } },
        { status: { in: ['active', 'canceled', 'past_due'] } },
        { expiresAt: { greater_than: new Date().toISOString() } },
      ],
    },
    req,
  })
  return rel.totalDocs > 0
}

const findPost = async (req: PayloadRequest, postRef: unknown) => {
  const postId =
    typeof postRef === 'object' && postRef !== null ? (postRef as { id: number }).id : postRef
  if (typeof postId !== 'number') return null
  return req.payload.findByID({ collection: 'posts', id: postId, depth: 1, req })
}

const isAuthorOrFollower = async (req: PayloadRequest, authorId: number): Promise<boolean> => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin' || user.id === authorId) return true
  const follow = await req.payload.count({
    collection: 'follows',
    where: {
      and: [{ follower: { equals: user.id } }, { following: { equals: authorId } }],
    },
    req,
  })
  return follow.totalDocs > 0
}

// Mutual variant — the follows table has a unique (follower, following)
// index, so two matching rows means both directions exist.
const isAuthorOrMutual = async (req: PayloadRequest, authorId: number): Promise<boolean> => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin' || user.id === authorId) return true
  const rel = await req.payload.count({
    collection: 'follows',
    where: {
      or: [
        { and: [{ follower: { equals: user.id } }, { following: { equals: authorId } }] },
        { and: [{ follower: { equals: authorId } }, { following: { equals: user.id } }] },
      ],
    },
    req,
  })
  return rel.totalDocs >= 2
}

// Posts are public unless marked followers/mutuals/subscribers-only or the
// author's account is private. Followers-only posts need a follow; mutuals
// posts and everything by a private account need a mutual — both directions
// follow, which is also what QR connects create. Subscriber-only posts need
// a paid-through row in creator-subscriptions.
export const canReadPosts: Access = async ({ req }) => {
  const user = req.user
  if (user?.role === 'admin') return true

  const publicPosts: Where = {
    and: [
      { 'author.isPrivate': { not_equals: true } },
      { visibility: { not_in: ['followers', 'mutuals', 'subscribers'] } },
    ],
  }
  if (!user) return publicPosts

  const [followed, mutuals, subscribed] = await Promise.all([
    followedIds(req),
    mutualIds(req),
    subscribedCreatorIds(req),
  ])
  return {
    or: [
      publicPosts,
      {
        and: [
          { 'author.isPrivate': { not_equals: true } },
          // NULL visibility predates the field — those rows stay readable.
          {
            or: [
              { visibility: { not_in: ['mutuals', 'subscribers'] } },
              { visibility: { exists: false } },
            ],
          },
          { author: { in: [user.id, ...followed] } },
        ],
      },
      {
        and: [
          {
            or: [{ visibility: { equals: 'mutuals' } }, { 'author.isPrivate': { equals: true } }],
          },
          { author: { in: [user.id, ...mutuals] } },
        ],
      },
      {
        and: [
          { visibility: { equals: 'subscribers' } },
          { author: { in: [user.id, ...subscribed] } },
        ],
      },
    ],
  }
}

// Comments inherit visibility from their parent post.
export const canReadComments: Access = async ({ req }) => {
  const user = req.user
  if (user?.role === 'admin') return true

  const publicComments: Where = {
    and: [
      { 'post.author.isPrivate': { not_equals: true } },
      { 'post.visibility': { not_in: ['followers', 'mutuals', 'subscribers'] } },
    ],
  }
  if (!user) return publicComments

  const [followed, mutuals, subscribed] = await Promise.all([
    followedIds(req),
    mutualIds(req),
    subscribedCreatorIds(req),
  ])
  return {
    or: [
      publicComments,
      {
        and: [
          { 'post.author.isPrivate': { not_equals: true } },
          {
            or: [
              { 'post.visibility': { not_in: ['mutuals', 'subscribers'] } },
              { 'post.visibility': { exists: false } },
            ],
          },
          { 'post.author': { in: [user.id, ...followed] } },
        ],
      },
      {
        and: [
          {
            or: [
              { 'post.visibility': { equals: 'mutuals' } },
              { 'post.author.isPrivate': { equals: true } },
            ],
          },
          { 'post.author': { in: [user.id, ...mutuals] } },
        ],
      },
      {
        and: [
          { 'post.visibility': { equals: 'subscribers' } },
          { 'post.author': { in: [user.id, ...subscribed] } },
        ],
      },
    ],
  }
}

// Post owners control who can comment via commentPermission; followers-only
// posts also require a follow and private-account posts a mutual, regardless
// of that setting.
export const canComment: Access = async ({ req, data }) => {
  const user = req.user
  if (!user) return false

  const post = await findPost(req, data?.post)
  const author =
    post && typeof post.author === 'object' && post.author !== null ? post.author : null
  if (!post || !author) return false
  if (author.id === user.id) return true

  const permission = author.commentPermission ?? 'everyone'
  if (permission === 'off') return false

  // Subscriber-only posts can only be read (and so commented on) by fans
  // with a paid-through subscription to the author.
  if (post.visibility === 'subscribers') return isAuthorOrSubscriber(req, author.id)

  // Mutuals posts and posts on private accounts can only be read (and so
  // commented on) by mutuals.
  if (post.visibility === 'mutuals' || author.isPrivate) {
    return isAuthorOrMutual(req, author.id)
  }

  const restricted = permission === 'followers' || post.visibility === 'followers'
  if (!restricted) return true
  return isAuthorOrFollower(req, author.id)
}

// You can't like a post you can't see.
export const canLike: Access = async ({ req, data }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true

  const post = await findPost(req, data?.post)
  const author =
    post && typeof post.author === 'object' && post.author !== null ? post.author : null
  if (!post || !author) return false
  if (author.id === user.id) return true
  if (post.visibility === 'subscribers') return isAuthorOrSubscriber(req, author.id)
  if (post.visibility === 'mutuals' || author.isPrivate) return isAuthorOrMutual(req, author.id)
  if (post.visibility !== 'followers') return true
  return isAuthorOrFollower(req, author.id)
}

// Voting on a poll follows the same rule as liking — you can't vote on a
// post you can't see.
export const canVote: Access = canLike

const relIdOf = (value: unknown): number | null => {
  if (typeof value === 'number') return value
  if (typeof value === 'string') return Number(value)
  if (typeof value === 'object' && value !== null) {
    return Number((value as { id: number | string }).id)
  }
  return null
}

// Writing a testimonial is gated by the recipient's testimonialPermission —
// 'off' blocks everyone, and 'followers' (or a private account) requires the
// writer to follow the recipient, matching the comment rules.
export const canWriteTestimonial: Access = async ({ req, data }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true

  const recipientId = relIdOf(data?.recipient)
  if (!recipientId || recipientId === user.id) return false

  const recipient = await req.payload.findByID({
    collection: 'users',
    id: recipientId,
    depth: 0,
    req,
  })
  if (!recipient) return false

  const permission = recipient.testimonialPermission ?? 'everyone'
  if (permission === 'off') return false
  if (permission !== 'followers' && !recipient.isPrivate) return true
  return recipient.isPrivate
    ? isAuthorOrMutual(req, recipient.id)
    : isAuthorOrFollower(req, recipient.id)
}

// Approved testimonials follow the recipient's profile visibility (private
// profiles only show to mutuals); pending/rejected ones stay between the
// author and recipient. Anonymous readers only ever see approved testimonials
// on public, non-private profiles.
export const canReadTestimonials: Access = async ({ req }) => {
  const user = req.user
  if (user?.role === 'admin') return true

  const anonymousConstraint: Where = {
    and: [
      { status: { equals: 'approved' } },
      { 'recipient.isPrivate': { not_equals: true } },
      { 'recipient.publicProfile': { equals: true } },
    ],
  }
  if (!user) return anonymousConstraint

  const allowed = [user.id, ...(await mutualIds(req))]
  const approvedVisible: Where = {
    and: [
      { status: { equals: 'approved' } },
      { or: [{ 'recipient.isPrivate': { not_equals: true } }, { recipient: { in: allowed } }] },
    ],
  }
  const constraints: Where[] = [
    { author: { equals: user.id } },
    { recipient: { equals: user.id } },
    approvedVisible,
  ]
  return { or: constraints }
}

// Both parties can reach the document (edit content / change status / remove
// it); field-level access decides which fields each party may touch.
export const isTestimonialParty: Access = ({ req }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true
  const constraint: Where = {
    or: [{ author: { equals: user.id } }, { recipient: { equals: user.id } }],
  }
  return constraint
}

// Only the testimonial's author (or an admin) may edit its content.
export const isTestimonialAuthorField: FieldAccess = ({ req, doc }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true
  return relIdOf(doc?.author) === user.id
}

// Only the recipient (or an admin) may approve/reject a testimonial.
export const isTestimonialRecipientField: FieldAccess = ({ req, doc }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true
  return relIdOf(doc?.recipient) === user.id
}

// Saving follows the same visibility rule as liking, plus you can't save
// your own post.
export const canSave: Access = async ({ req, data }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true

  const post = await findPost(req, data?.post)
  const author =
    post && typeof post.author === 'object' && post.author !== null ? post.author : null
  if (!post || !author || author.id === user.id) return false
  if (post.visibility === 'subscribers') return isAuthorOrSubscriber(req, author.id)
  if (post.visibility === 'mutuals' || author.isPrivate) return isAuthorOrMutual(req, author.id)
  if (post.visibility !== 'followers') return true
  return isAuthorOrFollower(req, author.id)
}

// Reporting follows the same visibility rule as saving — you can only report
// a post you can read, and never your own.
export const canReport: Access = async ({ req, data }) => {
  const user = req.user
  if (!user) return false
  if (user.role === 'admin') return true

  const post = await findPost(req, data?.post)
  const author =
    post && typeof post.author === 'object' && post.author !== null ? post.author : null
  if (!post || !author || author.id === user.id) return false
  if (post.visibility === 'subscribers') return isAuthorOrSubscriber(req, author.id)
  if (post.visibility === 'mutuals' || author.isPrivate) return isAuthorOrMutual(req, author.id)
  if (post.visibility !== 'followers') return true
  return isAuthorOrFollower(req, author.id)
}
