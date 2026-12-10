import type {
  Badge,
  CardRoom,
  Comment,
  MailAttachment,
  MailDraft,
  Media,
  Message,
  NhieRoom,
  Notification,
  Post,
  SpinRoom,
  Testimonial,
  Thread,
  User,
  Video,
  VideokeRoom,
} from '@/payload-types'

import { isAdult } from './age'
import { streamHostname } from './bunny'
import {
  type PostCategory,
  type PostHeat,
  type PostMood,
  isPostCategory,
  isPostHeat,
  isPostMood,
} from './categories'
import type { LinkPreviewData } from './links'
import { toCdnUrl } from './cdn'
import { levelForPoints, type LevelInfo } from './levels'
import { isActiveSupporter } from './subscription'

const isObj = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export const relId = (value: unknown): number | null => {
  if (isObj(value)) return (value as { id: number }).id
  return typeof value === 'number' ? value : null
}

export function avatarUrl(user: User): string | undefined {
  if (!isObj(user.avatar)) return undefined
  return toCdnUrl((user.avatar as Media).url)
}

export function coverUrl(user: User): string | undefined {
  if (!isObj(user.cover)) return undefined
  return toCdnUrl((user.cover as Media).url)
}

export function mediaUrl(media: Media | number | null | undefined) {
  if (!isObj(media)) return undefined
  return toCdnUrl((media as Media).url)
}

// Creator-card background (users.creator.coverImage) — needs depth ≥ 1 on the
// user fetch, same as avatar/cover.
export function creatorCoverUrl(user: User): string | undefined {
  return mediaUrl(user.creator?.coverImage as Media | number | null | undefined)
}

// Feed media filter — 'all' shows everything, 'media' requires at least one
// image or video attachment, 'images'/'videos' require that specific kind.
export type MediaFilter = 'all' | 'media' | 'images' | 'videos'

export const isMediaFilter = (value: unknown): value is MediaFilter =>
  value === 'all' || value === 'media' || value === 'images' || value === 'videos'

// Feed ordering — 'newest' is the default timeline order, 'oldest' walks the
// author's history from the first post forward.
export type FeedSort = 'newest' | 'oldest'

export const isFeedSort = (value: unknown): value is FeedSort =>
  value === 'newest' || value === 'oldest'

// Post audience — 'public' is visible to everyone, 'followers' to the
// author's followers, 'mutuals' to users the author follows who also
// follow back.
export type PostVisibility = 'public' | 'followers' | 'mutuals' | 'subscribers'

export const isPostVisibility = (value: unknown): value is PostVisibility =>
  value === 'public' ||
  value === 'followers' ||
  value === 'mutuals' ||
  value === 'subscribers'

export interface Paged<T> {
  items: T[]
  hasMore: boolean
}

// Video on a post card — lives on Bunny Stream; URLs derive from the guid.
export interface PostVideoData {
  id: number
  status: 'processing' | 'ready' | 'failed'
  hlsUrl: string
  thumbnailUrl: string
  duration: number | null
  aspectRatio: number | null
  playCount: number
}

export function toVideoData(video: Video): PostVideoData {
  const host = streamHostname()
  const { bunnyVideoId, width, height } = video
  return {
    id: video.id,
    status:
      video.status === 'ready' ? 'ready' : video.status === 'failed' ? 'failed' : 'processing',
    hlsUrl: host ? `${host}/${bunnyVideoId}/playlist.m3u8` : '',
    thumbnailUrl: host ? `${host}/${bunnyVideoId}/thumbnail_3.jpg` : '',
    duration: video.duration ?? null,
    aspectRatio: width && height ? width / height : null,
    playCount: video.playCount ?? 0,
  }
}

// Narrows a post's `link` json field into card data — anything malformed
// drops to undefined and no card renders.
export function toLinkPreview(value: unknown): LinkPreviewData | undefined {
  if (!isObj(value)) return undefined
  const url = typeof value.url === 'string' ? value.url : undefined
  if (!url) return undefined
  const str = (key: string) => {
    const v = value[key]
    return typeof v === 'string' && v ? v : undefined
  }
  return {
    url,
    title: str('title'),
    description: str('description'),
    image: str('image'),
    siteName: str('siteName'),
    embedColor: str('embedColor'),
  }
}

