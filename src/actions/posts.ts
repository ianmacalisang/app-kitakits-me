'use server'

import { sql } from '@payloadcms/db-postgres'
import { redirect } from 'next/navigation'
import type { Where } from 'payload'

import { getCurrentUser } from '@/lib/auth'
import {
  isPostCategory,
  isPostHeat,
  isPostMood,
  type PostCategory,
  VERDICT_OPTIONS,
} from '@/lib/categories'
import { getEmbed } from '@/lib/embed'
import { extractHashtags, hashtagQuery } from '@/lib/hashtags'
import { firstUrl, withScheme } from '@/lib/links'
import { scrapeLinkPreview, scrapeSpotifyCardColor } from '@/lib/linkPreview'
import { getMutualFollowIds } from '@/lib/chat'
import { getFollowGraph } from '@/lib/followGraph'
import { prepareImageFile } from '@/lib/imageFile'
import { drizzleOf } from '@/lib/db'
import { followerIds, pushLive } from '@/lib/live'
import { getPayloadClient } from '@/lib/payload'
import { subscriberFanIds } from '@/lib/creatorSubs'
import { isCreator } from '@/lib/subscription'
import {
  FEED_PAGE_SIZE,
  categoryFilterClauses,
  dateRangeClauses,
  getPostById,
  getSavedPosts,
  getUnseenFeedPage,
  hydratePosts,
  mediaFilterClauses,
  pollOptionList,
  publicPostClauses,
  seenPostIds,
} from '@/lib/posts'
import {
  type FeedSort,
  type MediaFilter,
  type Paged,
  type PollData,
  type PostCardData,
  isPostVisibility,
  mediaUrl,
  relId,
  toVideoData,
} from '@/lib/serialize'
import type { Media, User, Video } from '@/payload-types'

import type { FormState } from './auth'

const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : 'Something went wrong.'

const MAX_IMAGES = 10
// GIFs and files the browser can't decode skip client-side compression and
// arrive at full size — cap enforced server-side too, like the video cap.
const MAX_IMAGE_BYTES = 10 * 1024 * 1024

type PayloadClient = Awaited<ReturnType<typeof getPayloadClient>>

async function uploadImages(
  payload: PayloadClient,
  user: User,
  files: FormDataEntryValue[],
): Promise<number[] | { error: string }> {
  const ids: number[] = []
  for (const entry of files.slice(0, MAX_IMAGES)) {
    if (!(entry instanceof File) || entry.size === 0) continue
    if (entry.size > MAX_IMAGE_BYTES) return { error: 'Each image must be 10 MB or smaller.' }
    // Android pickers can deliver photos with an empty/generic MIME —
    // prepareImageFile sniffs the bytes so the mimeTypes check passes.
    const file = await prepareImageFile(entry)
    if (!file) return { error: 'That image format is not supported.' }
    const media = await payload.create({
      collection: 'media',
      data: { alt: entry.name },
      file,
      user,
      overrideAccess: false,
    })
    ids.push(media.id)
  }
  return ids
}

// Resolves a videos doc ID from form data and confirms it belongs to the
// user — the browser uploads to Bunny directly, so the doc already exists
// by the time the post is created.
async function ownedVideoId(
  payload: PayloadClient,
  user: User,
  value: FormDataEntryValue | null,
): Promise<number | null> {
  const id = Number(value)
  if (!Number.isFinite(id) || id <= 0) return null
  try {
    const video = await payload.findByID({
      collection: 'videos',
      id,
      depth: 0,
      user,
      overrideAccess: false,
    })
    return relId(video.owner) === user.id ? id : null
  } catch {
    return null
  }
}

