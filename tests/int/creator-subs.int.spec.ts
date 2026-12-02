import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import type { Post, User } from '@/payload-types'
import { creatorEarnings, isSubscribedToCreator } from '@/lib/creatorSubs'
import { isActiveSupporter, isCreator, tierOf } from '@/lib/subscription'

import { describe, it, beforeAll, afterAll, expect } from 'vitest'

let payload: Payload
let creator: User // platform-subscribed creator
let fan: User // will subscribe
let outsider: User // subscribed to nobody
let supporterNotCreator: User // active sub, creator mode off
let lockedPost: Post

// Server actions pass the session user (which carries `collection`) into
// Local API ops — mirror that shape here.
const asUser = (user: User) => ({ ...user, collection: 'users' as const })

const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()

const makeUser = (prefix: string, stamp: number, extra: Record<string, unknown> = {}) =>
  payload.create({
    collection: 'users',
    data: {
      email: `${prefix}${stamp}@test.dev`,
      password: 'password123',
      name: prefix,
      username: `${prefix}${stamp}`.slice(0, 30),
      role: 'user',
      ...extra,
    },
  }) as Promise<User>

const findPostsAs = (viewer: User) =>
  payload.find({
    collection: 'posts',
    where: { id: { equals: lockedPost.id } },
    depth: 0,
    user: asUser(viewer),
    overrideAccess: false,
  })

describe('Creator subscriptions', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const stamp = Date.now()
    ;[creator, fan, outsider, supporterNotCreator] = await Promise.all([
      makeUser('crsubc', stamp, {
        subscription: {
          tier: 'suki',
          status: 'active',
          expiresAt: future(30),
          source: 'manual',
        },
        creator: { enabled: true, pricePoint: '99', pitch: 'test pitch' },
      }),
      makeUser('crsubf', stamp),
      makeUser('crsubo', stamp),
      makeUser('crsubs', stamp, {
        subscription: {
          tier: 'alamat',
          status: 'active',
          expiresAt: future(30),
          source: 'manual',
        },
      }),
    ])

    lockedPost = (await payload.create({
      collection: 'posts',
      data: {
        author: creator.id,
        category: 'kwento',
        content: 'subscriber-only kwento',
        visibility: 'subscribers',
      },
    })) as Post
  })

  afterAll(async () => {
    if (!payload || !creator) return
    await payload.delete({
      collection: 'creator-subscriptions',
      where: {
        or: [
          { subscriber: { in: [fan.id, outsider.id, supporterNotCreator.id, creator.id] } },
          { creator: { in: [fan.id, outsider.id, supporterNotCreator.id, creator.id] } },
        ],
      },
    })
    await payload.delete({ collection: 'posts', where: { id: { equals: lockedPost.id } } })
    // Badge notifications reference the test users with a non-null FK —
    // clear them before deleting the users themselves.
    await payload.delete({
      collection: 'notifications',
      where: {
        or: [
          { recipient: { in: [creator.id, fan.id, outsider.id, supporterNotCreator.id] } },
          { actor: { in: [creator.id, fan.id, outsider.id, supporterNotCreator.id] } },
        ],
      },
    })
    for (const user of [creator, fan, outsider, supporterNotCreator]) {
      if (user) await payload.delete({ collection: 'users', id: user.id })
    }
  })

  it('resolves tier and supporter state', () => {
    expect(tierOf(creator)).toBe('suki')
    expect(isActiveSupporter(creator)).toBe(true)
    expect(isCreator(creator)).toBe(true)
    expect(tierOf(fan)).toBe('none')
    expect(isCreator(supporterNotCreator)).toBe(false) // enabled flag off
  })

  it('a lapsed platform sub suspends creator status', async () => {
    const lapsed = await payload.update({
      collection: 'users',
      id: creator.id,
      data: {
        subscription: { ...creator.subscription, status: 'expired' },
      },
    })
    expect(isCreator(lapsed as User)).toBe(false)
    await payload.update({
      collection: 'users',
      id: creator.id,
      data: { subscription: { ...creator.subscription } },
    })
  })

  it('hides subscriber-only posts from non-subscribers', async () => {
    expect((await findPostsAs(outsider)).totalDocs).toBe(0)
    expect((await findPostsAs(fan)).totalDocs).toBe(0)
    // The author always sees their own gated post.
    expect((await findPostsAs(creator)).totalDocs).toBe(1)
  })

  it('rejects a duplicate (subscriber, creator) pair', async () => {
    await payload.create({
      collection: 'creator-subscriptions',
      data: {
        subscriber: fan.id,
        creator: creator.id,
        status: 'active',
        pricePoint: 99,
        expiresAt: future(30),
        source: 'manual',
      },
    })
    await expect(
      payload.create({
        collection: 'creator-subscriptions',
        data: {
          subscriber: fan.id,
          creator: creator.id,
          status: 'active',
          pricePoint: 49,
          expiresAt: future(30),
          source: 'manual',
        },
      }),
    ).rejects.toThrow()
  })

  it('unlocks the post for the subscriber and bumps the count', async () => {
    expect(await isSubscribedToCreator(payload, fan.id, creator.id)).toBe(true)
    expect((await findPostsAs(fan)).totalDocs).toBe(1)
    // outsider stays locked out
    expect((await findPostsAs(outsider)).totalDocs).toBe(0)

    const refreshed = await payload.findByID({ collection: 'users', id: creator.id, depth: 0 })
    expect(refreshed.creator?.subscriberCount).toBe(1)
  })

  it('comments on locked posts stay hidden from non-subscribers', async () => {
    const comment = await payload.create({
      collection: 'comments',
      data: {
        post: lockedPost.id,
        author: creator.id,
        content: 'for supporters',
      },
    })
    const asFan = await payload.find({
      collection: 'comments',
      where: { id: { equals: comment.id } },
      depth: 0,
      user: asUser(outsider),
      overrideAccess: false,
    })
    expect(asFan.totalDocs).toBe(0)
    await payload.delete({ collection: 'comments', id: comment.id })
  })

  it('keeps access until expiry after cancellation', async () => {
    const sub = await payload.find({
      collection: 'creator-subscriptions',
      where: {
        and: [{ subscriber: { equals: fan.id } }, { creator: { equals: creator.id } }],
      },
      depth: 0,
    })
    await payload.update({
      collection: 'creator-subscriptions',
      id: sub.docs[0].id,
      data: { status: 'canceled' },
    })
    expect(await isSubscribedToCreator(payload, fan.id, creator.id)).toBe(true)

    await payload.update({
      collection: 'creator-subscriptions',
      id: sub.docs[0].id,
      data: { status: 'expired' },
    })
    expect(await isSubscribedToCreator(payload, fan.id, creator.id)).toBe(false)
    expect((await findPostsAs(fan)).totalDocs).toBe(0)

    const refreshed = await payload.findByID({ collection: 'users', id: creator.id, depth: 0 })
    expect(refreshed.creator?.subscriberCount).toBe(0)
  })

  it('computes creator earnings net of the platform fee', async () => {
    await payload.create({
      collection: 'creator-subscriptions',
      data: {
        subscriber: supporterNotCreator.id,
        creator: creator.id,
        status: 'active',
        pricePoint: 99,
        expiresAt: future(30),
        source: 'manual',
      },
    })
    const earnings = await creatorEarnings(payload, creator.id)
    expect(earnings.activeSubscribers).toBe(1)
    expect(earnings.grossMonthly).toBe(99)
    expect(earnings.netMonthly).toBeCloseTo(79.2, 1)
  })
})