// A poll attached to a Tanong post — `key` is the stable id votes point at,
// `votes` is hydrated per feed page (not stored on the row).
export interface PollData {
  options: { key: string; text: string; votes: number }[]
  totalVotes: number
  myVote: string | null
}

// Food trip/Gala place pin — `lat`/`lon` present when the author picked a
// real map location (Photon); text-only places render without a map.
export interface PlaceData {
  name: string
  label?: string
  // OSM venue tag from the Photon pick (e.g. 'restaurant', 'fast_food') —
  // rendered as a chip on the place card.
  type?: string
  lat?: number
  lon?: number
}

const num = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

// Narrows a post's `place` group into card data — a name is required for the
// place to render at all.
export function toPlaceData(value: unknown): PlaceData | null {
  if (!isObj(value)) return null
  const name = typeof value.name === 'string' && value.name.trim() ? value.name : undefined
  if (!name) return null
  return {
    name,
    label: typeof value.label === 'string' && value.label ? value.label : undefined,
    type: typeof value.type === 'string' && value.type ? value.type : undefined,
    lat: num(value.lat),
    lon: num(value.lon),
  }
}

// A meme attached to a Memes post — picked from 9GAG via the composer search;
// `videoUrl` is present for animated memes, `imageUrl` is the poster/still.
export interface MemeData {
  title: string
  url: string
  imageUrl: string
  videoUrl?: string
}

// Narrows a post's `meme` group — needs at least the 9GAG link and an image
// to render anything meaningful.
export function toMemeData(value: unknown): MemeData | null {
  if (!isObj(value)) return null
  const str = (key: string) => {
    const v = value[key]
    return typeof v === 'string' && v.trim() ? v : undefined
  }
  const url = str('url')
  const imageUrl = str('imageUrl')
  if (!url || !imageUrl) return null
  return { title: str('title') ?? '', url, imageUrl, videoUrl: str('videoUrl') }
}

// A song attached to a Tugtugan post — picked from Deezer via the composer
// search. The 30s preview mp3 is NOT stored (Deezer signs it with a ~13min
// expiry); the card refetches it lazily through `trackPreviewUrl` on play.
export interface TrackData {
  trackId: number
  title: string
  artist: string
  url: string
  coverUrl: string
}

// Narrows a post's `track` group — needs the Deezer id (for the preview
// lookup) and the link/cover to render.
export function toTrackData(value: unknown): TrackData | null {
  if (!isObj(value)) return null
  const str = (key: string) => {
    const v = value[key]
    return typeof v === 'string' && v.trim() ? v : undefined
  }
  const trackId = num(value.trackId)
  const url = str('url')
  const coverUrl = str('coverUrl')
  if (trackId === undefined || !url || !coverUrl) return null
  return { trackId, title: str('title') ?? '', artist: str('artist') ?? '', url, coverUrl }
}

// The original post embedded inside a share — read-only display data.
export interface EmbeddedPostData {
  id: number
  authorId: number
  content: string | null
  imageUrls: string[]
  video?: PostVideoData
  linkPreview?: LinkPreviewData
  category: PostCategory
  mood?: PostMood | null
  heat?: PostHeat | null
  place?: PlaceData | null
  meme?: MemeData | null
  track?: TrackData | null
  poll?: PollData
  createdAt: string
  authorName: string
  authorUsername: string
  authorAvatarUrl?: string
  authorIsCreator?: boolean
}

// A mutual tagged on a post — rendered as the "with …" line on cards and as
// the editable selection in the composer/edit forms.
export interface PostTagData {
  id: number
  name: string
  username: string
}

export interface PostCardData {
  id: number
  content: string | null
  images: { id: number; url: string }[]
  video?: PostVideoData
  linkPreview?: LinkPreviewData
  createdAt: string
  authorName: string
  authorUsername: string
  authorAvatarUrl?: string
  authorIsCreator?: boolean
  taggedUsers: PostTagData[]
  likeCount: number
  commentCount: number
  likedByMe: boolean
  likers: { name: string; username: string; avatarUrl?: string }[]
  latestComments: {
    authorName: string
    authorUsername: string
    authorAvatarUrl?: string
    authorIsCreator?: boolean
    content: string
  }[]
  shareCount: number
  sharedByMe: boolean
  sharedPost?: EmbeddedPostData
  savedByMe: boolean
  saveCount: number
  pinned: boolean
  category: PostCategory | null
  mood?: PostMood | null
  heat?: PostHeat | null
  place?: PlaceData | null
  meme?: MemeData | null
  track?: TrackData | null
  poll?: PollData
  canEdit: boolean
  canShare: boolean
  commentsDisabled: boolean
  viewerAuthenticated: boolean
  // NSFW gate state — booleans only, the birthday itself never leaves the server.
  viewerHasBirthday: boolean
  viewerIsAdult: boolean
  visibility: PostVisibility
}