// Comma-separated user ids the composer/edit forms submit — the collection's
// beforeValidate rejects any id that isn't a mutual of the author.
// Link preview snapshot — the composer sends `link` = the URL whose card it
// attached (the raw link was stripped from the text), nolink=1 when the
// author dismissed it, and neither for clients that leave links inline —
// those still get the first URL in the content scraped. Whitelisted embed
// providers store just the normalized URL (the card derives the iframe);
// other links get their OG tags scraped.
const httpUrl = (value: string): boolean => {
  try {
    const u = new URL(withScheme(value))
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

async function postLinkData(content: string, formData: FormData) {
  if (formData.get('nolink')) return null
  const attached = String(formData.get('link') ?? '').trim()
  const url = (attached && httpUrl(attached) && attached) || firstUrl(content)
  if (!url) return null
  const embed = getEmbed(url)
  if (embed) {
    const embedColor =
      embed.provider === 'Spotify' ? await scrapeSpotifyCardColor(embed.embedUrl) : null
    return embedColor ? { url: withScheme(url), embedColor } : { url: withScheme(url) }
  }
  const preview = await scrapeLinkPreview(url)
  return preview ?? { url: withScheme(url) }
}

const taggedIds = (value: FormDataEntryValue | null): number[] => [
  ...new Set(
    String(value ?? '')
      .split(',')
      .map((entry) => Number(entry))
      .filter((id) => Number.isInteger(id) && id > 0),
  ),
]

// --- Category specialty fields -------------------------------------------
// Each specialty is only honored on its matching category; anything else is
// cleared so switching categories never leaves stale data behind.

const PLACE_MAX_NAME = 160
const PLACE_MAX_LABEL = 255
const MAX_POLL_OPTIONS = 4

// Group fields clear via explicit null subfields — the update type doesn't
// accept a bare null for the whole group.
const EMPTY_PLACE = { name: null, label: null, type: null, lat: null, lon: null }
const EMPTY_MEME = { title: null, url: null, imageUrl: null, videoUrl: null }
const EMPTY_TRACK = { trackId: null, title: null, artist: null, url: null, coverUrl: null }

// Food trip/Gala — a plain-text place is allowed; lat/lon attach only when
// both parse as a valid coordinate pair (Photon pick).
function placeField(formData: FormData) {
  const name = String(formData.get('placeName') ?? '')
    .trim()
    .slice(0, PLACE_MAX_NAME)
  if (!name) return null
  const label = String(formData.get('placeLabel') ?? '')
    .trim()
    .slice(0, PLACE_MAX_LABEL)
  const type = String(formData.get('placeType') ?? '')
    .trim()
    .slice(0, 40)
  const lat = Number(formData.get('placeLat'))
  const lon = Number(formData.get('placeLon'))
  const hasCoords =
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  return {
    name,
    ...(label ? { label } : {}),
    ...(type ? { type } : {}),
    ...(hasCoords ? { lat, lon } : {}),
  }
}

// Only accept genuine 9GAG links/assets — the meme picker is a 9GAG search,
// so anything else in these fields is a forged form submission.
const memeHost = (raw: string, domain: string) => {
  try {
    const u = new URL(raw)
    return (
      (u.protocol === 'http:' || u.protocol === 'https:') &&
      (u.hostname === domain || u.hostname.endsWith(`.${domain}`))
    )
  } catch {
    return false
  }
}

// Memes — a 9GAG pick submitted as hidden fields; url + image are required,
// title and the animated-meme mp4 optional.
function memeField(formData: FormData) {
  const url = String(formData.get('memeUrl') ?? '').trim().slice(0, 500)
  const imageUrl = String(formData.get('memeImageUrl') ?? '').trim().slice(0, 500)
  if (!memeHost(url, '9gag.com') || !memeHost(imageUrl, '9cache.com')) return null
  const title = String(formData.get('memeTitle') ?? '').trim().slice(0, 160)
  const videoUrl = String(formData.get('memeVideoUrl') ?? '').trim().slice(0, 500)
  return {
    url,
    imageUrl,
    ...(title ? { title } : {}),
    ...(memeHost(videoUrl, '9cache.com') ? { videoUrl } : {}),
  }
}

// Tugtugan — a Deezer track pick submitted as hidden fields; same host
// validation as memes so forged fields can't inject arbitrary URLs.
function trackField(formData: FormData) {
  const trackId = Number(formData.get('trackId'))
  const url = String(formData.get('trackUrl') ?? '').trim().slice(0, 500)
  const coverUrl = String(formData.get('trackCoverUrl') ?? '').trim().slice(0, 500)
  if (
    !Number.isFinite(trackId) ||
    trackId <= 0 ||
    !memeHost(url, 'deezer.com') ||
    !memeHost(coverUrl, 'dzcdn.net')
  ) {
    return null
  }
  const title = String(formData.get('trackTitle') ?? '').trim().slice(0, 160)
  const artist = String(formData.get('trackArtist') ?? '').trim().slice(0, 160)
  return { trackId, url, coverUrl, ...(title ? { title } : {}), ...(artist ? { artist } : {}) }
}

// Tanong — deduped, trimmed option texts submitted as repeated `pollOption`
// entries. Fewer than 2 means no poll. Keys are generated server-side so
// option text can be edited without orphaning votes.
function pollOptionTexts(formData: FormData): string[] {
  return [...new Set(formData.getAll('pollOption').map((v) => String(v).trim()).filter(Boolean))]
    .slice(0, MAX_POLL_OPTIONS)
}

const newPollKey = () => `o${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`

const toPollRows = (texts: string[]) => texts.map((text) => ({ key: newPollKey(), text }))

// Fresh per-option tallies — returned by votePoll so the card can reconcile
// its optimistic state without refetching the whole post.
async function pollDataFor(
  payload: PayloadClient,
  postId: number,
  userId?: number,
): Promise<PollData | undefined> {
  const post = await payload.findByID({
    collection: 'posts',
    id: postId,
    depth: 0,
    overrideAccess: true,
  })
  const options = pollOptionList(post)
  if (options.length === 0) return undefined

  const db = drizzleOf(payload)
  const rows = db
    ? ((await db.execute(sql`
        SELECT choice, COUNT(*)::int AS votes
        FROM poll_votes WHERE post_id = ${postId}
        GROUP BY choice
      `)) as { rows: { choice: string; votes: number }[] }).rows
    : []
  const counts = new Map(rows.map((row) => [row.choice, Number(row.votes)]))

  let myVote: string | null = null
  if (userId) {
    const mine = await payload.find({
      collection: 'poll-votes',
      where: { and: [{ user: { equals: userId } }, { post: { equals: postId } }] },
      limit: 1,
      depth: 0,
      select: { choice: true },
      pagination: false,
      overrideAccess: true,
    })
    myVote = mine.docs[0]?.choice ?? null
  }

  let totalVotes = 0
  const mapped = options.map((o) => {
    const votes = counts.get(o.key) ?? 0
    totalVotes += votes
    return { key: o.key, text: o.text, votes }
  })
  return { options: mapped, totalVotes, myVote }
}

// Vote on a Tanong poll — one row per (user, post). Same choice again
// retracts the vote; a different one switches it.
export async function votePoll(
  postId: number,
  optionKey: string,
): Promise<{ poll?: PollData; error?: string }> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()

  let post
  try {
    post = await payload.findByID({
      collection: 'posts',
      id: postId,
      depth: 0,
      user,
      overrideAccess: false,
    })
  } catch {
    return { error: 'Post not found.' }
  }
  if (!pollOptionList(post).some((o) => o.key === optionKey)) {
    return { error: 'That poll option is gone.' }
  }

  const existing = await payload.find({
    collection: 'poll-votes',
    where: { and: [{ user: { equals: user.id } }, { post: { equals: postId } }] },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })

  const current = existing.docs[0]
  if (current && current.choice === optionKey) {
    await payload.delete({ collection: 'poll-votes', id: current.id, user, overrideAccess: false })
  } else if (current) {
    await payload.update({
      collection: 'poll-votes',
      id: current.id,
      data: { choice: optionKey },
      user,
      overrideAccess: false,
    })
  } else {
    await payload.create({
      collection: 'poll-votes',
      data: { user: user.id, post: postId, choice: optionKey },
      user,
      overrideAccess: false,
    })
  }

  return { poll: await pollDataFor(payload, postId, user.id) }
}

export async function createPost(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const content = String(formData.get('content') ?? '').trim()
  const rawVisibility = formData.get('visibility')
  const visibility = isPostVisibility(rawVisibility) ? rawVisibility : 'public'
  if (visibility === 'subscribers' && !isCreator(user)) {
    return { error: 'Only Kitakits Creators can post subscriber-only content.' }
  }
  const rawCategory = formData.get('category')
  const category = isPostCategory(rawCategory) ? rawCategory : 'kwento'
  const uploaded = await uploadImages(payload, user, formData.getAll('image'))
  if (!Array.isArray(uploaded)) return uploaded
  const imageIds = uploaded
  const videoId = await ownedVideoId(payload, user, formData.get('video'))
  const link = await postLinkData(content, formData)

  // Category specialties — each is honored only on its own category.
  const rawMood = formData.get('mood')
  const mood = category === 'feels' && isPostMood(rawMood) ? rawMood : null
  const rawHeat = formData.get('heat')
  const heat = category === 'rant' && isPostHeat(rawHeat) ? rawHeat : null
  const place =
    category === 'food' || category === 'gala' ? (placeField(formData) ?? undefined) : undefined
  const meme = category === 'memes' ? (memeField(formData) ?? undefined) : undefined
  const track = category === 'music' ? (trackField(formData) ?? undefined) : undefined
  // Tanong gets the author's poll options; a Rant's opt-in "May point ba?"
  // verdict is a fixed two-option poll so the whole voting pipeline is shared.
  const pollOptions =
    category === 'tanong'
      ? toPollRows(pollOptionTexts(formData))
      : category === 'rant' && formData.get('verdict') === '1'
        ? [...VERDICT_OPTIONS]
        : []

  try {
    await payload.create({
      collection: 'posts',
      data: {
        author: user.id,
        category,
        content: content || undefined,
        image: imageIds,
        link,
        mood,
        heat,
        place,
        meme,
        track,
        pollOptions,
        taggedUsers: taggedIds(formData.get('tagged')),
        video: videoId,
        visibility,
      },
      user,
      overrideAccess: false,
    })
  } catch (err) {
    return { error: errorMessage(err) }
  }

  // Ping followers over the socket so their live feeds prepend instantly —
  // the hint carries only the author id; each client refetches with its own
  // cursor/filters via getNewerPosts. Mutuals posts ping only mutuals, since
  // the rest of the author's followers can't read the post anyway. The
  // author's own tabs get the same ping so a post made on one device surfaces
  // everywhere. Deferred (like all pushes) until after the response — see
  // lib/live.
  const audience =
    visibility === 'mutuals'
      ? getMutualFollowIds(payload, user.id)
      : visibility === 'subscribers'
        ? subscriberFanIds(payload, user.id)
        : followerIds(payload, user.id)
  pushLive(
    audience.then((ids) => [...ids, user.id]),
    {
      type: 'feed:new',
      authorId: user.id,
    },
  )

  return { success: true }
}

export async function updatePost(postId: number, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const content = String(formData.get('content') ?? '').trim()
  const rawVisibility = formData.get('visibility')
  const visibility = isPostVisibility(rawVisibility) ? rawVisibility : 'public'
  if (visibility === 'subscribers' && !isCreator(user)) {
    return { error: 'Only Kitakits Creators can post subscriber-only content.' }
  }
  const rawCategory = formData.get('category')
  const category = isPostCategory(rawCategory) ? rawCategory : 'kwento'
  const keepIds = formData
    .getAll('keepImage')
    .map((v) => Number(v))
    .filter((id) => Number.isFinite(id))
  const uploaded = await uploadImages(payload, user, formData.getAll('image'))
  if (!Array.isArray(uploaded)) return uploaded
  const newIds = uploaded
  const videoId = await ownedVideoId(payload, user, formData.get('video'))
  // 'tagged' absent means the edit left tags alone — the form always sends it.
  const rawTagged = formData.get('tagged')
  const link = await postLinkData(content, formData)

  const rawMood = formData.get('mood')
  const mood = category === 'feels' && isPostMood(rawMood) ? rawMood : null
  const rawHeat = formData.get('heat')
  const heat = category === 'rant' && isPostHeat(rawHeat) ? rawHeat : null
  const place =
    category === 'food' || category === 'gala'
      ? (placeField(formData) ?? EMPTY_PLACE)
      : EMPTY_PLACE
  const meme = category === 'memes' ? (memeField(formData) ?? EMPTY_MEME) : EMPTY_MEME
  const track = category === 'music' ? (trackField(formData) ?? EMPTY_TRACK) : EMPTY_TRACK

  // Tanong polls: options may change only while nobody has voted — otherwise
  // keys (which votes point at) would shift underneath the ballots. An
  // identical resubmit keeps the existing keys and field untouched. A Rant's
  // verdict is the same mechanism with fixed options, so the same guard
  // applies to toggling it on or off once ballots exist.
  let pollOptions: { key: string; text: string }[] | undefined
  if (category === 'tanong' || category === 'rant') {
    const texts =
      category === 'tanong'
        ? pollOptionTexts(formData)
        : formData.get('verdict') === '1'
          ? VERDICT_OPTIONS.map((o) => o.text)
          : []
    const current = pollOptionList(
      await payload.findByID({
        collection: 'posts',
        id: postId,
        depth: 0,
        overrideAccess: true,
      }),
    )
    const unchanged =
      texts.length === current.length && texts.every((t, i) => current[i]?.text === t)
    if (!unchanged && (texts.length > 0 || current.length > 0)) {
      const votes = await payload.count({
        collection: 'poll-votes',
        where: { post: { equals: postId } },
        overrideAccess: true,
      })
      if (votes.totalDocs > 0) {
        return {
          error:
            category === 'rant'
              ? "The verdict can't change once people have voted."
              : "Poll options can't change once people have voted.",
        }
      }
      pollOptions =
        category === 'tanong' ? toPollRows(texts) : texts.length > 0 ? [...VERDICT_OPTIONS] : []
    }
  } else {
    pollOptions = []
  }

  try {
    await payload.update({
      collection: 'posts',
      id: postId,
      data: {
        category,
        content,
        visibility,
        image: [...keepIds, ...newIds],
        link,
        mood,
        heat,
        place,
        meme,
        track,
        ...(pollOptions === undefined ? {} : { pollOptions }),
        ...(rawTagged === null ? {} : { taggedUsers: taggedIds(rawTagged) }),
        video: videoId,
      },
      user,
      overrideAccess: false,
    })
  } catch (err) {
    return { error: errorMessage(err) }
  }

  // Edited content patches in place on every viewer's mounted feeds — they
  // refetch just this post via getPost rather than waiting for a refresh.
  pushLive(
    followerIds(payload, user.id).then((ids) => [...ids, user.id]),
    {
      type: 'feed:update',
      postId,
      authorId: user.id,
    },
  )

  return { success: true }
}

// Repost toggle — sharing creates a post whose sharedPost points at the
// original; sharing again deletes it. Only public posts are shareable, and
// sharing a share collapses to the original (retweet semantics).
export async function sharePost(
  postId: number,
): Promise<{ shared?: boolean; count?: number; error?: string }> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()

  let post
  try {
    post = await payload.findByID({
      collection: 'posts',
      id: postId,
      depth: 1,
      user,
      overrideAccess: false,
    })
  } catch {
    return { error: 'Post not found.' }
  }
  if (post.visibility !== 'public') return { error: 'Only public posts can be shared.' }

  const targetId = relId(post.sharedPost) ?? post.id
  let targetAuthorId = relId(post.author)
  if (targetId !== post.id) {
    try {
      const target = await payload.findByID({
        collection: 'posts',
        id: targetId,
        depth: 0,
        user,
        overrideAccess: false,
      })
      if (target.visibility !== 'public') return { error: 'Only public posts can be shared.' }
      targetAuthorId = relId(target.author)
    } catch {
      return { error: 'Post not found.' }
    }
  }
  if (targetAuthorId === user.id) return { error: "You can't share your own post." }

  const existing = await payload.find({
    collection: 'posts',
    where: {
      and: [{ author: { equals: user.id } }, { sharedPost: { equals: targetId } }],
    },
    limit: 1,
    depth: 0,
    pagination: false,
    user,
    overrideAccess: false,
  })

  let shared: boolean
  if (existing.docs[0]) {
    await payload.delete({
      collection: 'posts',
      id: existing.docs[0].id,
      user,
      overrideAccess: false,
    })
    shared = false
    // The repost card must leave followers' feeds — same push as a delete.
    pushLive(
      followerIds(payload, user.id).then((ids) => [...ids, user.id]),
      {
        type: 'feed:delete',
        postId: existing.docs[0].id,
        authorId: user.id,
      },
    )
  } else {
    await payload.create({
      collection: 'posts',
      data: { author: user.id, category: 'kwento', sharedPost: targetId, visibility: 'public' },
      user,
      overrideAccess: false,
    })
    shared = true
    // Reposts are posts — followers' live feeds prepend them just like a
    // fresh create instead of waiting out the fallback poll.
    pushLive(
      followerIds(payload, user.id).then((ids) => [...ids, user.id]),
      {
        type: 'feed:new',
        authorId: user.id,
      },
    )
  }

  // The share counter hooks already bumped the denormalized column on the
  // target — read it off the row instead of recounting share posts.
  const target = await payload.findByID({
    collection: 'posts',
    id: targetId,
    depth: 0,
    overrideAccess: true,
  })

  return { shared, count: target.shareCount ?? 0 }
}

