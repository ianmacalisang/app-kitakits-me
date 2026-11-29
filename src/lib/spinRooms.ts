import type { Payload } from 'payload'

import type { SpinRoom, User } from '@/payload-types'

import type { MutualHead } from './mutuals'
import { avatarUrl, relId } from './serialize'
import type { SpinChoice, SpinOutcome } from './spin'

export interface SpinPlayer {
  user: MutualHead
  seatIndex: number
  /** This player's spin — they own the current turn. */
  isTurn: boolean
  /** The bottle is on them — they pick Truth or Dare and resolve it. */
  isTarget: boolean
}

export interface SpinGameData {
  state: 'lobby' | 'playing' | 'finished'
  round: number
  turnSeat: number
  /** Derived phase: spinning → choosing → prompting → performing → resolved. */
  phase: 'spinning' | 'choosing' | 'prompting' | 'performing' | 'resolved'
  players: SpinPlayer[]
  /** The player the bottle landed on — null while awaiting a spin. */
  target: MutualHead | null
  /** The landed player's pick — null until they choose. */
  choice: SpinChoice | null
  prompt: {
    text: string
    by: MutualHead | null
    source: 'deck' | 'custom'
    kind: SpinChoice
  } | null
  /** The landed player's verdict — null until they resolve it. */
  outcome: SpinOutcome | null
  /** The viewer's own seat index — null when they aren't seated this game. */
  mySeat: number | null
}

export interface SpinInviteData {
  user: MutualHead
  invitedBy: MutualHead | null
}

export interface SpinRoomData {
  id: number
  name: string
  status: 'open' | 'ended'
  hostId: number | null
  host: MutualHead | null
  members: MutualHead[]
  invites: SpinInviteData[]
  /** Users who knocked and are waiting on the host — host-only. */
  requests?: MutualHead[]
  game: SpinGameData
  serverNow: number
}

// What a non-member sees when they land on a room link — enough to render
// the "ask to join" gate without leaking room contents.
export interface SpinGateData {
  exists: boolean
  open: boolean
  name: string | null
  hostName: string | null
  /** A knock would be accepted — open room, not a party, mutual of the host. */
  canAsk: boolean
  /** A knock is already pending and unread by the host. */
  asked: boolean
}

export interface SpinRoomSummary {
  id: number
  name: string
  status: 'open' | 'ended'
  hostId: number | null
  members: MutualHead[]
  memberCount: number
  gameState: 'lobby' | 'playing' | 'finished'
  round: number
  /** Present on lobby invite cards — who sent the invite. */
  invitedBy: MutualHead | null
  /** Present on lobby discover cards — this user already knocked. */
  asked?: boolean
}

const toHead = (user: User | undefined | null): MutualHead | null =>
  user
    ? {
        id: user.id,
        name: user.name,
        username: user.username,
        avatarUrl: avatarUrl(user) ?? null,
      }
    : null

type SeatRow = { user?: number | User | null }
type PromptRow = {
  text?: string | null
  by?: number | User | null
  source?: string | null
  kind?: string | null
}

// Fetch every user referenced by a room (host, members, invitees, seats,
// prompt author, spin target) in one query and hand out MutualHeads — docs
// are loaded at depth 0 upstream, so this is the only population step.
async function headMap(payload: Payload, rooms: SpinRoom[]): Promise<Map<number, MutualHead>> {
  const ids = new Set<number>()
  for (const room of rooms) {
    for (const ref of [room.host, ...(room.members ?? [])]) {
      const id = relId(ref)
      if (id) ids.add(id)
    }
    for (const invite of room.invites ?? []) {
      for (const ref of [invite.user, invite.invitedBy]) {
        const id = relId(ref)
        if (id) ids.add(id)
      }
    }
    const game = room.game
    for (const seat of (game?.seats ?? []) as SeatRow[]) {
      const id = relId(seat.user)
      if (id) ids.add(id)
    }
    for (const ref of [game?.target, (game?.prompt as PromptRow | undefined)?.by]) {
      const id = relId(ref)
      if (id) ids.add(id)
    }
  }
  if (ids.size === 0) return new Map()

  const { docs } = await payload.find({
    collection: 'users',
    where: { id: { in: [...ids] } },
    limit: ids.size,
    depth: 1,
    overrideAccess: true,
  })
  const map = new Map<number, MutualHead>()
  for (const doc of docs) {
    const head = toHead(doc)
    if (head) map.set(head.id, head)
  }
  return map
}

export const spinDisplayName = (room: SpinRoom, hostName?: string | null) =>
  (typeof room.name === 'string' && room.name.trim()) ||
  `${hostName ?? 'Someone'}'s Spin the Bottle`