export interface PostCardExtras {
  likeCount: number
  commentCount: number
  likedByMe: boolean
  likers?: PostCardData['likers']
  latestComments?: PostCardData['latestComments']
  shareCount?: number
  sharedByMe?: boolean
  sharedPost?: EmbeddedPostData
  savedByMe?: boolean
  saveCount?: number
  poll?: PollData
}

export function toPostCardData(
  post: Post,
  viewer: User | null,
  {
    likeCount,
    commentCount,
    likedByMe,
    likers = [],
    latestComments = [],
    shareCount = 0,
    sharedByMe = false,
    sharedPost,
    savedByMe = false,
    saveCount = 0,
    poll,
  }: PostCardExtras,
): PostCardData {
  const author = post.author as User
  const images = (Array.isArray(post.image) ? post.image : [])
    .filter((m): m is Media => isObj(m))
    .map((m) => ({ id: m.id, url: mediaUrl(m) }))
    .filter((i): i is { id: number; url: string } => Boolean(i.url))

  return {
    id: post.id,
    content: post.content ?? null,
    images,
    video: isObj(post.video) ? toVideoData(post.video as Video) : undefined,
    linkPreview: toLinkPreview(post.link),
    createdAt: post.createdAt,
    authorName: author.name,
    authorUsername: author.username,
    authorAvatarUrl: avatarUrl(author),
    authorIsCreator: isActiveSupporter(author),
    taggedUsers: (Array.isArray(post.taggedUsers) ? post.taggedUsers : [])
      .filter((u): u is User => isObj(u))
      .map((u) => ({ id: u.id, name: u.name, username: u.username })),
    likeCount,
    commentCount,
    likedByMe,
    likers,
    latestComments,
    shareCount,
    sharedByMe,
    sharedPost,
    savedByMe,
    saveCount,
    pinned: Boolean(post.pinned),
    category: isPostCategory(post.category) ? post.category : 'kwento',
    mood: isPostMood(post.mood) ? post.mood : null,
    heat: isPostHeat(post.heat) ? post.heat : null,
    place: toPlaceData(post.place),
    meme: toMemeData(post.meme),
    track: toTrackData(post.track),
    poll,
    canEdit: viewer !== null && author.id === viewer.id,
    viewerAuthenticated: viewer !== null,
    viewerHasBirthday: Boolean(viewer?.birthday),
    viewerIsAdult: isAdult(viewer?.birthday),
    // Reposts target the embedded original when present; your own posts and
    // your own share cards can't be reposted.
    canShare:
      viewer !== null &&
      post.visibility === 'public' &&
      author.id !== viewer.id &&
      (sharedPost?.authorId ?? author.id) !== viewer.id,
    visibility: isPostVisibility(post.visibility) ? post.visibility : 'public',
    // The author can still comment on their own post when comments are off.
    commentsDisabled: author.commentPermission === 'off' && author.id !== viewer?.id,
  }
}

// Serialized form of a user's `about` blocks — safe to pass to client
// components and back to the updateAbout action.
export type AboutBlockData =
  | { key: string; id?: string; type: 'section'; heading: string; body: string }
  | {
      key: string
      id?: string
      type: 'list'
      heading: string
      items: { title: string; description: string }[]
    }
  | {
      key: string
      id?: string
      type: 'links'
      heading: string
      items: { label: string; url: string }[]
    }
  | {
      key: string
      id?: string
      type: 'image'
      mediaId: number | null
      url?: string
      caption: string
    }
  | { key: string; id?: string; type: 'embed'; url: string; caption: string }
  | {
      key: string
      id?: string
      type: 'details'
      heading: string
      items: { label: string; value: string }[]
    }
  | { key: string; id?: string; type: 'quote'; text: string; attribution: string }
  | {
      key: string
      id?: string
      type: 'stats'
      heading: string
      items: { value: string; label: string }[]
    }
  | {
      key: string
      id?: string
      type: 'gallery'
      heading: string
      items: { mediaId: number | null; url?: string; caption: string }[]
    }