// Pin toggle — only the author can pin, and only original posts (not share
// cards). Pinned posts surface in the Pinned section of the profile Posts tab.
export async function togglePin(postId: number): Promise<{ pinned?: boolean; error?: string }> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()

  let post
  try {
    post = await payload.findByID({
      collection: 'posts',
      id: postId,
      depth: 0,
      user,
      overrideAccess: false,
    })
  } catch {
    return { error: 'Post not found.' }
  }
  if (relId(post.author) !== user.id) return { error: "You can't pin this post." }
  if (post.sharedPost) return { error: "You can't pin a shared post." }
  if (post.visibility !== 'public' && post.visibility != null && !post.pinned)
    return { error: 'Only public posts can be pinned.' }

  const pinned = !post.pinned
  try {
    await payload.update({
      collection: 'posts',
      id: postId,
      data: { pinned },
      user,
      overrideAccess: false,
    })
  } catch (err) {
    return { error: errorMessage(err) }
  }

  return { pinned }
}

export async function deletePost(postId: number): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()

  try {
    await payload.delete({
      collection: 'posts',
      id: postId,
      user,
      overrideAccess: false,
    })
  } catch (err) {
    return { error: errorMessage(err) }
  }

  // The card leaves every follower's mounted feed instantly; share-cards
  // embedding it were cascade-deleted server-side and drop client-side too.
  pushLive(
    followerIds(payload, user.id).then((ids) => [...ids, user.id]),
    {
      type: 'feed:delete',
      postId,
      authorId: user.id,
    },
  )

  return { success: true }
}

