import { sql } from '@payloadcms/db-postgres'
import type { Where } from 'payload'

import { getSubscribedCreatorIds } from '@/access'

import type {
  CardRoom,
  Comment,
  Follow,
  HangoutJoin,
  Like,
  NhieRoom,
  Post,
  ProfileView,
  SpinRoom,
  Testimonial,
  User,
  UserBadge,
  VideokeRoom,
} from '@/payload-types'

import { drizzleOf } from './db'
import type { FollowGraph } from './followGraph'
import { getTopBadgesForUsers, toBadgeData } from './gamification'
import { getPayloadClient } from './payload'
import { hydratePosts } from './posts'
import {
  type ActivityData,
  type BadgeData,
  type Paged,
  avatarUrl,
  relId,
  snippet,
} from './serialize'

const ACTIVITY_PAGE_SIZE = 20

// Every feed source is bounded to the same recency window — the stream is a
// journal of recent activity, and the bound keeps each per-user index scan
// from reading a table's full history before the merge.
export const ACTIVITY_WINDOW_DAYS = 30

export type ActivitiesPage = Paged<ActivityData> & { fingerprint: string }

// Single-query freshness probe for the activities feed — one indexed
// MAX(ts)+COUNT(*) per source UNION'd together (ts = the later of
// created/updated, so edits invalidate too). The fingerprint changes on any
// insert, update, or delete affecting the feed's inputs (within the same
// 30-day window the feed reads — older mutations can't reorder it anyway),
// so the client can skip the ~15-query page-1 refetch when nothing moved.
// It's a heuristic rather than a visibility mirror: changes invisible to the
// viewer (pending testimonials, private targets) can bump it and cause a
// no-op refetch — wasteful but never wrong.
export async function computeActivitiesFingerprint(
  viewer: User,
  authorIds: number[],
): Promise<string> {
  const payload = await getPayloadClient()
  const db = drizzleOf(payload)
  if (!db) return ''

  // Bounds each leg on the recency column its source sorts by — a mutation
  // older than the window couldn't reorder the top of the feed anyway, and
  // the bound lets the composite (actor, recency) indexes skip old history
  // instead of COUNT-ing every row the graph ever touched.
  const window = sql`NOW() - INTERVAL '30 days'`

  const sources: ReturnType<typeof sql>[] = []
  if (authorIds.length > 0) {
    const idIn = sql.join(
      authorIds.map((id) => sql`${id}`),
      sql`, `,
    )
    sources.push(
      sql`SELECT MAX(GREATEST(created_at, updated_at)) AS t, COUNT(*) AS n FROM likes WHERE user_id IN (${idIn}) AND created_at > ${window}`,
      sql`SELECT MAX(GREATEST(created_at, updated_at)) AS t, COUNT(*) AS n FROM comments WHERE author_id IN (${idIn}) AND created_at > ${window}`,
      sql`SELECT MAX(GREATEST(created_at, updated_at)) AS t, COUNT(*) AS n FROM follows WHERE follower_id IN (${idIn}) AND created_at > ${window}`,
      sql`SELECT MAX(GREATEST(created_at, updated_at)) AS t, COUNT(*) AS n FROM testimonials WHERE author_id IN (${idIn}) AND status = 'approved' AND created_at > ${window}`,
      sql`SELECT MAX(GREATEST(created_at, updated_at)) AS t, COUNT(*) AS n FROM user_badges WHERE user_id IN (${idIn}) AND created_at > ${window}`,
      sql`SELECT MAX(GREATEST(created_at, updated_at)) AS t, COUNT(*) AS n FROM hangout_joins WHERE user_id IN (${idIn}) AND updated_at > ${window}`,
    )
  }
  if (viewer.profileViewTracking) {
    sources.push(
      sql`SELECT MAX(GREATEST(created_at, updated_at)) AS t, COUNT(*) AS n FROM profile_views WHERE viewed_id = ${viewer.id} AND updated_at > ${window}`,
    )
  }
  if (sources.length === 0) return '0|0'

  const { rows } = (await db.execute(
    sql`SELECT MAX(t)::text AS latest, SUM(n) AS total FROM (${sql.join(sources, sql` UNION ALL `)}) s`,
  )) as { rows: { latest: string | null; total: number | string }[] }
  return `${rows[0]?.latest ?? ''}|${rows[0]?.total ?? 0}`
}