export function toAboutBlocks(user: User): AboutBlockData[] {
  if (!Array.isArray(user.about)) return []

  return user.about.flatMap((block, index): AboutBlockData[] => {
    const key = block.id ?? `block-${index}`
    switch (block.blockType) {
      case 'section': {
        const heading = (block.heading ?? '').trim()
        const body = (block.body ?? '').trim()
        if (!heading && !body) return []
        return [
          {
            key,
            id: block.id ?? undefined,
            type: 'section',
            heading,
            body,
          },
        ]
      }
      case 'list': {
        const items = (block.items ?? [])
          .map((item) => ({
            title: (item.value ?? '').trim(),
            description: (item.description ?? '').trim(),
          }))
          .filter((item) => item.title)
        const heading = (block.heading ?? '').trim()
        if (!heading && items.length === 0) return []
        return [{ key, id: block.id ?? undefined, type: 'list', heading, items }]
      }
      case 'links': {
        const items = (block.items ?? [])
          .map((item) => ({
            label: (item.label ?? '').trim(),
            url: (item.url ?? '').trim(),
          }))
          .filter((item) => item.label && item.url)
        const heading = (block.heading ?? '').trim()
        if (!heading && items.length === 0) return []
        return [{ key, id: block.id ?? undefined, type: 'links', heading, items }]
      }
      case 'image': {
        const url = mediaUrl(block.image)
        if (!url) return []
        const mediaId = relId(block.image)
        return [
          {
            key,
            id: block.id ?? undefined,
            type: 'image',
            mediaId,
            url,
            caption: (block.caption ?? '').trim(),
          },
        ]
      }
      case 'embed': {
        const url = (block.url ?? '').trim()
        if (!url) return []
        return [
          {
            key,
            id: block.id ?? undefined,
            type: 'embed',
            url,
            caption: (block.caption ?? '').trim(),
          },
        ]
      }
      case 'details': {
        const items = (block.items ?? [])
          .map((item) => ({
            label: (item.label ?? '').trim(),
            value: (item.value ?? '').trim(),
          }))
          .filter((item) => item.label && item.value)
        const heading = (block.heading ?? '').trim()
        if (!heading && items.length === 0) return []
        return [{ key, id: block.id ?? undefined, type: 'details', heading, items }]
      }
      case 'quote': {
        const text = (block.text ?? '').trim()
        if (!text) return []
        return [
          {
            key,
            id: block.id ?? undefined,
            type: 'quote',
            text,
            attribution: (block.attribution ?? '').trim(),
          },
        ]
      }
      case 'stats': {
        const items = (block.items ?? [])
          .map((item) => ({
            value: (item.value ?? '').trim(),
            label: (item.label ?? '').trim(),
          }))
          .filter((item) => item.value && item.label)
        const heading = (block.heading ?? '').trim()
        if (!heading && items.length === 0) return []
        return [{ key, id: block.id ?? undefined, type: 'stats', heading, items }]
      }
      case 'gallery': {
        const items = (block.items ?? []).flatMap((item) => {
          const url = mediaUrl(item.image)
          if (!url) return []
          return [
            {
              mediaId: relId(item.image),
              url,
              caption: (item.caption ?? '').trim(),
            },
          ]
        })
        const heading = (block.heading ?? '').trim()
        if (!heading && items.length === 0) return []
        return [{ key, id: block.id ?? undefined, type: 'gallery', heading, items }]
      }
      default:
        return []
    }
  })
}

// One earned badge as rendered on a profile — flattened from the award row
// and its badge definition.
export interface BadgeData {
  slug: string
  name: string
  description: string | null
  icon: string
  tier: 'bronze' | 'silver' | 'gold'
  awardedAt: string
}

// One badge definition as rendered on the profile progress panel — `earned`
// awards render a full bar; unearned ones show current/required progress.
// `required` is null for manual (admin-granted) badges.
export interface BadgeProgressData {
  slug: string
  name: string
  description: string | null
  icon: string
  tier: 'bronze' | 'silver' | 'gold'
  earned: boolean
  awardedAt: string | null
  current: number
  required: number | null
  unit: string
}

