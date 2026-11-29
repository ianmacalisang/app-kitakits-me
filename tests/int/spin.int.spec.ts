// Spin the Bottle room collection + serialization + engine tests.
// Node env — Payload's server-only deps misbehave under jsdom. Server actions
// aren't invoked directly (getCurrentUser needs a request context), so this
// spec drives the same Payload operations the actions rely on: create hooks,
// read access gating, the per-player serializer, and the pure game engine.

// @vitest-environment node

import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import { getFollowingActivities } from '@/lib/activities'
import { getFollowGraph } from '@/lib/followGraph'
import { openHangoutOf } from '@/lib/hangouts'
import {
  advanceSpin,
  applyChoice,
  applyOutcome,
  applySpin,
  dealGame,
  DARE_PROMPTS,
  isFinished,
  nextSeat,
  pickDeckPrompt,
  removePlayer,
  setCustomPrompt,
  skipSpin,
  TRUTH_PROMPTS,
  turnOwnerId,
  type SpinState,
} from '@/lib/spin'
import { serializeSpinRoom, spinEngineState } from '@/lib/spinRooms'
import { relId, toNotificationData } from '@/lib/serialize'
import type { SpinRoom, User } from '@/payload-types'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
let alice: User
let bob: User
let carol: User
let room: SpinRoom

const mkUser = (tag: string, name: string, stamp: number) =>
  payload.create({
    collection: 'users',
    data: {
      email: `sp${tag}${stamp}@test.dev`,
      password: 'password123',
      name,
      username: `sp${tag}${stamp}`.slice(0, 30),
      role: 'user',
    },
  })

// A fresh two-player deal — bottle waiting on user 1's spin.
const dealt = (over: Partial<SpinState> = {}): SpinState => ({
  seats: [1, 2],
  turnSeat: 0,
  target: null,
  choice: null,
  prompt: null,
  outcome: null,
  usedPrompts: [],
  ...over,
})

// A landed bottle awaiting the target's truth/dare pick.
const landed = (over: Partial<SpinState> = {}): SpinState =>
  dealt({ target: 2, ...over })

// A full exchange waiting on the target's verdict.
const prompting = (over: Partial<SpinState> = {}): SpinState =>
  dealt({
    target: 2,
    choice: 'dare',
    prompt: { text: 'kumanta ng birthday song', by: 1, source: 'custom', kind: 'dare' },
    ...over,
  })