const isObj = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isUser = (value: unknown): value is User => isObj(value)

const isPost = (value: unknown): value is Post => isObj(value)

const asUser = (value: unknown): User | null => (isUser(value) ? value : null)

const asPost = (value: unknown): Post | null => (isPost(value) ? value : null)

type BadgeMap = Map<number, BadgeData>

const badgeFor = (badges: BadgeMap | null, user: User | null | undefined) =>
  user ? badges?.get(user.id) : undefined

const actorFields = (actor: User, badges: BadgeMap | null) => ({
  actorName: actor.name,
  actorUsername: actor.username,
  actorAvatarUrl: avatarUrl(actor),
  actorBadge: badgeFor(badges, actor),
})

const postFields = (post: Post, badges: BadgeMap | null) => {
  const author = asUser(post.author)
  return {
    postId: post.id,
    postSnippet: snippet(post),
    postAuthorName: author?.name,
    postAuthorUsername: author?.username,
    postAuthorBadge: badgeFor(badges, author),
  }
}

const toLikeActivity = (like: Like, badges: BadgeMap | null): ActivityData | null => {
  const actor = asUser(like.user)
  const post = asPost(like.post)
  if (!actor || !post) return null
  return {
    id: `like-${like.id}`,
    type: 'like',
    createdAt: like.createdAt,
    ...actorFields(actor, badges),
    ...postFields(post, badges),
  }
}

const toCommentActivity = (comment: Comment, badges: BadgeMap | null): ActivityData | null => {
  const actor = asUser(comment.author)
  const post = asPost(comment.post)
  if (!actor || !post) return null
  return {
    id: `comment-${comment.id}`,
    type: 'comment',
    createdAt: comment.createdAt,
    ...actorFields(actor, badges),
    ...postFields(post, badges),
    commentSnippet: snippet(comment),
  }
}

const toFollowActivity = (follow: Follow, badges: BadgeMap | null): ActivityData | null => {
  const actor = asUser(follow.follower)
  const target = asUser(follow.following)
  if (!actor || !target) return null
  return {
    id: `follow-${follow.id}`,
    type: 'follow',
    createdAt: follow.createdAt,
    ...actorFields(actor, badges),
    targetName: target.name,
    targetUsername: target.username,
    targetAvatarUrl: avatarUrl(target),
    targetBadge: badgeFor(badges, target),
  }
}

const toTestimonialActivity = (
  testimonial: Testimonial,
  badges: BadgeMap | null,
): ActivityData | null => {
  const actor = asUser(testimonial.author)
  const target = asUser(testimonial.recipient)
  if (!actor || !target) return null
  return {
    id: `testimonial-${testimonial.id}`,
    type: 'testimonial',
    createdAt: testimonial.createdAt,
    ...actorFields(actor, badges),
    targetName: target.name,
    targetUsername: target.username,
    targetAvatarUrl: avatarUrl(target),
    targetBadge: badgeFor(badges, target),
    testimonialSnippet: snippet(testimonial),
  }
}

const toBadgeActivity = (award: UserBadge, badges: BadgeMap | null): ActivityData | null => {
  const actor = asUser(award.user)
  const badgeEarned = toBadgeData(award)
  if (!actor || !badgeEarned) return null
  return {
    id: `badge-${award.id}`,
    type: 'badge',
    createdAt: award.createdAt,
    ...actorFields(actor, badges),
    badgeEarned,
  }
}

const toProfileViewActivity = (view: ProfileView, badges: BadgeMap | null): ActivityData | null => {
  const actor = asUser(view.viewer)
  if (!actor) return null
  return {
    id: `profileview-${view.id}`,
    type: 'profile_view',
    // updatedAt is the latest visit — re-views resurface the row.
    createdAt: view.updatedAt,
    ...actorFields(actor, badges),
  }
}