export interface UserCardData {
  id: number
  name: string
  username: string
  bio: string | null
  avatarUrl?: string
  coverUrl?: string
  isFollowing: boolean
  isSelf: boolean
  followerCount?: number
  points: number
  level: LevelInfo
  // Active Suki/Alamat subscriber — shows the Creator mark next to the name.
  isCreator: boolean
}

export function toUserCardData(
  user: User,
  viewer: User | null,
  isFollowing: boolean,
  followerCount?: number,
): UserCardData {
  const points = user.points ?? 0
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    bio: user.bio ?? null,
    avatarUrl: avatarUrl(user),
    coverUrl: coverUrl(user),
    isFollowing,
    isSelf: user.id === viewer?.id,
    followerCount,
    points,
    level: levelForPoints(points),
    isCreator: isActiveSupporter(user),
  }
}

export interface CommentData {
  id: number
  content: string
  createdAt: string
  authorName: string
  authorUsername: string
  authorAvatarUrl?: string
  authorIsCreator?: boolean
  canEdit: boolean
  replyCount: number
  parentId?: number
  // Flattened reply-to-reply: the username of the comment directly
  // answered, rendered as the reply's "@author" prefix.
  replyToAuthorUsername?: string
}

export function toCommentData(
  comment: Comment,
  viewer: User | null,
  replyCount = 0,
): CommentData {
  const author = comment.author as User
  const replyToAuthor =
    comment.replyTo && typeof comment.replyTo === 'object'
      ? ((comment.replyTo as Comment).author as User)
      : null
  return {
    id: comment.id,
    content: comment.content,
    createdAt: comment.createdAt,
    authorName: author.name,
    authorUsername: author.username,
    authorAvatarUrl: avatarUrl(author),
    authorIsCreator: isActiveSupporter(author),
    canEdit: viewer !== null && author.id === viewer.id,
    replyCount,
    parentId: relId(comment.parent) ?? undefined,
    replyToAuthorUsername:
      replyToAuthor && typeof replyToAuthor === 'object' ? replyToAuthor.username : undefined,
  }
}

export interface TestimonialData {
  id: number
  content: string
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
  authorId: number
  authorName: string
  authorUsername: string
  authorAvatarUrl?: string
  authorIsCreator?: boolean
  recipientId: number
  recipientName: string
  recipientUsername: string
  recipientAvatarUrl?: string
  canEdit: boolean
  canModerate: boolean
}

export function toTestimonialData(
  testimonial: Testimonial,
  viewer: User | null,
): TestimonialData | null {
  const author = isObj(testimonial.author) ? (testimonial.author as User) : null
  const recipient = isObj(testimonial.recipient) ? (testimonial.recipient as User) : null
  if (!author || !recipient) return null

  return {
    id: testimonial.id,
    content: testimonial.content,
    status:
      testimonial.status === 'approved' || testimonial.status === 'rejected'
        ? testimonial.status
        : 'pending',
    createdAt: testimonial.createdAt,
    authorId: author.id,
    authorName: author.name,
    authorUsername: author.username,
    authorAvatarUrl: avatarUrl(author),
    authorIsCreator: isActiveSupporter(author),
    recipientId: recipient.id,
    recipientName: recipient.name,
    recipientUsername: recipient.username,
    recipientAvatarUrl: avatarUrl(recipient),
    canEdit: viewer !== null && author.id === viewer.id,
    canModerate: viewer !== null && recipient.id === viewer.id,
  }
}