describe('Spin engine', () => {
  it('deals the seats and hands the bottle to the first seat', () => {
    const state = dealGame([11, 22, 33])
    expect(state.seats).toEqual([11, 22, 33])
    expect(state.turnSeat).toBe(0)
    expect(turnOwnerId(state)).toBe(11)
    expect(state.target).toBeNull()
    expect(state.usedPrompts).toEqual([])
    expect(isFinished(state)).toBe(false)
  })

  it('only the turn owner can spin, and the bottle never lands on them', () => {
    expect(applySpin(dealt(), 2)).toBeNull() // not your spin
    expect(applySpin(dealt({ seats: [1] }), 1)).toBeNull() // needs 2+ seats
    const rng = () => 0 // first index of the non-spinner pool
    const spun = applySpin(dealt(), 1, rng)
    expect(spun).not.toBeNull()
    expect(spun!.target).toBe(2) // pool only holds seat 1 (user 2)
    expect(applySpin(spun!, 1, rng)).toBeNull() // already landed
  })

  it('lets only the landed player pick truth or dare, once', () => {
    expect(applyChoice(dealt(), 2, 'truth')).toBeNull() // bottle hasn't landed
    expect(applyChoice(landed(), 1, 'truth')).toBeNull() // not the target
    expect(applyChoice(landed(), 2, 'bogus' as 'truth')).toBeNull()
    const picked = applyChoice(landed(), 2, 'dare')
    expect(picked!.choice).toBe('dare')
    expect(applyChoice(picked!, 2, 'truth')).toBeNull() // already picked
  })

  it('draws deck prompts of the chosen kind without repeating', () => {
    const rng = () => 0
    const chosen = applyChoice(landed(), 2, 'truth')!
    expect(pickDeckPrompt(dealt(), 1)).toBeNull() // no choice yet
    const first = pickDeckPrompt(chosen, 1, rng)!
    expect(first.prompt.text).toBe(TRUTH_PROMPTS[0])
    expect(first.prompt.kind).toBe('truth')
    expect(first.prompt.by).toBe(1)
    expect(first.state.usedPrompts).toEqual(['truth:0'])
    // A second truth draw skips the used key; a dare draw uses its own deck.
    const second = pickDeckPrompt({ ...first.state, prompt: null }, 2, rng)!
    expect(second.prompt.text).toBe(TRUTH_PROMPTS[1])
    const dared = applyChoice(landed(), 2, 'dare')!
    const dareDraw = pickDeckPrompt(dared, 1, rng)!
    expect(dareDraw.prompt.text).toBe(DARE_PROMPTS[0])
    expect(dareDraw.state.usedPrompts).toEqual(['dare:0'])
  })

  it('recycles a deck once every prompt of that kind is used', () => {
    const chosen = applyChoice(landed(), 2, 'truth')!
    const state: SpinState = {
      ...chosen,
      usedPrompts: TRUTH_PROMPTS.map((_, i) => `truth:${i}`),
    }
    const drawn = pickDeckPrompt(state, 1, () => 0)!
    expect(drawn.prompt.text).toBe(TRUTH_PROMPTS[0])
  })

  it('accepts a custom prompt from the spinner once a choice is made', () => {
    expect(setCustomPrompt(dealt(), 'hello', 1)).toBeNull() // no choice yet
    const chosen = applyChoice(landed(), 2, 'dare')!
    const next = setCustomPrompt(chosen, 'gumaya ng tawa ni bob', 1)!
    expect(next.prompt).toEqual({
      text: 'gumaya ng tawa ni bob',
      by: 1,
      source: 'custom',
      kind: 'dare',
    })
    expect(setCustomPrompt(next, 'isa pa', 1)).toBeNull() // prompt already set
  })

  it('only the landed player resolves, and only once a prompt is up', () => {
    expect(applyOutcome(dealt(), 2, 'done')).toBeNull() // no prompt
    expect(applyOutcome(prompting(), 1, 'done')).toBeNull() // not the target
    const resolved = applyOutcome(prompting(), 2, 'pass')!
    expect(resolved.outcome).toBe('pass')
    expect(applyOutcome(resolved, 2, 'done')).toBeNull() // already resolved
  })

  it('advances the bottle to the next seat once the exchange resolves', () => {
    const resolved = applyOutcome(prompting(), 2, 'done')!
    const next = advanceSpin(resolved)!
    expect(next.turnSeat).toBe(1)
    expect(next.target).toBeNull()
    expect(next.choice).toBeNull()
    expect(next.prompt).toBeNull()
    expect(next.outcome).toBeNull()
    expect(nextSeat(next, next.turnSeat)).toBe(0) // wraps around
  })

  it('refuses to advance mid-exchange', () => {
    expect(advanceSpin(prompting())).toBeNull()
    expect(advanceSpin(landed())).toBeNull()
    expect(advanceSpin(dealt())).toBeNull()
  })

  it('skips an idle spinner but not a live exchange', () => {
    const skipped = skipSpin(dealt({ seats: [1, 2, 3] }))!
    expect(skipped.turnSeat).toBe(1)
    expect(skipSpin(skipSpin(skipped)!)!.turnSeat).toBe(0) // wraps
    expect(skipSpin(landed())).toBeNull() // bottle already landed
  })

  it('drops a leaver’s seat and resets an exchange they were part of', () => {
    // The landed player walks mid-exchange — the exchange dies with them.
    const { state: targetGone, reset: resetOnTarget } = removePlayer(
      prompting({ seats: [1, 2, 3], target: 3 }),
      3,
    )
    expect(resetOnTarget).toBe(true)
    expect(targetGone.seats).toEqual([1, 2])
    expect(targetGone.target).toBeNull()
    expect(targetGone.prompt).toBeNull()

    // The spinner walks mid-exchange — same reset, turn lands on the seat
    // that slid into the slot.
    const { state: spinnerGone, reset: resetOnSpinner } = removePlayer(
      prompting({ seats: [1, 2, 3], target: 3 }),
      1,
    )
    expect(resetOnSpinner).toBe(true)
    expect(spinnerGone.seats).toEqual([2, 3])
    expect(spinnerGone.seats[spinnerGone.turnSeat]).toBe(2)

    // A bystander leaving a RESOLVED exchange keeps the reveal.
    const resolved = prompting({ seats: [1, 2, 3], target: 3, outcome: 'done' })
    const { state: kept, reset: noReset } = removePlayer(resolved, 2)
    expect(noReset).toBe(false)
    expect(kept.seats).toEqual([1, 3])
    expect(kept.target).toBe(3)
    expect(kept.outcome).toBe('done')
  })

  it('marks the game finished when the circle drops below two seats', () => {
    const { state } = removePlayer(dealt(), 2)
    expect(state.seats).toEqual([1])
    expect(isFinished(state)).toBe(true)
  })
})