// Single hydrated post — used by sheets that show a post outside the feed
// (e.g. tapping a like notification or a Discover card). Signed-out readers
// get the anonymous canReadPosts constraint inline — access control can't
// apply it for them because the nested author.isPrivate path requires read
// permission on the users collection.
export async function getPost(postId: number): Promise<PostCardData | null> {
  return getPostById(postId, await getCurrentUser())
}

// Trending pool size — posts are ranked by engagement out of this pool and
// the ranked list is paginated, so order stays stable while scrolling.
const TRENDING_POOL = 60
const TRENDING_PAGE_SIZE = 20

// Engagement score shared by trending and spotlight ranking — comments
// weigh double, shares triple.
const engagementScore = (post: PostCardData) =>
  post.likeCount + post.commentCount * 2 + post.shareCount * 3

// Recent posts with images ranked by engagement — powers the Explore posts
// section when there's no query.
export async function getTrendingPosts(page = 1): Promise<Paged<PostCardData>> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'posts',
    where: { or: [{ image: { exists: true } }, { video: { exists: true } }] },
    sort: '-createdAt',
    limit: TRENDING_POOL,
    depth: 2,
    pagination: false,
    user,
    overrideAccess: false,
  })

  const ranked = (await hydratePosts(result.docs, user)).sort(
    (a, b) => engagementScore(b) - engagementScore(a),
  )

  const start = (page - 1) * TRENDING_PAGE_SIZE
  const items = ranked.slice(start, start + TRENDING_PAGE_SIZE)
  return { items, hasMore: ranked.length > start + items.length }
}