export interface NotificationData {
  id: number
  type:
    | 'like'
    | 'comment'
    | 'reply'
    | 'follow'
    | 'testimonial'
    | 'badge'
    | 'hangout_invite'
    | 'hangout_request'
    | 'tag'
    | 'report'
  read: boolean
  createdAt: string
  actorName: string
  actorUsername: string
  actorAvatarUrl?: string
  actorIsCreator?: boolean
  postId?: number
  postSnippet?: string
  // First visual attached to the post (image upload, video still, meme,
  // track cover, or link OG image) — rendered as the row's right-side thumb.
  postThumbnailUrl?: string
  postHasVideo?: boolean
  // Set when the notification points at a comment — 'tag' rows use it to
  // tell a comment mention ("mentioned you in a comment") from a post tag.
  commentId?: number
  commentSnippet?: string
  testimonialSnippet?: string
  // 'received' — the actor wrote you a testimonial (awaiting your approval);
  // 'approved' — the actor approved one you wrote.
  testimonialEvent?: 'received' | 'approved'
  // Set on type 'badge' — the definition that was granted. The "actor" on a
  // badge notification is the recipient themself.
  badgeName?: string
  badgeIcon?: string
  badgeTier?: 'bronze' | 'silver' | 'gold'
  // Set on 'hangout_invite' (room you were invited to) and 'hangout_request'
  // (room the actor asked to join) — exactly one of the four is populated,
  // matching which hangout app the room belongs to.
  videokeRoomId?: number
  videokeRoomName?: string
  cardRoomId?: number
  cardRoomName?: string
  nhieRoomId?: number
  nhieRoomName?: string
  spinRoomId?: number
  spinRoomName?: string
}

export const snippet = (value: unknown): string | undefined => {
  if (!isObj(value)) return undefined
  const content = (value as { content?: string | null }).content
  if (!content) return undefined
  const text = content.replace(/\s+/g, ' ').trim()
  return text.length > 80 ? `${text.slice(0, 80)}…` : text
}

// First visual attached to a post, for the notification row's right-side
// thumbnail — image upload → ready video still → meme → track cover → link
// OG image, matching the tile precedence in RailPostCard plus the specialty
// attachments. Shares fall through to the embedded original's media (share
// cards display the original, and shares serialize only one level deep).
const postThumbnail = (post: Post, fromShared = false): { url?: string; hasVideo: boolean } => {
  const image = (Array.isArray(post.image) ? post.image : []).find(isObj) as Media | undefined
  const imageUrl = image ? mediaUrl(image) : undefined
  if (imageUrl) return { url: imageUrl, hasVideo: false }

  const video = isObj(post.video) ? (post.video as Video) : null
  if (video?.status === 'ready') {
    const { thumbnailUrl } = toVideoData(video)
    if (thumbnailUrl) return { url: thumbnailUrl, hasVideo: true }
  }

  const memeUrl = toMemeData(post.meme)?.imageUrl
  if (memeUrl) return { url: memeUrl, hasVideo: false }

  const trackUrl = toTrackData(post.track)?.coverUrl
  if (trackUrl) return { url: trackUrl, hasVideo: false }

  const linkUrl = toLinkPreview(post.link)?.image
  if (linkUrl) return { url: linkUrl, hasVideo: false }

  const shared = !fromShared && isObj(post.sharedPost) ? (post.sharedPost as Post) : null
  return shared ? postThumbnail(shared, true) : { hasVideo: false }
}