describe('Spin rooms', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const stamp = Date.now()
    alice = await mkUser('alice', 'Alice', stamp)
    bob = await mkUser('bob', 'Bob', stamp)
    carol = await mkUser('carol', 'Carol', stamp)
  }, 120_000)

  afterAll(async () => {
    if (!payload || !alice) return
    const ids = [alice, bob, carol].filter(Boolean).map((u) => u.id)
    const rooms = await payload.find({
      collection: 'spin-rooms',
      where: {
        or: [
          { host: { in: ids } },
          { members: { contains: ids[0] } },
          { members: { contains: ids[1] } },
          { members: { contains: ids[2] } },
        ],
      },
      limit: 100,
      depth: 0,
    })
    const roomIds = rooms.docs.map((r) => r.id)
    await payload.delete({
      collection: 'notifications',
      where: { or: [{ recipient: { in: ids } }, { actor: { in: ids } }] },
    })
    if (roomIds.length) {
      await payload.delete({ collection: 'hangout-joins', where: { spinRoom: { in: roomIds } } })
    }
    await payload.delete({ collection: 'spin-rooms', where: { host: { in: ids } } })
    await payload.delete({ collection: 'videoke-rooms', where: { host: { in: ids } } })
    for (const id of ids) {
      await payload.delete({ collection: 'users', id })
    }
  }, 60_000)

  it('forces the creator into host + sole member on create', async () => {
    room = await payload.create({
      collection: 'spin-rooms',
      data: {
        // Spoofed values — beforeValidate must overwrite them with alice.
        host: bob.id,
        members: [bob.id],
        invites: [{ user: carol.id, invitedBy: bob.id }],
        status: 'ended',
        name: 'Test circle',
        game: { state: 'lobby' },
      },
      user: alice,
      overrideAccess: false,
    })
    expect(relId(room.host)).toBe(alice.id)
    expect((room.members as number[]).map(relId)).toEqual([alice.id])
    expect(room.invites ?? []).toHaveLength(0)
    expect(room.status).toBe('open')
    expect(room.game?.state).toBe('lobby')
  })

  it('blocks reads for outsiders', async () => {
    const visible = await payload.find({
      collection: 'spin-rooms',
      where: { id: { equals: room.id } },
      user: bob,
      overrideAccess: false,
    })
    expect(visible.totalDocs).toBe(0)
    await expect(
      payload.findByID({
        collection: 'spin-rooms',
        id: room.id,
        user: bob,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('an invitee can read the room before accepting', async () => {
    room = await payload.update({
      collection: 'spin-rooms',
      id: room.id,
      data: {
        invites: [{ user: bob.id, invitedBy: alice.id, invitedAt: new Date().toISOString() }],
      },
      overrideAccess: true,
    })
    const read = await payload.findByID({
      collection: 'spin-rooms',
      id: room.id,
      user: bob,
      overrideAccess: false,
    })
    expect(read.id).toBe(room.id)
    await expect(
      payload.findByID({
        collection: 'spin-rooms',
        id: room.id,
        user: carol,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('serializes the exchange into per-player phase + flags', async () => {
    // Deal a 2-player game mid-exchange — bottle on bob, dare prompt up.
    room = await payload.update({
      collection: 'spin-rooms',
      id: room.id,
      data: {
        members: [alice.id, bob.id],
        invites: [],
        game: {
          state: 'playing',
          round: 1,
          seats: [{ user: alice.id }, { user: bob.id }],
          turnSeat: 0,
          target: bob.id,
          choice: 'dare',
          prompt: { text: 'kumanta ng birthday song', by: alice.id, source: 'deck', kind: 'dare' },
          outcome: null,
          usedPrompts: ['dare:0'],
        },
      },
      overrideAccess: true,
    })

    const view = await serializeSpinRoom(payload, room, bob)
    expect(view.game.state).toBe('playing')
    expect(view.game.phase).toBe('performing')
    expect(view.game.mySeat).toBe(1)
    expect(view.game.target?.id).toBe(bob.id)
    expect(view.game.choice).toBe('dare')
    expect(view.game.prompt?.text).toBe('kumanta ng birthday song')
    expect(view.game.prompt?.kind).toBe('dare')
    expect(view.game.prompt?.by?.id).toBe(alice.id)
    const alicePod = view.game.players.find((p) => p.user.id === alice.id)
    const bobPod = view.game.players.find((p) => p.user.id === bob.id)
    expect(alicePod?.isTurn).toBe(true) // still alice's spin — she supplies the prompt
    expect(alicePod?.isTarget).toBe(false)
    expect(bobPod?.isTarget).toBe(true)
  })

  it('derives the earlier and later phases from the same state fields', async () => {
    // Bottle still spinning — no target yet.
    room = await payload.update({
      collection: 'spin-rooms',
      id: room.id,
      data: {
        game: {
          ...room.game,
          target: null,
          choice: null,
          prompt: { text: null, by: null, source: 'deck', kind: 'truth' },
          outcome: null,
        },
      },
      overrideAccess: true,
    })
    let view = await serializeSpinRoom(payload, room, bob)
    expect(view.game.phase).toBe('spinning')

    // Landed, choosing.
    room = await payload.update({
      collection: 'spin-rooms',
      id: room.id,
      data: { game: { ...room.game, target: bob.id } },
      overrideAccess: true,
    })
    view = await serializeSpinRoom(payload, room, bob)
    expect(view.game.phase).toBe('choosing')

    // Choice made, spinner writing the prompt.
    room = await payload.update({
      collection: 'spin-rooms',
      id: room.id,
      data: { game: { ...room.game, choice: 'truth' } },
      overrideAccess: true,
    })
    view = await serializeSpinRoom(payload, room, bob)
    expect(view.game.phase).toBe('prompting')

    // Resolved — outcome set.
    room = await payload.update({
      collection: 'spin-rooms',
      id: room.id,
      data: {
        game: {
          ...room.game,
          prompt: { text: 'sino ang crush mo', by: alice.id, source: 'custom', kind: 'truth' },
          outcome: 'done',
        },
      },
      overrideAccess: true,
    })
    view = await serializeSpinRoom(payload, room, bob)
    expect(view.game.phase).toBe('resolved')
    expect(view.game.outcome).toBe('done')
    expect(view.game.prompt?.source).toBe('custom')
  })

  it('serializes hangout_invite/request notifications with the spin room link', async () => {
    const invite = await payload.create({
      collection: 'notifications',
      data: {
        recipient: bob.id,
        actor: alice.id,
        type: 'hangout_invite',
        spinRoom: room.id,
      },
      overrideAccess: true,
    })
    const inviteData = toNotificationData(
      await payload.findByID({
        collection: 'notifications',
        id: invite.id,
        depth: 2,
        overrideAccess: true,
      }),
    )
    expect(inviteData?.type).toBe('hangout_invite')
    expect(inviteData?.spinRoomId).toBe(room.id)
    expect(inviteData?.spinRoomName).toBe('Test circle')

    const request = await payload.create({
      collection: 'notifications',
      data: {
        recipient: alice.id,
        actor: bob.id,
        type: 'hangout_request',
        spinRoom: room.id,
      },
      overrideAccess: true,
    })
    const requestData = toNotificationData(
      await payload.findByID({
        collection: 'notifications',
        id: request.id,
        depth: 2,
        overrideAccess: true,
      }),
    )
    expect(requestData?.type).toBe('hangout_request')
    expect(requestData?.spinRoomId).toBe(room.id)
    expect(requestData?.spinRoomName).toBe('Test circle')
  })

  it('surfaces a spin-room hangout join in the activities feed', async () => {
    await payload.create({
      collection: 'hangout-joins',
      data: { user: bob.id, spinRoom: room.id, invitedBy: alice.id, kind: 'joined' },
      overrideAccess: true,
    })
    const feed = await getFollowingActivities(
      carol,
      { ...(await getFollowGraph(payload, carol)), authorIds: [bob.id] },
      1,
    )
    const join = feed.items.find((a) => a.type === 'hangout_join')
    expect(join).toBeDefined()
    expect(join?.actorUsername).toBe(bob.username)
    expect(join?.spinRoomId).toBe(room.id)
    expect(join?.spinRoomName).toBe('Test circle')
    expect(join?.hangoutKind).toBe('spin')
    expect(join?.hangoutJoinKind).toBe('joined')
  })

  it('spinEngineState reads the doc back into engine shape', async () => {
    const state = spinEngineState(room)
    expect(state.seats.sort()).toEqual([alice.id, bob.id].sort())
    expect(state.target).toBe(bob.id)
    expect(state.choice).toBe('truth')
    expect(state.prompt?.text).toBe('sino ang crush mo')
    expect(state.prompt?.by).toBe(alice.id)
    expect(state.outcome).toBe('done')
    expect(state.usedPrompts).toEqual(['dare:0'])
  })

  it('openHangoutOf counts open spin rooms alongside the other hangouts', async () => {
    // carol is free; bob is a member of the (open) spin room alongside alice.
    expect(await openHangoutOf(payload, carol.id)).toBeNull()
    const busy = await openHangoutOf(payload, bob.id)
    expect(busy).toMatchObject({ kind: 'spin', id: room.id, name: 'Test circle' })
    expect(busy?.memberCount).toBe(2)

    // Solo rooms are exempt — a host alone in an empty room isn't "at" a
    // hangout, so carol's fresh videoke room doesn't gate her.
    const vroom = await payload.create({
      collection: 'videoke-rooms',
      data: { host: carol.id, name: 'Carol ke', members: [carol.id], status: 'open' },
      user: carol,
      overrideAccess: false,
    })
    expect(await openHangoutOf(payload, carol.id)).toBeNull()

    await payload.update({
      collection: 'videoke-rooms',
      id: vroom.id,
      data: { status: 'ended' },
      overrideAccess: true,
    })
  })

  it('ended rooms stay readable by members but drop out of the open list', async () => {
    room = await payload.update({
      collection: 'spin-rooms',
      id: room.id,
      data: { status: 'ended', invites: [] },
      overrideAccess: true,
    })
    const stillVisible = await payload.find({
      collection: 'spin-rooms',
      where: { id: { equals: room.id } },
      user: bob,
      overrideAccess: false,
    })
    expect(stillVisible.totalDocs).toBe(1)
    const open = await payload.find({
      collection: 'spin-rooms',
      where: { and: [{ members: { contains: bob.id } }, { status: { equals: 'open' } }] },
      user: bob,
      overrideAccess: false,
    })
    expect(open.totalDocs).toBe(0)
  })
})