// Posts with the most comments in the last 72 hours — powers the "Hot
// discussions" section on Explore. Ranked by recent activity rather than
// lifetime totals, so a stale thread can't hold the spot forever.
const HOT_DISCUSSIONS_LIMIT = 8

export async function getHotDiscussions(): Promise<PostCardData[]> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const db = drizzleOf(payload)
  if (!db) return []

  type Row = { pid: number; recent: string | number }
  const { rows } = (await db.execute(sql`
    SELECT post_id AS pid, COUNT(*) AS recent
    FROM comments
    WHERE created_at > now() - interval '72 hours'
    GROUP BY post_id
    ORDER BY recent DESC
    LIMIT 30
  `)) as { rows: Row[] }

  const ids = rows.map((row) => row.pid)
  if (ids.length === 0) return []

  const result = await payload.find({
    collection: 'posts',
    where: { and: [{ id: { in: ids } }, ...mediaFilterClauses('media')] },
    limit: ids.length,
    depth: 2,
    pagination: false,
    user,
    overrideAccess: false,
  })

  const recentById = new Map(rows.map((row) => [row.pid, Number(row.recent)]))
  return (await hydratePosts(result.docs, user))
    .sort((a, b) => (recentById.get(b.id) ?? 0) - (recentById.get(a.id) ?? 0))
    .slice(0, HOT_DISCUSSIONS_LIMIT)
}