export function toNotificationData(notification: Notification): NotificationData | null {
  const actor = notification.actor
  if (!isObj(actor)) return null

  // The actor being the testimonial's author means "they wrote you one";
  // otherwise the actor is the recipient who approved yours.
  const testimonial = notification.testimonial
  const testimonialEvent = isObj(testimonial)
    ? relId((testimonial as Testimonial).author) === actor.id
      ? 'received'
      : 'approved'
    : undefined

  const badge = isObj(notification.badge) ? (notification.badge as Badge) : null

  const thumbnail = isObj(notification.post)
    ? postThumbnail(notification.post as Post)
    : null

  const videokeRoom = isObj(notification.videokeRoom)
    ? (notification.videokeRoom as VideokeRoom)
    : null
  const videokeRoomName = videokeRoom
    ? (typeof videokeRoom.name === 'string' && videokeRoom.name.trim()) ||
      `${isObj(videokeRoom.host) ? (videokeRoom.host as User).name : 'Someone'}'s videoke`
    : undefined

  const cardRoom = isObj(notification.cardRoom) ? (notification.cardRoom as CardRoom) : null
  const cardRoomName = cardRoom
    ? (typeof cardRoom.name === 'string' && cardRoom.name.trim()) ||
      `${isObj(cardRoom.host) ? (cardRoom.host as User).name : 'Someone'}'s card game`
    : undefined

  const nhieRoom = isObj(notification.nhieRoom) ? (notification.nhieRoom as NhieRoom) : null
  const nhieRoomName = nhieRoom
    ? (typeof nhieRoom.name === 'string' && nhieRoom.name.trim()) ||
      `${isObj(nhieRoom.host) ? (nhieRoom.host as User).name : 'Someone'}'s Never Have I Ever`
    : undefined

  const spinRoom = isObj(notification.spinRoom) ? (notification.spinRoom as SpinRoom) : null
  const spinRoomName = spinRoom
    ? (typeof spinRoom.name === 'string' && spinRoom.name.trim()) ||
      `${isObj(spinRoom.host) ? (spinRoom.host as User).name : 'Someone'}'s Spin the Bottle`
    : undefined

  return {
    id: notification.id,
    type: notification.type,
    read: Boolean(notification.read),
    createdAt: notification.createdAt,
    actorName: (actor as User).name,
    actorUsername: (actor as User).username,
    actorAvatarUrl: avatarUrl(actor as User),
    actorIsCreator: isActiveSupporter(actor as User),
    postId: relId(notification.post) ?? undefined,
    postSnippet: snippet(notification.post),
    postThumbnailUrl: thumbnail?.url,
    postHasVideo: thumbnail?.hasVideo || undefined,
    commentId: relId(notification.comment) ?? undefined,
    commentSnippet: snippet(notification.comment),
    testimonialSnippet: snippet(notification.testimonial),
    testimonialEvent,
    badgeName: badge?.name,
    badgeIcon: badge?.icon ?? undefined,
    badgeTier:
      badge?.tier === 'silver' || badge?.tier === 'gold'
        ? badge.tier
        : badge
          ? 'bronze'
          : undefined,
    videokeRoomId: relId(notification.videokeRoom) ?? undefined,
    videokeRoomName,
    cardRoomId: relId(notification.cardRoom) ?? undefined,
    cardRoomName,
    nhieRoomId: relId(notification.nhieRoom) ?? undefined,
    nhieRoomName,
    spinRoomId: relId(notification.spinRoom) ?? undefined,
    spinRoomName,
  }
}

// One row in the home Activities tab — something a followed user did, or an
// opted-in member viewing the feed owner's profile.
// Which fields are populated depends on `type`: post fields for like/comment,
// target fields for follow/testimonial.
export interface ActivityData {
  id: string
  type: 'like' | 'comment' | 'follow' | 'testimonial' | 'badge' | 'profile_view' | 'hangout_join'
  createdAt: string
  actorName: string
  actorUsername: string
  actorAvatarUrl?: string
  actorIsCreator?: boolean
  // The badge the actor earned — only set on 'badge' activities.
  badgeEarned?: BadgeData
  postId?: number
  postSnippet?: string
  postAuthorName?: string
  postAuthorUsername?: string
  postAuthorIsCreator?: boolean
  commentSnippet?: string
  testimonialSnippet?: string
  // The fully hydrated post card for like/comment rows — the row renders the
  // whole post inline, not just the snippet.
  post?: PostCardData
  targetName?: string
  targetUsername?: string
  targetAvatarUrl?: string
  targetIsCreator?: boolean
  // Set on 'hangout_join' — the room the actor joined. target* fields carry
  // the member who invited them. Exactly one of
  // videokeRoomId/cardRoomId/nhieRoomId/spinRoomId is populated; hangoutKind
  // names the app for feed wording/links.
  videokeRoomId?: number
  videokeRoomName?: string
  cardRoomId?: number
  cardRoomName?: string
  nhieRoomId?: number
  nhieRoomName?: string
  spinRoomId?: number
  spinRoomName?: string
  hangoutJoinKind?: 'joined' | 'hosted'
  hangoutKind?: 'videoke' | 'cards' | 'nhie' | 'spin'
  // What tapping the row may do for this viewer: 'enter' lands inside the
  // room (member/invitee), 'knock' lands on the ask-to-join gate (mutual of
  // the host), 'none' routes to the actor's profile — the room stays private.
  hangoutAccess?: 'enter' | 'knock' | 'none'
}

export interface ThreadData {
  id: number
  subject: string
  snippet: string | null
  lastMessageAt: string | null
  createdAt: string
  unread: boolean
  sentByMe: boolean
  messageCount: number
  otherName: string
  otherUsername: string
  otherAvatarUrl?: string
  otherIsCreator?: boolean
  isGuest: boolean
  guestContact: string | null
}