const toHangoutJoinActivity = (
  join: HangoutJoin,
  heads: Map<number, User>,
  rooms: Map<number, VideokeRoom>,
  cardRooms: Map<number, CardRoom>,
  nhieRooms: Map<number, NhieRoom>,
  spinRooms: Map<number, SpinRoom>,
  badges: BadgeMap | null,
  viewerId: number,
  mutualIds: Set<number>,
): ActivityData | null => {
  const actor = heads.get(relId(join.user) ?? -1) ?? null
  // A join targets exactly one hangout app — whichever FK is set.
  const videoke = rooms.get(relId(join.room) ?? -1) ?? null
  const cards = cardRooms.get(relId(join.cardRoom) ?? -1) ?? null
  const nhie = nhieRooms.get(relId(join.nhieRoom) ?? -1) ?? null
  const spin = spinRooms.get(relId(join.spinRoom) ?? -1) ?? null
  const room = videoke ?? cards ?? nhie ?? spin
  if (!actor || !room) return null
  // The member who invited them shows as the activity's target — "hosted by".
  const inviter = heads.get(relId(join.invitedBy) ?? -1) ?? null
  // Mirrors the room pages' gate: parties land inside, mutuals of the host
  // land on the knock gate, everyone else shouldn't reach the room at all.
  // Rooms hydrate at depth 0, so members/invites are bare ids here.
  const isParty =
    (room.members ?? []).some((m) => relId(m) === viewerId) ||
    (room.invites ?? []).some((i) => relId(i.user) === viewerId)
  const hostId = relId(room.host)
  const hangoutAccess = isParty
    ? ('enter' as const)
    : room.status === 'open' && hostId !== null && hostId !== viewerId && mutualIds.has(hostId)
      ? ('knock' as const)
      : ('none' as const)
  const name = typeof room.name === 'string' && room.name.trim() ? room.name.trim() : undefined
  return {
    id: `hangoutjoin-${join.id}`,
    type: 'hangout_join',
    // updatedAt is the latest join — re-joins resurface the row.
    createdAt: join.updatedAt,
    ...actorFields(actor, badges),
    targetName: inviter?.name,
    targetUsername: inviter?.username,
    targetAvatarUrl: inviter ? avatarUrl(inviter) : undefined,
    targetBadge: badgeFor(badges, inviter),
    videokeRoomId: videoke?.id,
    videokeRoomName: videoke ? name : undefined,
    cardRoomId: cards?.id,
    cardRoomName: cards ? name : undefined,
    nhieRoomId: nhie?.id,
    nhieRoomName: nhie ? name : undefined,
    spinRoomId: spin?.id,
    spinRoomName: spin ? name : undefined,
    hangoutJoinKind: join.kind === 'hosted' ? 'hosted' : 'joined',
    hangoutKind: spin ? 'spin' : nhie ? 'nhie' : cards ? 'cards' : 'videoke',
    hangoutAccess,
  }
}