// Fresh Tanong posts nobody has answered yet — invites the first reply.
const UNANSWERED_LIMIT = 8

export async function getUnansweredTanong(): Promise<PostCardData[]> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'posts',
    where: {
      and: [{ category: { equals: 'tanong' } }, { commentCount: { equals: 0 } }],
    },
    sort: '-createdAt',
    limit: UNANSWERED_LIMIT,
    depth: 2,
    pagination: false,
    user,
    overrideAccess: false,
  })

  return hydratePosts(result.docs, user)
}

export interface CategorySpotlight {
  category: PostCategory
  posts: PostCardData[]
}

// Highest-scoring recent media posts grouped by category — powers the
// "Hot in X" sections on Explore.
const SPOTLIGHT_POOL = 120
const SPOTLIGHT_PER_CATEGORY = 3
const SPOTLIGHT_SECTIONS = 3

export async function getCategorySpotlights(): Promise<CategorySpotlight[]> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'posts',
    where: { or: [{ image: { exists: true } }, { video: { exists: true } }] },
    sort: '-createdAt',
    limit: SPOTLIGHT_POOL,
    depth: 2,
    pagination: false,
    user,
    overrideAccess: false,
  })

  const ranked = (await hydratePosts(result.docs, user)).sort(
    (a, b) => engagementScore(b) - engagementScore(a),
  )

  const groups = new Map<PostCategory, PostCardData[]>()
  for (const post of ranked) {
    const category = post.category ?? 'kwento'
    const group = groups.get(category)
    if (!group) groups.set(category, [post])
    else if (group.length < SPOTLIGHT_PER_CATEGORY) group.push(post)
  }

  const groupScore = (posts: PostCardData[]) =>
    posts.reduce((sum, post) => sum + engagementScore(post), 0)

  return [...groups.entries()]
    .filter(([, posts]) => posts.length >= 2)
    .sort((a, b) => groupScore(b[1]) - groupScore(a[1]))
    .slice(0, SPOTLIGHT_SECTIONS)
    .map(([category, posts]) => ({ category, posts }))
}

const TAG_POOL = 100

// Most-used hashtags across recent posts — powers the trending chips on
// Explore. Counts posts containing each tag rather than raw occurrences.
export async function getTrendingTags(limit = 8): Promise<string[]> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'posts',
    where: { content: { contains: '#' } },
    sort: '-createdAt',
    limit: TAG_POOL,
    depth: 0,
    select: { content: true },
    pagination: false,
    user,
    overrideAccess: false,
  })

  const counts = new Map<string, number>()
  for (const post of result.docs) {
    for (const tag of extractHashtags(post.content ?? '')) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([tag]) => `#${tag}`)
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export async function searchPosts(query: string, page = 1): Promise<Paged<PostCardData>> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const trimmed = query.trim()
  if (!trimmed) return getTrendingPosts(page)

  // Hashtag queries (#tag) match the exact tag only — `contains` is substring
  // matching, so '#foo' would otherwise also surface '#foobar'. The DB
  // pre-filters the candidates; a boundary-aware re-test drops the extras.
  const tag = hashtagQuery(trimmed)

  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'posts',
    where: { content: { contains: tag ? `#${tag}` : trimmed } },
    sort: '-createdAt',
    page,
    limit: 20,
    depth: 2,
    user,
    overrideAccess: false,
  })

  const items = await hydratePosts(result.docs, user)
  if (!tag) return { items, hasMore: result.hasNextPage }

  const tagRe = new RegExp(`#${escapeRegExp(tag)}(?![\\p{L}\\p{N}_])`, 'iu')
  return {
    items: items.filter((post) => post.content != null && tagRe.test(post.content)),
    hasMore: result.hasNextPage,
  }
}

