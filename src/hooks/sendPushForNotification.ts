import type { CollectionAfterChangeHook } from 'payload'

import { sendPushToUser, type PushKind, type PushPayload } from '../lib/push'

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

const bodyFor = (
  doc: Record<string, unknown>,
  actorName: string,
  roomName?: string,
): string => {
  switch (doc.type) {
    case 'like':
      return `${actorName} liked your post`
    case 'comment':
      return `${actorName} commented on your post`
    case 'reply':
      return `${actorName} replied to your comment`
    case 'follow':
      return `${actorName} started following you`
    case 'testimonial':
      return `${actorName} sent you a testimonial update`
    case 'badge':
      return 'You earned a new badge'
    case 'hangout_invite':
      return `${actorName} invited you to ${roomName ?? 'a'} hangout`
    case 'hangout_request':
      return roomName
        ? `${actorName} asked to join your ${roomName} hangout`
        : `${actorName} asked to join your hangout`
    case 'tag':
      return `${actorName} tagged you in a post`
    case 'report':
      return `${actorName} reported a post`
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

  let actorName = 'Someone'
  let actorUsername: string | undefined
  if (actorId) {
    const actor = await req.payload
      .findByID({ collection: 'users', id: actorId, depth: 0, req })
      .catch(() => null)
    if (actor) {
      actorName = actor.name || actor.username || actorName
      actorUsername = actor.username || undefined
    }
  }

  // Hangout pushes name the room like the in-app list does.
  let roomName: string | undefined
  for (const key of ['cardRoom', 'nhieRoom', 'spinRoom', 'videokeRoom'] as const) {
    const roomId = idOf(doc[key])
    if (!roomId) continue
    const collection =
      key === 'cardRoom'
        ? 'card-rooms'
        : key === 'nhieRoom'
          ? 'nhie-rooms'
          : key === 'spinRoom'
            ? 'spin-rooms'
            : 'videoke-rooms'
    const room = await req.payload
      .findByID({ collection, id: roomId, depth: 0, req })
      .catch(() => null)
    if (room && typeof room.name === 'string' && room.name.trim()) roomName = room.name
  }

  const message: PushPayload = {
    title: 'Kitakits',
    body: bodyFor(doc, actorName, roomName),
    url: urlFor(doc, actorUsername),
  }

  const kind: PushKind = PUSH_KIND_BY_TYPE[String(doc.type)] ?? 'other'
  await sendPushToUser(req.payload, recipientId, kind, message).catch((err) => {
    req.payload.logger.error({ err, msg: 'Push send failed', notificationId: doc.id })
  })
}
