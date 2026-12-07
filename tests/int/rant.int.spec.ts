import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { VERDICT_OPTIONS } from '@/lib/categories'
import { hydratePosts } from '@/lib/posts'

import { describe, it, beforeAll, afterAll, expect } from 'vitest'

let payload: Payload
let ranter: User
let voter: User

const stamp = Date.now()

// Server actions pass the session user (which carries `collection`) into
// Local API ops — mirror that shape here.
const asUser = (user: User) => ({ ...user, collection: 'users' as const })

describe('Rant specialties', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })

    for (const [name, assign] of [
      ['ranter', (u: User) => (ranter = u)],
      ['voter', (u: User) => (voter = u)],
    ] as const) {
      const user = await payload.create({
        collection: 'users',
        data: {
          email: `rant${name}${stamp}@test.dev`,
          password: 'password123',
          name,
          username: `rant${name}${stamp}`.slice(0, 30),
          role: 'user',
        },
      })
      assign(user as User)
    }
  })

  afterAll(async () => {
    if (!payload || !ranter) return
    // Same teardown shape as the gamification spec — post creation fires
    // the points/badge hooks, so those dependents go first.
    await payload.delete({
      collection: 'notifications',
      where: {
        or: [
          { recipient: { in: [ranter.id, voter.id] } },
          { actor: { in: [ranter.id, voter.id] } },
        ],
      },
    })
    await payload.delete({
      collection: 'point-events',
      where: { user: { in: [ranter.id, voter.id] } },
    })
    await payload.delete({
      collection: 'user-badges',
      where: { user: { in: [ranter.id, voter.id] } },
    })
    await payload.delete({
      collection: 'poll-votes',
      where: { user: { in: [ranter.id, voter.id] } },
    })
    await payload.delete({
      collection: 'posts',
      where: { author: { in: [ranter.id, voter.id] } },
    })
    for (const user of [ranter, voter]) {
      if (user) await payload.delete({ collection: 'users', id: user.id })
    }
  })

  it('hydrates heat and the verdict poll on a rant card', async () => {
    const post = await payload.create({
      collection: 'posts',
      data: {
        author: ranter.id,
        content: `rant ${stamp}`,
        category: 'rant',
        heat: 'fuming',
        pollOptions: [...VERDICT_OPTIONS],
      },
      user: asUser(ranter),
      overrideAccess: false,
    })
    expect(post.heat).toBe('fuming')

    // The verdict rides the shared poll pipeline — one row per (user, post).
    await payload.create({
      collection: 'poll-votes',
      data: { user: voter.id, post: post.id, choice: 'point' },
      user: asUser(voter),
      overrideAccess: false,
    })
    await payload.create({
      collection: 'poll-votes',
      data: { user: ranter.id, post: post.id, choice: 'oa' },
      user: asUser(ranter),
      overrideAccess: false,
    })

    const [card] = await hydratePosts([post], voter)
    expect(card.heat).toBe('fuming')
    expect(card.poll?.totalVotes).toBe(2)
    expect(card.poll?.options.find((o) => o.key === 'point')?.votes).toBe(1)
    expect(card.poll?.options.find((o) => o.key === 'oa')?.votes).toBe(1)
    expect(card.poll?.myVote).toBe('point')

    // A signed-out reader sees the tallies but no vote of their own.
    const [anon] = await hydratePosts([post], null)
    expect(anon.poll?.totalVotes).toBe(2)
    expect(anon.poll?.myVote).toBeNull()
  })

  it('keeps specialty fields null when unset on a rant', async () => {
    const post = await payload.create({
      collection: 'posts',
      data: { author: ranter.id, content: `plain rant ${stamp}`, category: 'rant' },
      user: asUser(ranter),
      overrideAccess: false,
    })
    const [card] = await hydratePosts([post], voter)
    expect(card.heat).toBeNull()
    expect(card.poll).toBeUndefined()
  })
})