// Latest likes, comments, and follows made by the given users, plus profile
// views aimed at the viewer — powers the home "Activities" tab. Each source
// is sorted newest-first, so fetching the top page*PAGE_SIZE of each and
// re-merging yields the correct merged page.
// Likes and comments are filtered to posts the viewer can read, matching the
// visibility rules canReadPosts/canReadComments enforce; follow activities
// only surface non-private targets; testimonial activities are limited to
// approved ones (pending/rejected are private to the pair) and canReadTestimonials
// still applies recipient-profile visibility on top. Profile views are
// personal (viewed = the feed owner, not limited to followed actors) and
// only show while the owner has profile-view tracking on, listing viewers
// who still have it on too.
export async function getFollowingActivities(
  viewer: User,
  graph: FollowGraph,
  page: number,
): Promise<ActivitiesPage> {
  const authorIds = graph.authorIds
  const optedIn = Boolean(viewer.profileViewTracking)
  if (authorIds.length === 0 && !optedIn) {
    return { items: [], hasMore: false, fingerprint: '0|0' }
  }

  const startedAt = performance.now()
  const payload = await getPayloadClient()
  const limit = page * ACTIVITY_PAGE_SIZE
  const allowed = [viewer.id, ...authorIds]

  // Env-gated per-phase timings — set ACTIVITIES_TIMING=1 to log how long
  // each wave contributes to a fetch.
  const mark = (label: string) => {
    if (process.env.ACTIVITIES_TIMING === '1') {
      payload.logger.info(
        { label, ms: Math.round(performance.now() - startedAt) },
        'activities timing',
      )
    }
  }

  // pagination: false skips each find's COUNT round-trip; one extra row per
  // source stands in for hasNextPage, and docs get trimmed back to the window.
  const takePage = async <T>(query: Promise<{ docs: T[] }>) => {
    const { docs } = await query
    return { docs: docs.slice(0, limit), more: docs.length > limit }
  }

  // Mutuals-only posts are a stricter tier — the author must be someone the
  // viewer follows who also follows back. authorIds is the viewer's
  // followees, so intersect it with the viewer's followers.
  const followerSet = new Set(graph.followerIds)
  const mutualAuthorIds = [viewer.id, ...authorIds.filter((id) => followerSet.has(id))]
  // The viewer's mutuals — used to decide whether a hangout_join row may
  // link to the room's knock gate. (viewer.id in the set is inert: the knock
  // check also requires hostId !== viewerId.)
  const mutualSet = new Set(mutualAuthorIds)

  // Creators the viewer's fan subscriptions currently unlock — mirrors the
  // subscriber branch of canReadPosts.
  const subscribedAuthorIds = [viewer.id, ...(await getSubscribedCreatorIds(payload, viewer.id))]

  const visiblePost: Where = {
    or: [
      {
        and: [
          { 'post.visibility': { not_in: ['followers', 'mutuals', 'subscribers'] } },
          { 'post.author.isPrivate': { not_equals: true } },
        ],
      },
      {
        and: [
          { 'post.author.isPrivate': { not_equals: true } },
          {
            or: [
              { 'post.visibility': { not_in: ['mutuals', 'subscribers'] } },
              { 'post.visibility': { exists: false } },
            ],
          },
          { 'post.author': { in: allowed } },
        ],
      },
      {
        // Mutuals posts and everything by a private account — mutuals only.
        and: [
          {
            or: [
              { 'post.visibility': { equals: 'mutuals' } },
              { 'post.author.isPrivate': { equals: true } },
            ],
          },
          { 'post.author': { in: mutualAuthorIds } },
        ],
      },
      {
        // Subscriber-only posts — fans with a paid-through creator sub.
        and: [
          { 'post.visibility': { equals: 'subscribers' } },
          { 'post.author': { in: subscribedAuthorIds } },
        ],
      },
    ],
  }

  const db = drizzleOf(payload)
  const since = new Date(
    Date.now() - ACTIVITY_WINDOW_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString()

  // Likes/comments pick their page ids in raw SQL first: a bounded
  // user_id IN (...) + created_at window over a single posts+users join,
  // with visiblePost flattened to one predicate. Routing the same rules
  // through Payload's where builder emits a join per OR branch — and for
  // comments read access ANDs the whole tree a second time — so the DB
  // ends up scanning and sorting every row the graph ever produced. The
  // ≤limit winning ids then hydrate through payload.find at depth 3, so
  // everything downstream sees the same populated docs as before.
  const postActivityPage = async <T extends { id: number }>(
    collection: 'likes' | 'comments',
    actorColumn: 'user_id' | 'author_id',
  ): Promise<{ docs: T[]; more: boolean }> => {
    if (authorIds.length === 0) return { docs: [], more: false }
    if (!db) {
      // Non-Postgres fallback — the Payload query this replaces.
      const { docs } = await payload.find({
        collection,
        where: {
          and: [
            { [actorColumn === 'user_id' ? 'user' : 'author']: { in: authorIds } },
            { createdAt: { greater_than: since } },
            visiblePost,
          ],
        },
        sort: '-createdAt',
        limit: limit + 1,
        depth: 3,
        pagination: false,
        user: viewer,
        overrideAccess: false,
      })
      return { docs: docs.slice(0, limit) as unknown as T[], more: docs.length > limit }
    }

    const inList = (ids: number[]) =>
      sql.join(
        ids.map((id) => sql`${id}`),
        sql`, `,
      )
    const { rows } = (await db.execute(sql`
      SELECT src.id AS id
      FROM ${sql.raw(collection)} src
      JOIN posts p ON p.id = src.post_id
      JOIN users a ON a.id = p.author_id
      WHERE ${sql.raw(`src.${actorColumn}`)} IN (${inList(authorIds)})
        AND src.created_at > ${since}
        AND (
          (p.visibility NOT IN ('followers', 'mutuals', 'subscribers') AND a.is_private <> true)
          OR (a.is_private <> true
              AND p.visibility IS DISTINCT FROM 'mutuals'
              AND p.visibility IS DISTINCT FROM 'subscribers'
              AND p.author_id IN (${inList(allowed)}))
          OR ((p.visibility = 'mutuals' OR a.is_private = true)
              AND p.author_id IN (${inList(mutualAuthorIds)}))
          OR (p.visibility = 'subscribers'
              AND p.author_id IN (${inList(subscribedAuthorIds)}))
        )
      ORDER BY src.created_at DESC
      LIMIT ${limit + 1}
    `)) as { rows: { id: number }[] }

    const more = rows.length > limit
    const pageIds = rows.slice(0, limit).map((row) => row.id)
    if (pageIds.length === 0) return { docs: [], more }
    // Depth 3 so the embedded post is fully usable by hydratePosts: post
    // images (2), the post author's avatar (3), and a shared original's
    // author (3) all come back populated. The SQL above already enforced
    // visibility, so hydration skips a second access check.
    const { docs } = await payload.find({
      collection,
      where: { id: { in: pageIds } },
      depth: 3,
      limit: pageIds.length,
      pagination: false,
      overrideAccess: true,
    })
    const byId = new Map(docs.map((doc) => [doc.id, doc]))
    const ordered = pageIds.map((id) => byId.get(id)).filter((doc) => doc !== undefined)
    return { docs: ordered as unknown as T[], more }
  }

  // The pair only needs the follow graph — fire it before the other sources
  // so its id-scan + hydration overlap the wave instead of queueing behind
  // a second round-trip.
  const postActivities = Promise.all([
    postActivityPage<Like>('likes', 'user_id'),
    postActivityPage<Comment>('comments', 'author_id'),
  ])
  // Guards an unhandled rejection if a wave-1 source throws first — the
  // real await below still surfaces the error.
  void postActivities.catch(() => {})

  // Single wave — every non-post source runs in parallel now that the
  // follow graph arrives with the call instead of needing its own find.
  const [follows, testimonials, badgeAwards, profileViews, hangoutJoins, fingerprint] =
    await Promise.all([
      takePage(
        payload.find({
          collection: 'follows',
          where: {
            and: [
              { follower: { in: authorIds } },
              { 'following.isPrivate': { not_equals: true } },
              { createdAt: { greater_than: since } },
            ],
          },
          sort: '-createdAt',
          limit: limit + 1,
          depth: 2,
          pagination: false,
          user: viewer,
          overrideAccess: false,
        }),
      ),
      takePage(
        payload.find({
          collection: 'testimonials',
          where: {
            and: [
              { author: { in: authorIds } },
              { status: { equals: 'approved' } },
              { createdAt: { greater_than: since } },
            ],
          },
          sort: '-createdAt',
          limit: limit + 1,
          depth: 2,
          pagination: false,
          user: viewer,
          overrideAccess: false,
        }),
      ),
      // Badge awards are public celebration moments — no visibility filter.
      // Depth 2 populates the badge definition for toBadgeData.
      takePage(
        payload.find({
          collection: 'user-badges',
          where: { and: [{ user: { in: authorIds } }, { createdAt: { greater_than: since } }] },
          sort: '-createdAt',
          limit: limit + 1,
          depth: 2,
          pagination: false,
          user: viewer,
          overrideAccess: false,
        }),
      ),
      // Who viewed the feed owner's profile — reciprocal: rows only exist for
      // opted-in viewers, and a viewer who later opts out drops off the list.
      optedIn
        ? takePage(
            payload.find({
              collection: 'profile-views',
              where: {
                and: [
                  { viewed: { equals: viewer.id } },
                  { 'viewer.profileViewTracking': { equals: true } },
                  { updatedAt: { greater_than: since } },
                ],
              },
              sort: '-updatedAt',
              limit: limit + 1,
              depth: 2,
              pagination: false,
              user: viewer,
              overrideAccess: false,
            }),
          )
        : Promise.resolve({ docs: [] as ProfileView[], more: false }),
      // Hangout joins by followed users — sorted by updatedAt because a
      // re-join bumps the existing row instead of creating a new one. Depth 0:
      // the room/user heads hydrate separately below with system access —
      // a follower isn't a room party, so access-checked population would
      // leave join.room as a bare id and the row would drop from the feed.
      takePage(
        payload.find({
          collection: 'hangout-joins',
          where: { and: [{ user: { in: authorIds } }, { updatedAt: { greater_than: since } }] },
          sort: '-updatedAt',
          limit: limit + 1,
          depth: 0,
          pagination: false,
          user: viewer,
          overrideAccess: false,
        }),
      ),
      // Freshness probe rides along in the same wave — the client compares it
      // before deciding whether the next activation needs a refetch at all.
      computeActivitiesFingerprint(viewer, authorIds),
    ])
  mark('sources')

  // The post-activity pair fired before the wave — usually already resolved.
  const [likes, comments] = await postActivities
  mark('post-activity')

  const joinUserIds = new Set<number>()
  const joinRoomIds = new Set<number>()
  const joinCardRoomIds = new Set<number>()
  const joinNhieRoomIds = new Set<number>()
  const joinSpinRoomIds = new Set<number>()
  for (const join of hangoutJoins.docs) {
    const uid = relId(join.user)
    const iid = relId(join.invitedBy)
    const rid = relId(join.room)
    const cid = relId(join.cardRoom)
    const nid = relId(join.nhieRoom)
    const sid = relId(join.spinRoom)
    if (uid) joinUserIds.add(uid)
    if (iid) joinUserIds.add(iid)
    if (rid) joinRoomIds.add(rid)
    if (cid) joinCardRoomIds.add(cid)
    if (nid) joinNhieRoomIds.add(nid)
    if (sid) joinSpinRoomIds.add(sid)
  }
  const [joinHeads, joinRooms, joinCardRooms, joinNhieRooms, joinSpinRooms] = await Promise.all([
    joinUserIds.size
      ? payload.find({
          collection: 'users',
          where: { id: { in: [...joinUserIds] } },
          limit: joinUserIds.size,
          // Depth 1 so avatar media populates — avatarUrl needs the Media doc.
          depth: 1,
          pagination: false,
          overrideAccess: true,
        })
      : { docs: [] as User[] },
    joinRoomIds.size
      ? payload.find({
          collection: 'videoke-rooms',
          where: { id: { in: [...joinRoomIds] } },
          limit: joinRoomIds.size,
          depth: 0,
          pagination: false,
          overrideAccess: true,
        })
      : { docs: [] as VideokeRoom[] },
    joinCardRoomIds.size
      ? payload.find({
          collection: 'card-rooms',
          where: { id: { in: [...joinCardRoomIds] } },
          limit: joinCardRoomIds.size,
          depth: 0,
          pagination: false,
          overrideAccess: true,
        })
      : { docs: [] as CardRoom[] },
    joinNhieRoomIds.size
      ? payload.find({
          collection: 'nhie-rooms',
          where: { id: { in: [...joinNhieRoomIds] } },
          limit: joinNhieRoomIds.size,
          depth: 0,
          pagination: false,
          overrideAccess: true,
        })
      : { docs: [] as NhieRoom[] },
    joinSpinRoomIds.size
      ? payload.find({
          collection: 'spin-rooms',
          where: { id: { in: [...joinSpinRoomIds] } },
          limit: joinSpinRoomIds.size,
          depth: 0,
          pagination: false,
          overrideAccess: true,
        })
      : { docs: [] as SpinRoom[] },
  ])
  mark('join-related')
  const joinUserMap = new Map(joinHeads.docs.map((u) => [u.id, u]))
  const joinRoomMap = new Map(joinRooms.docs.map((r) => [r.id, r]))
  const joinCardRoomMap = new Map(joinCardRooms.docs.map((r) => [r.id, r]))
  const joinNhieRoomMap = new Map(joinNhieRooms.docs.map((r) => [r.id, r]))
  const joinSpinRoomMap = new Map(joinSpinRooms.docs.map((r) => [r.id, r]))

  // One badge lookup for every named user — actors, post authors, and targets.
  const badgeUserIds = new Set<number>()
  const collect = (...users: (User | null)[]) => {
    for (const u of users) if (u) badgeUserIds.add(u.id)
  }
  for (const like of likes.docs) collect(asUser(like.user), asUser(asPost(like.post)?.author))
  for (const comment of comments.docs)
    collect(asUser(comment.author), asUser(asPost(comment.post)?.author))
  for (const follow of follows.docs) collect(asUser(follow.follower), asUser(follow.following))
  for (const testimonial of testimonials.docs)
    collect(asUser(testimonial.author), asUser(testimonial.recipient))
  for (const award of badgeAwards.docs) collect(asUser(award.user))
  for (const view of profileViews.docs) collect(asUser(view.viewer))
  for (const join of hangoutJoins.docs)
    collect(
      joinUserMap.get(relId(join.user) ?? -1) ?? null,
      joinUserMap.get(relId(join.invitedBy) ?? -1) ?? null,
    )
  const topBadges = await getTopBadgesForUsers(payload, [...badgeUserIds])
  mark('badges')

  const entries = [
    ...likes.docs.map((like) => ({
      data: toLikeActivity(like, topBadges),
      post: asPost(like.post),
    })),
    ...comments.docs.map((comment) => ({
      data: toCommentActivity(comment, topBadges),
      post: asPost(comment.post),
    })),
    ...follows.docs.map((follow) => ({ data: toFollowActivity(follow, topBadges), post: null })),
    ...testimonials.docs.map((testimonial) => ({
      data: toTestimonialActivity(testimonial, topBadges),
      post: null,
    })),
    ...badgeAwards.docs.map((award) => ({
      data: toBadgeActivity(award, topBadges),
      post: null,
    })),
    ...profileViews.docs.map((view) => ({
      data: toProfileViewActivity(view, topBadges),
      post: null,
    })),
    ...hangoutJoins.docs.map((join) => ({
      data: toHangoutJoinActivity(
        join,
        joinUserMap,
        joinRoomMap,
        joinCardRoomMap,
        joinNhieRoomMap,
        joinSpinRoomMap,
        topBadges,
        viewer.id,
        mutualSet,
      ),
      post: null,
    })),
  ]
    .filter((e): e is { data: ActivityData; post: Post | null } => e.data !== null)
    .sort((a, b) => b.data.createdAt.localeCompare(a.data.createdAt))

  const start = (page - 1) * ACTIVITY_PAGE_SIZE
  const pageEntries = entries.slice(start, start + ACTIVITY_PAGE_SIZE)
  const hasMore =
    entries.length > start + ACTIVITY_PAGE_SIZE ||
    likes.more ||
    comments.more ||
    follows.more ||
    testimonials.more ||
    badgeAwards.more ||
    profileViews.more ||
    hangoutJoins.more

  // Hydrate the distinct posts shown on this page in one batched pass so each
  // like/comment row can render the full post card, not just a snippet.
  const postDocs = new Map<number, Post>()
  for (const entry of pageEntries) {
    if (entry.post) postDocs.set(entry.post.id, entry.post)
  }
  const cards = new Map(
    (await hydratePosts([...postDocs.values()], viewer)).map((card) => [card.id, card]),
  )
  mark('hydrate')

  const items = pageEntries.map((entry) =>
    entry.post ? { ...entry.data, post: cards.get(entry.post.id) } : entry.data,
  )

  mark('total')
  return { items, hasMore, fingerprint }
}
