import { SignJWT } from 'jose'

import type { User, VideokeQueueItem, VideokeRoom } from '@/payload-types'

import { relId } from './serialize'

// LiveKit voice for hangout rooms. The SFU is self-hosted (deploy/livekit) and
// clients connect straight to it — the app only mints access tokens, which are
// plain HS256 JWTs (LiveKit's documented format) signed with the API secret,
// so no server SDK is needed. A token scopes the member to one
// `{kind}-{roomId}` room; `canPublish` is the real mic gate — videoke limits
// it to the host and current singer, while cards and nhie let everyone talk.
const TOKEN_TTL_SECONDS = 4 * 60 * 60

// Voice rooms are namespaced per hangout app — `videoke-3`, `cards-3`, and
// `spin-3` are distinct SFU rooms even though all flow through mintVoiceToken.
export type VoiceRoomKind = 'videoke' | 'cards' | 'nhie' | 'spin'

export const livekitRoomName = (roomId: number, kind: VoiceRoomKind = 'videoke') =>
  `${kind}-${roomId}`

// Who may hold the mic right now: the host plus whoever queued the currently
// playing song. One entry when they're the same person, or when the stage is
// idle (host only).
export const micHolderIds = (room: VideokeRoom, items: VideokeQueueItem[]): Set<number> => {
  const allowed = new Set<number>()
  const hostId = relId(room.host)
  if (hostId) allowed.add(hostId)
  const picker = items.find((i) => i.id === relId(room.playback?.item))
  const pickerId = picker ? relId(picker.addedBy) : null
  if (pickerId) allowed.add(pickerId)
  return allowed
}

export const livekitConfigured = () =>
  Boolean(
    process.env.LIVEKIT_API_KEY &&
    process.env.LIVEKIT_API_SECRET &&
    process.env.NEXT_PUBLIC_LIVEKIT_URL,
  )

export async function mintVoiceToken(
  user: User,
  roomId: number,
  canPublish: boolean,
  kind: VoiceRoomKind = 'videoke',
): Promise<{ token: string; url: string; expiresAt: number }> {
  const apiKey = process.env.LIVEKIT_API_KEY
  const apiSecret = process.env.LIVEKIT_API_SECRET
  const url = process.env.NEXT_PUBLIC_LIVEKIT_URL
  if (!apiKey || !apiSecret || !url) throw new Error('LiveKit is not configured.')

  const expiresAt = Date.now() + TOKEN_TTL_SECONDS * 1000
  const token = await new SignJWT({
    sub: String(user.id),
    name: user.name,
    video: {
      roomJoin: true,
      room: livekitRoomName(roomId, kind),
      canPublish,
      canSubscribe: true,
    },
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(apiKey)
    .setIssuedAt()
    .setNotBefore('0s')
    .setExpirationTime(expiresAt / 1000)
    // See mintChatTicket — Buffer keeps this a node-realm Uint8Array.
    .sign(Buffer.from(apiSecret, 'utf8'))

  return { token, url, expiresAt }
}

// Server-API credential — LiveKit's Twirp endpoints reject Basic auth; they
// want a Bearer access token with a roomAdmin grant scoped to the target room
// (same HS256 signing as participant tokens, different claims). Short-lived
// like the SDKs' authHeader tokens since it's minted per sync.
const mintRoomAdminToken = (room: string, apiKey: string, apiSecret: string) =>
  new SignJWT({ video: { roomAdmin: true, room } })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(apiKey)
    .setIssuedAt()
    .setNotBefore('0s')
    .setExpirationTime('10m')
    .sign(Buffer.from(apiSecret, 'utf8'))

// Flip publish rights on already-connected participants — the token grant is
// fixed at join time, so when the song (and therefore the singer) changes the
// SFU must be told directly. Twirp endpoint, Bearer roomAdmin JWT; revoking
// canPublish unpublishes their mic track. Best-effort: a member who isn't
// connected just returns an error we warn on and ignore.
export async function updateVoicePublishers(
  roomId: number,
  memberIds: number[],
  publishableIds: ReadonlySet<number>,
): Promise<void> {
  const apiKey = process.env.LIVEKIT_API_KEY
  const apiSecret = process.env.LIVEKIT_API_SECRET
  const wsUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL
  if (!apiKey || !apiSecret || !wsUrl) return

  const base = wsUrl.replace(/^ws/, 'http')
  const room = livekitRoomName(roomId)
  const auth = `Bearer ${await mintRoomAdminToken(room, apiKey, apiSecret)}`
  await Promise.allSettled(
    memberIds.map((id) =>
      fetch(`${base}/twirp/livekit.RoomService/UpdateParticipant`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: auth },
        body: JSON.stringify({
          room,
          identity: String(id),
          permission: {
            canSubscribe: true,
            canPublish: publishableIds.has(id),
            canPublishData: false,
          },
        }),
      }).then((res) => {
        // Silent misses here are how this whole path broke once already —
        // keep a one-line trace so a future regression isn't invisible.
        if (!res.ok) console.warn(`[livekit] UpdateParticipant ${id} → ${res.status}`)
      }),
    ),
  )
}