export interface FeedPage {
  posts: PostCardData[]
  hasMore: boolean
}

export interface MediaItem {
  id: number
  postId: number
  url: string
  // NSFW-category post — tiles blur and open the gated PostSheet instead of
  // the raw lightbox.
  nsfw: boolean
}

export type MediaType = 'images' | 'videos'

// All media a user has posted, newest first — powers the profile Media
// tab's Photos and Videos walls. Videos map to their stream thumbnail.
// `publicOnly` (used by the public profile page) limits to public posts of
// public accounts. Signed-out readers get the same constraint inlined —
// access control can't apply the nested author.isPrivate path for them
// (users read is authenticated-only), and the path can't appear in `where`
// while access is on. Signed-in callers rely on canReadPosts, which scopes
// to posts they may read (followed authors' followers-only and mutuals'
// private-account posts included).
export async function getUserMedia(
  authorId: number,
  page = 1,
  publicOnly = false,
  mediaType: MediaType = 'images',
): Promise<Paged<MediaItem>> {
  const user = await getCurrentUser()

  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'posts',
    where: {
      and: [
        { author: { equals: authorId } },
        mediaType === 'videos' ? { video: { exists: true } } : { image: { exists: true } },
        ...(publicOnly || !user ? publicPostClauses() : []),
      ],
    },
    sort: '-createdAt',
    page,
    limit: 30,
    depth: 1,
    select:
      mediaType === 'videos' ? { video: true, category: true } : { image: true, category: true },
    // Anonymous queries run with access off — the inline publicPostClauses
    // above is the constraint, evaluated as a plain DB filter like getPost.
    ...(user ? { user, overrideAccess: false as const } : {}),
  })

  const items = result.docs.flatMap((post): MediaItem[] => {
    const nsfw = post.category === 'nsfw'
    if (mediaType === 'videos') {
      const video = post.video
      if (typeof video !== 'object' || video === null) return []
      const { id, thumbnailUrl } = toVideoData(video as Video)
      return [{ id, postId: post.id, url: thumbnailUrl, nsfw }]
    }
    return (Array.isArray(post.image) ? post.image : [])
      .filter((m): m is Media => typeof m === 'object' && m !== null)
      .map((m) => ({ id: m.id, postId: post.id, url: mediaUrl(m), nsfw }))
      .filter((i): i is MediaItem => Boolean(i.url))
  })

  return { items, hasMore: result.hasNextPage }
}

// Author scope + media/category filters shared by feed queries — a single
// author's posts or the viewer's followees' posts. Returns null when the
// scope can match nothing (the viewer follows nobody).
async function feedWhere(
  payload: PayloadClient,
  user: User,
  options: { authorId?: number; mediaFilter?: MediaFilter; category?: PostCategory | 'all' },
): Promise<Where | null> {
  const { authorId, mediaFilter, category } = options
  const filters = [...mediaFilterClauses(mediaFilter), ...categoryFilterClauses(category)]
  if (authorId) {
    return { and: [{ author: { equals: authorId } }, ...filters] }
  }
  const following = await payload.find({
    collection: 'follows',
    where: { follower: { equals: user.id } },
    limit: 2000,
    depth: 0,
    pagination: false,
    user,
    overrideAccess: false,
  })
  const authorIds = following.docs.map((follow) =>
    typeof follow.following === 'object' ? follow.following.id : follow.following,
  )
  if (authorIds.length === 0) return null
  return { and: [{ author: { in: authorIds } }, ...filters] }
}

// Cap for a single "new posts" fetch — a burst beyond this is picked up on
// the next poll, advancing the cursor each time.
const NEW_POSTS_LIMIT = 50

// Posts newer than the feed's current head — powers the live "new posts"
// pill. The (createdAt, id) cursor keeps same-timestamp inserts since ids
// are serial. Saved feeds return empty — save events keep them in sync.
export async function getNewerPosts(options: {
  afterId: number
  afterCreatedAt: string
  authorId?: number
  feed?: 'following' | 'saved'
  mediaFilter?: MediaFilter
  category?: PostCategory | 'all'
  from?: string
  to?: string
}): Promise<FeedPage> {
  const { afterId, afterCreatedAt, authorId, feed, mediaFilter, category, from, to } = options
  if (!authorId && feed === 'saved') return { posts: [], hasMore: false }

  const user = await getCurrentUser()
  const payload = await getPayloadClient()

  const fresh: Where = {
    or: [
      { createdAt: { greater_than: afterCreatedAt } },
      { and: [{ createdAt: { equals: afterCreatedAt } }, { id: { greater_than: afterId } }] },
    ],
  }

  let where: Where | null
  let access: { overrideAccess: boolean; user?: User }
  if (user) {
    where = await feedWhere(payload, user, { authorId, mediaFilter, category })
    access = { overrideAccess: false, user }
  } else {
    // Same anonymous constraint as loadMorePosts — only reachable from
    // public-profile feeds.
    if (!authorId) return { posts: [], hasMore: false }
    where = { and: [{ author: { equals: authorId } }, ...publicPostClauses()] }
    access = { overrideAccess: true }
  }
  if (!where) return { posts: [], hasMore: false }

  // Cheap existence check before the hydrated find — polls almost always
  // come back empty, and pushed feed:new events can trigger a burst of
  // refetches that race the cursor.
  const dates = dateRangeClauses(from, to)
  const newer = await payload.count({
    collection: 'posts',
    where: { and: [where, fresh, ...dates] },
    ...access,
  })
  if (newer.totalDocs === 0) return { posts: [], hasMore: false }

  const result = await payload.find({
    collection: 'posts',
    where: { and: [where, fresh, ...dates] },
    sort: '-createdAt',
    limit: NEW_POSTS_LIMIT,
    depth: 2,
    pagination: false,
    ...access,
  })

  return { posts: await hydratePosts(result.docs, user), hasMore: false }
}