export function toThreadData(thread: Thread, viewer: User): ThreadData | null {
  const participants = Array.isArray(thread.participants) ? thread.participants : []
  const other = participants.filter((p): p is User => isObj(p)).find((p) => p.id !== viewer.id)
  // Guest threads hold a single participant (the recipient) — the sender's
  // identity lives on guestName/guestContact instead.
  const guestName = typeof thread.guestName === 'string' ? thread.guestName.trim() : ''
  if (!other && !guestName) return null

  const unreadFor = Array.isArray(thread.unreadFor) ? thread.unreadFor : []

  return {
    id: thread.id,
    subject: thread.subject,
    snippet: thread.lastSnippet ?? null,
    lastMessageAt: thread.lastMessageAt ?? null,
    createdAt: thread.createdAt,
    unread: unreadFor.some((p) => relId(p) === viewer.id),
    sentByMe: relId(thread.lastSender) === viewer.id,
    messageCount: thread.messageCount ?? 0,
    otherName: other?.name ?? guestName,
    otherUsername: other?.username ?? '',
    otherAvatarUrl: other ? avatarUrl(other) : undefined,
    otherIsCreator: other ? isActiveSupporter(other) : undefined,
    isGuest: !other,
    guestContact: !other ? (thread.guestContact ?? null) : null,
  }
}

export interface DraftData {
  id: number
  to: string
  recipient: {
    id: number
    name: string
    username: string
    avatarUrl?: string
    isCreator?: boolean
  } | null
  subject: string
  body: string
  snippet: string | null
  updatedAt: string
}

export function toDraftData(draft: MailDraft): DraftData {
  const recipient = isObj(draft.recipient) ? (draft.recipient as User) : null
  const text = (draft.body ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return {
    id: draft.id,
    to: draft.to ?? '',
    recipient: recipient
      ? {
          id: recipient.id,
          name: recipient.name,
          username: recipient.username,
          avatarUrl: avatarUrl(recipient),
          isCreator: isActiveSupporter(recipient),
        }
      : null,
    subject: draft.subject ?? '',
    body: draft.body ?? '',
    snippet: text ? (text.length > 80 ? `${text.slice(0, 80)}…` : text) : null,
    updatedAt: draft.updatedAt,
  }
}

export interface MailAttachmentData {
  id: number
  url: string
  filename: string
  mimeType: string | null
  filesize: number | null
}

const toMailAttachmentData = (attachment: MailAttachment): MailAttachmentData | null => {
  // Deliberately NOT wrapped in toCdnUrl: this is an access-controlled app
  // route (/api/mail-attachments/file/...) that checks the viewer's session.
  // A CDN fetch would arrive without cookies, fail auth, and could cache it.
  const url = attachment.url
  if (!url) return null
  return {
    id: attachment.id,
    url,
    filename: attachment.filename ?? 'file',
    mimeType: attachment.mimeType ?? null,
    filesize: attachment.filesize ?? null,
  }
}

const mailAttachments = (message: Message): MailAttachmentData[] =>
  (Array.isArray(message.attachments) ? message.attachments : [])
    .filter((a): a is MailAttachment => isObj(a))
    .map(toMailAttachmentData)
    .filter((a): a is MailAttachmentData => a !== null)

export interface MailMessageData {
  id: number
  body: string
  createdAt: string
  isMine: boolean
  senderName: string
  senderUsername: string
  senderContact?: string | null
  senderAvatarUrl?: string
  attachments: MailAttachmentData[]
}

export function toMailMessageData(message: Message, viewer: User): MailMessageData | null {
  const attachments = mailAttachments(message)
  const sender = message.sender
  if (isObj(sender)) {
    return {
      id: message.id,
      body: message.body,
      createdAt: message.createdAt,
      isMine: (sender as User).id === viewer.id,
      senderName: (sender as User).name,
      senderUsername: (sender as User).username,
      senderAvatarUrl: avatarUrl(sender as User),
      attachments,
    }
  }

  // Guest senders carry a display name + contact instead of a user row.
  const guestName = typeof message.senderName === 'string' ? message.senderName.trim() : ''
  if (!guestName) return null

  return {
    id: message.id,
    body: message.body,
    createdAt: message.createdAt,
    isMine: false,
    senderName: guestName,
    senderUsername: '',
    senderContact: message.senderContact ?? null,
    attachments,
  }
}
