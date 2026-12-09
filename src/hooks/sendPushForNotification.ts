import type { CollectionAfterChangeHook } from 'payload'

import { sendPushToUser, type PushKind, type PushPayload } from '../lib/push'
import { snippet } from '../lib/serialize'

// Notification type → the settings toggle that gates its push. Types added
// later fall back to 'other', which has no toggle and is always delivered.
const PUSH_KIND_BY_TYPE: Record<string, PushKind> = {
  like: 'likes',
  comment: 'comments',
  reply: 'comments',
  follow: 'follows',
  testimonial: 'testimonials',
  badge: 'badges',
  hangout_invite: 'hangouts',
  hangout_request: 'hangouts',
}

const idOf = (value: unknown): number | null => {
  if (typeof value === 'number') return value
  if (typeof value === 'string') return Number(value)
  if (typeof value === 'object' && value !== null) {
    return Number((value as { id: number | string }).id)
  }
  return null
}

const isObj = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

// Deep link the native shell opens when the push is tapped. Mirrors the
// click routing in NotificationsView — posts open in an overlay there, so
// like/comment pushes land on /home where the notification menu lives.
const urlFor = (doc: Record<string, unknown>, actorUsername?: string): string => {
  const type = doc.type
  if (type === 'follow' || type === 'badge') {
    return actorUsername ? `/profile/${actorUsername}` : '/home'
  }
  if (type === 'testimonial') return '/testimonials'
  if (type === 'hangout_invite' || type === 'hangout_request') {
    const card = idOf(doc.cardRoom)
    const nhie = idOf(doc.nhieRoom)
    const spin = idOf(doc.spinRoom)
    const videoke = idOf(doc.videokeRoom)
    if (card) return `/hangouts/cards/${card}`
    if (nhie) return `/hangouts/nhie/${nhie}`
    if (spin) return `/hangouts/spin/${spin}`
    if (videoke) return `/hangouts/videoke/${videoke}`
    return '/hangouts'
  }
  return '/home'
}

// Anonymous-name fallbacks per hangout app, matching the room naming in
// NotificationsView ("Juan's videoke", "Maria's card game", …).
const ROOM_LABEL: Record<string, string> = {
  cardRoom: 'card game',
  nhieRoom: 'Never Have I Ever',
  spinRoom: 'Spin the Bottle',
  videokeRoom: 'videoke',
}

// Everything bodyFor needs, gathered best-effort from the notification's
// relationships — a missing row degrades the push to its plain action line.
type PushContext = {
  actorName: string
  actorUsername?: string
  postSnippet?: string
  postKind?: 'photo' | 'video'
  commentSnippet?: string
  testimonialSnippet?: string
  // Same rule as toNotificationData: the actor being the testimonial's
  // author means "they wrote you one", otherwise they approved yours.
  testimonialEvent?: 'received' | 'approved'
  badgeName?: string
  roomName?: string
}

// The push title is the actor — the OS already brands the notification with
// the app name, so "who" is the scannable part. Badge notifications are
// self-actor (recipient === actor), so they get a label instead.
const titleFor = (doc: Record<string, unknown>, ctx: PushContext): string =>
  doc.type === 'badge' ? 'New badge' : ctx.actorName

// Body copy mirrors NotificationsView's notificationText, with the actor in
// the title and a quoted snippet carrying the content preview.
const bodyFor = (doc: Record<string, unknown>, ctx: PushContext): string => {
  const { actorName } = ctx
  switch (doc.type) {
    case 'like':
      if (ctx.postSnippet) return `${actorName} liked your post: “${ctx.postSnippet}”`
      return `${actorName} liked your ${ctx.postKind ?? 'post'}`
    case 'comment':
      return ctx.commentSnippet
        ? `${actorName} commented: “${ctx.commentSnippet}”`
        : `${actorName} commented on your post`
    case 'reply':
      return ctx.commentSnippet
        ? `${actorName} replied: “${ctx.commentSnippet}”`
        : `${actorName} replied to your comment`
    case 'follow':
      return `${actorName} started following you`
    case 'testimonial':
      if (ctx.testimonialEvent === 'approved') return `${actorName} approved your testimonial`
      return ctx.testimonialSnippet
        ? `${actorName} wrote you a testimonial: “${ctx.testimonialSnippet}”`
        : `${actorName} wrote you a testimonial`
    case 'badge':
      return ctx.badgeName
        ? `You earned the “${ctx.badgeName}” badge`
        : 'You earned a new badge'
    case 'hangout_invite':
      return `${actorName} invited you to ${ctx.roomName ?? 'a'} hangout`
    case 'hangout_request':
      return ctx.roomName
        ? `${actorName} asked to join your ${ctx.roomName} hangout`
        : `${actorName} asked to join your hangout`
    case 'tag':
      if (ctx.commentSnippet)
        return `${actorName} mentioned you in a comment: “${ctx.commentSnippet}”`
      return ctx.postSnippet
        ? `${actorName} tagged you in a post: “${ctx.postSnippet}”`
        : `${actorName} tagged you in a post`
    case 'report':
      return ctx.postSnippet
        ? `${actorName} reported a post: “${ctx.postSnippet}”`
        : `${actorName} reported a post`
    default:
      return `${actorName} sent you a notification`
  }
}