export async function loadMorePosts(options: {
  page: number
  authorId?: number
  feed?: 'following' | 'saved'
  mediaFilter?: MediaFilter
  category?: PostCategory | 'all'
  sort?: FeedSort
  from?: string
  to?: string
  // Home-feed pool split — the client sends the session timestamp (the
  // seen-set is frozen at it) plus which pool to page. Absent → legacy
  // chronological behavior everywhere else.
  seenBefore?: string
  pool?: 'unseen' | 'seen'
}): Promise<FeedPage> {
  const user = await getCurrentUser()

  const payload = await getPayloadClient()
  const { page, authorId, feed, mediaFilter, category, sort, from, to, seenBefore, pool } = options
  const orderBy = sort === 'oldest' ? 'createdAt' : '-createdAt'
  const dates = dateRangeClauses(from, to)

  // Signed-out readers only arrive here from public profiles — serve the
  // author's public posts with the same limits anonymous canReadPosts applies.
  if (!user) {
    if (!authorId) return { posts: [], hasMore: false }
    const result = await payload.find({
      collection: 'posts',
      where: {
        and: [
          { author: { equals: authorId } },
          ...publicPostClauses(),
          ...mediaFilterClauses(mediaFilter),
          ...categoryFilterClauses(category),
          ...dates,
        ],
      },
      sort: orderBy,
      page,
      limit: FEED_PAGE_SIZE,
      depth: 2,
    })
    return { posts: await hydratePosts(result.docs, null), hasMore: result.hasNextPage }
  }

  if (!authorId && feed === 'saved') return getSavedPosts(user, page)

  // Home-feed pool mode — the followee list feeds both the post scope and
  // the seen-id scoping, so it builds its own where instead of feedWhere.
  if (!authorId && feed === 'following' && pool) {
    const { authorIds } = await getFollowGraph(payload, user)
    if (authorIds.length === 0) return { posts: [], hasMore: false }
    const seenIds = await seenPostIds(user, seenBefore, authorIds)

    if (pool === 'seen') {
      if (seenIds.length === 0) return { posts: [], hasMore: false }
      const result = await payload.find({
        collection: 'posts',
        where: {
          and: [
            { author: { in: authorIds } },
            { id: { in: seenIds } },
            ...mediaFilterClauses(mediaFilter),
            ...categoryFilterClauses(category),
            ...dates,
          ],
        },
        sort: orderBy,
        page,
        limit: FEED_PAGE_SIZE,
        depth: 2,
        user,
        overrideAccess: false,
      })
      return { posts: await hydratePosts(result.docs, user), hasMore: result.hasNextPage }
    }

    // pool === 'unseen' — scored ranking for newest-first; 'oldest' falls
    // back to a plain chronological exclusion.
    if (sort === 'oldest') {
      const result = await payload.find({
        collection: 'posts',
        where: {
          and: [
            { author: { in: authorIds } },
            { id: { not_in: seenIds } },
            ...mediaFilterClauses(mediaFilter),
            ...categoryFilterClauses(category),
            ...dates,
          ],
        },
        sort: orderBy,
        page,
        limit: FEED_PAGE_SIZE,
        depth: 2,
        user,
        overrideAccess: false,
      })
      return { posts: await hydratePosts(result.docs, user), hasMore: result.hasNextPage }
    }
    return getUnseenFeedPage(payload, user, {
      page,
      authorIds,
      seenIds,
      mediaFilter,
      category,
      from,
      to,
    })
  }

  const where = await feedWhere(payload, user, { authorId, mediaFilter, category })
  if (!where) return { posts: [], hasMore: false }

  const result = await payload.find({
    collection: 'posts',
    where: dates.length > 0 ? { and: [where, ...dates] } : where,
    sort: orderBy,
    page,
    limit: FEED_PAGE_SIZE,
    depth: 2,
    user,
    overrideAccess: false,
  })

  return {
    posts: await hydratePosts(result.docs, user),
    hasMore: result.hasNextPage,
  }
}