// Read the room's game group into the engine's state shape — seats as user
// ids, prompt and outcome in their wire form.
export const spinEngineState = (room: SpinRoom) => {
  const game = room.game
  const seats = ((game?.seats ?? []) as SeatRow[])
    .map((s) => relId(s.user))
    .filter((id): id is number => id !== null)
  const prompt = game?.prompt as PromptRow | undefined
  const kind = prompt?.kind === 'dare' ? ('dare' as const) : ('truth' as const)
  const usedPrompts = Array.isArray(game?.usedPrompts)
    ? game.usedPrompts.filter((k): k is string => typeof k === 'string')
    : []
  return {
    seats,
    turnSeat: game?.turnSeat ?? 0,
    target: relId(game?.target),
    choice: game?.choice === 'truth' || game?.choice === 'dare' ? game.choice : null,
    prompt:
      typeof prompt?.text === 'string' && prompt.text
        ? {
            text: prompt.text,
            by: relId(prompt.by),
            source: prompt.source === 'custom' ? ('custom' as const) : ('deck' as const),
            kind,
          }
        : null,
    outcome: game?.outcome === 'done' || game?.outcome === 'pass' ? game.outcome : null,
    usedPrompts,
  }
}

// Per-player serialization — nothing is hidden in this game (the prompt is
// spoken to the whole circle), so members see the full state.
export async function serializeSpinRoom(
  payload: Payload,
  room: SpinRoom,
  forUser: User,
): Promise<SpinRoomData> {
  const heads = await headMap(payload, [room])
  const hostId = relId(room.host)
  const state = spinEngineState(room)
  const game = room.game
  const mySeat = state.seats.indexOf(forUser.id)

  const phase: SpinGameData['phase'] =
    state.target === null
      ? 'spinning'
      : state.choice === null
        ? 'choosing'
        : state.prompt === null
          ? 'prompting'
          : state.outcome === null
            ? 'performing'
            : 'resolved'

  return {
    id: room.id,
    name: spinDisplayName(room, heads.get(hostId ?? -1)?.name),
    status: room.status === 'ended' ? 'ended' : 'open',
    hostId,
    host: heads.get(hostId ?? -1) ?? null,
    members: (room.members ?? [])
      .map((m) => heads.get(relId(m) ?? -1))
      .filter((m): m is MutualHead => Boolean(m)),
    invites: (room.invites ?? [])
      .map((invite) => {
        const user = heads.get(relId(invite.user) ?? -1)
        return user ? { user, invitedBy: heads.get(relId(invite.invitedBy) ?? -1) ?? null } : null
      })
      .filter((i): i is SpinInviteData => Boolean(i)),
    game: {
      state: game?.state === 'playing' || game?.state === 'finished' ? game.state : 'lobby',
      round: game?.round ?? 0,
      turnSeat: state.turnSeat,
      phase,
      players: state.seats.map((userId, seatIndex) => ({
        user: heads.get(userId) ?? { id: userId, name: 'Player', username: '', avatarUrl: null },
        seatIndex,
        isTurn: game?.state === 'playing' && seatIndex === state.turnSeat,
        isTarget: game?.state === 'playing' && userId === state.target,
      })),
      target: state.target !== null ? (heads.get(state.target) ?? null) : null,
      choice: state.choice,
      prompt: state.prompt
        ? {
            text: state.prompt.text,
            by: state.prompt.by !== null ? (heads.get(state.prompt.by) ?? null) : null,
            source: state.prompt.source,
            kind: state.prompt.kind,
          }
        : null,
      outcome: state.outcome,
      mySeat: game?.state !== 'lobby' && mySeat !== -1 ? mySeat : null,
    },
    serverNow: Date.now(),
  }
}

export async function serializeSpinSummary(
  payload: Payload,
  room: SpinRoom,
  forUserId?: number | null,
): Promise<SpinRoomSummary> {
  const heads = await headMap(payload, [room])
  const hostId = relId(room.host)
  const members = (room.members ?? [])
    .map((m) => heads.get(relId(m) ?? -1))
    .filter((m): m is MutualHead => Boolean(m))
  // When the summary is rendered for an invitee, surface who sent it.
  const myInvite = (room.invites ?? []).find((i) => relId(i.user) === forUserId)
  return {
    id: room.id,
    name: spinDisplayName(room, heads.get(hostId ?? -1)?.name),
    status: room.status === 'ended' ? 'ended' : 'open',
    hostId,
    members,
    memberCount: members.length,
    gameState:
      room.game?.state === 'playing' || room.game?.state === 'finished'
        ? room.game.state
        : 'lobby',
    round: room.game?.round ?? 0,
    invitedBy: heads.get(relId(myInvite?.invitedBy) ?? -1) ?? null,
  }
}

// Rooms a user is a party to, for reads and live-event fan-out targets.
export const spinRoomMemberIds = (room: SpinRoom): number[] => {
  const ids = new Set<number>()
  for (const ref of room.members ?? []) {
    const id = relId(ref)
    if (id) ids.add(id)
  }
  return [...ids]
}