// Fires on every notifications create — catches all the per-type
// create*Notification hooks uniformly. Push is best-effort: failures log but
// never roll back the notification write.
export const sendPushForNotification: CollectionAfterChangeHook = async ({
  doc,
  req,
  operation,
}) => {
  if (operation !== 'create') return

  const recipientId = idOf(doc.recipient)
  const actorId = idOf(doc.actor)
  if (!recipientId) return

  const postId = idOf(doc.post)
  const commentId = idOf(doc.comment)
  const testimonialId = idOf(doc.testimonial)
  const badgeId = idOf(doc.badge)
  const roomKey = (['cardRoom', 'nhieRoom', 'spinRoom', 'videokeRoom'] as const).find((key) =>
    idOf(doc[key]),
  )
  const roomId = roomKey ? idOf(doc[roomKey]) : null
  const roomCollection =
    roomKey === 'cardRoom'
      ? 'card-rooms'
      : roomKey === 'nhieRoom'
        ? 'nhie-rooms'
        : roomKey === 'spinRoom'
          ? 'spin-rooms'
          : 'videoke-rooms'

  // One batched round of lookups — only the relationships this notification
  // actually sets get fetched. depth: 1 on the room populates its host so
  // unnamed rooms can fall back to "{host}'s videoke" like the in-app list.
  const [actor, post, comment, testimonial, badge, room] = await Promise.all([
    actorId
      ? req.payload
          .findByID({ collection: 'users', id: actorId, depth: 0, req })
          .catch(() => null)
      : null,
    postId
      ? req.payload
          .findByID({ collection: 'posts', id: postId, depth: 0, req })
          .catch(() => null)
      : null,
    commentId
      ? req.payload
          .findByID({ collection: 'comments', id: commentId, depth: 0, req })
          .catch(() => null)
      : null,
    testimonialId
      ? req.payload
          .findByID({ collection: 'testimonials', id: testimonialId, depth: 0, req })
          .catch(() => null)
      : null,
    badgeId
      ? req.payload
          .findByID({ collection: 'badges', id: badgeId, depth: 0, req })
          .catch(() => null)
      : null,
    roomId
      ? req.payload
          .findByID({ collection: roomCollection, id: roomId, depth: 1, req })
          .catch(() => null)
      : null,
  ])

  const ctx: PushContext = {
    actorName:
      (isObj(actor) && ((actor.name as string) || (actor.username as string))) || 'Someone',
    actorUsername: isObj(actor) ? (actor.username as string) || undefined : undefined,
    postSnippet: snippet(post),
    commentSnippet: snippet(comment),
    testimonialSnippet: snippet(testimonial),
    badgeName: isObj(badge) && typeof badge.name === 'string' ? badge.name : undefined,
  }

  // Media-only posts have no content to quote — say what was liked instead.
  if (!ctx.postSnippet && isObj(post)) {
    if (Array.isArray(post.image) && post.image.length > 0) ctx.postKind = 'photo'
    else if (post.video) ctx.postKind = 'video'
  }

  if (testimonial && actorId) {
    ctx.testimonialEvent = idOf(testimonial.author) === actorId ? 'received' : 'approved'
  }

  if (room && roomKey) {
    const hostName = isObj(room.host) && room.host.name ? String(room.host.name) : 'Someone'
    ctx.roomName =
      (typeof room.name === 'string' && room.name.trim()) ||
      `${hostName}'s ${ROOM_LABEL[roomKey]}`
  }

  const message: PushPayload = {
    title: titleFor(doc, ctx),
    body: bodyFor(doc, ctx),
    url: urlFor(doc, ctx.actorUsername),
  }

  const kind: PushKind = PUSH_KIND_BY_TYPE[String(doc.type)] ?? 'other'
  await sendPushToUser(req.payload, recipientId, kind, message).catch((err) => {
    req.payload.logger.error({ err, msg: 'Push send failed', notificationId: doc.id })
  })
}
