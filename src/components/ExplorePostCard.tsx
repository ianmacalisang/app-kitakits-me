'use client'

import Link from 'next/link'
import { memo, useCallback, useState } from 'react'

import { CATEGORY_TINTS, postCategory } from '@/lib/categories'
import { toCdnUrl } from '@/lib/cdn'
import { getEmbed } from '@/lib/embed'
import { formatCount } from '@/lib/format'
import type { PostCardData, PostVideoData } from '@/lib/serialize'

import { Avatar } from './Avatar'
import { CreatorMark } from './CreatorMark'
import { BlurImage } from './BlurImage'
import { CategoryChip, RepostBadge } from './CategoryChip'
import {
  CommentIcon,
  LockIcon,
  PlayIcon,
  ShareIcon,
  StarIcon,
  UsersIcon,
  VideoIcon,
} from './icons'
import { LikeButton } from './LikeButton'
import { NsfwGate } from './NsfwGate'
import { SpecialtyEmbeds } from './PostEmbeds'
import { PostSheet } from './PostSheet'
import { RelativeTime } from './RelativeTime'
import { TagText } from './TagText'

const fmtDuration = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return '0:00'
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${String(sec).padStart(2, '0')}`
}

// Compact card for the Explore grid that mirrors PostCard's structure —
// author header, content snippet, then media — with the media area laid out
// by post type: videos get a thumbnail + play affordance, images get the
// count-aware grid from PostImages, text posts stand on the snippet alone.
// Tapping the card opens the full post in a PostSheet.
export const ExplorePostCard = memo(function ExplorePostCard({ post }: { post: PostCardData }) {
  const [postOpen, setPostOpen] = useState(false)
  const closePost = useCallback(() => setPostOpen(false), [])
  const openPost = useCallback(() => setPostOpen(true), [])

  // Shares display the embedded original, matching PostCard.
  const imageUrls = post.sharedPost ? post.sharedPost.imageUrls : post.images.map((i) => i.url)
  const video = post.sharedPost ? post.sharedPost.video : post.video
  const linkPreview = post.sharedPost ? post.sharedPost.linkPreview : post.linkPreview
  const snippet = post.sharedPost ? post.sharedPost.content : post.content
  // Embeds carry their own content (mood card, rant card), so the plain
  // snippet is skipped for them — the same check PostCard does inline.
  const embedPost = post.sharedPost ?? post
  // Share cards stay untinted — the embedded original carries the category.
  const categoryEntry = post.sharedPost ? undefined : postCategory(post.category)
  const sharedEntry = postCategory(post.sharedPost?.category)

  return (
    <article
      className={`glass bleed-x group relative flex flex-col overflow-hidden rounded-xl p-3.5 transition-transform duration-300 hover:-translate-y-0.5 ${
        categoryEntry ? CATEGORY_TINTS[categoryEntry.tint].card : ''
      }`}
    >
      {/* Author header — same shape as PostCard, plus the category badge */}
      <div className="flex items-center gap-2.5">
        <Link
          href={`/profile/${post.authorUsername}`}
          className="flex min-w-0 flex-1 items-center gap-2.5"
        >
          <Avatar src={post.authorAvatarUrl} name={post.authorName} size="xs" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold leading-tight">
              {post.authorName} {post.authorIsCreator && <CreatorMark />}
            </p>
            <p className="truncate text-[11px] leading-tight text-neutral-500">
              @{post.authorUsername} · <RelativeTime iso={post.createdAt} />
              {post.visibility === 'followers' && (
                <LockIcon className="ml-1 inline h-3 w-3 align-[-0.125em]" />
              )}
              {post.visibility === 'mutuals' && (
                <UsersIcon className="ml-1 inline h-3 w-3 align-[-0.125em]" />
              )}
              {post.visibility === 'subscribers' && (
                <StarIcon className="ml-1 inline h-3 w-3 align-[-0.125em] text-accent-500" />
              )}
            </p>
          </div>
        </Link>
        {post.sharedPost ? (
          <RepostBadge className="shrink-0" />
        ) : (
          post.category && <CategoryChip category={post.category} className="shrink-0" />
        )}
      </div>

      {snippet && !embedPost.mood && !embedPost.heat && (
        // A role=button div rather than <button> so the hashtag links inside
        // stay valid HTML — tag clicks stop propagation and navigate to
        // Explore instead of opening the sheet.
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('a')) return
            openPost()
          }}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              openPost()
            }
          }}
          className="mt-2 block w-full cursor-pointer text-left"
        >
          <p className="line-clamp-3 wrap-break-word whitespace-pre-wrap text-[13px] leading-snug text-neutral-600">
            <TagText content={snippet} />
          </p>
        </div>
      )}

      {/* Link tile — fills the media slot when the post has no photo/video.
          Tap opens the PostSheet, which renders the full embed/OG card. */}
      {linkPreview && !video && imageUrls.length === 0 && (
        <button
          type="button"
          onClick={openPost}
          aria-label={`View post by ${post.authorName}`}
          className={`relative mt-2.5 block w-full overflow-hidden rounded-2xl border bg-white/60 text-left ${
            sharedEntry ? CATEGORY_TINTS[sharedEntry.tint].card : 'border-black/5'
          }`}
        >
          {linkPreview.image && (
            <BlurImage
              src={linkPreview.image}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="aspect-[4/3] w-full bg-neutral-200/70 object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          )}
          <LinkTileBody link={linkPreview} />
          {post.sharedPost && (
            <CategoryChip
              category={post.sharedPost.category}
              solid
              className="absolute right-2 top-2"
            />
          )}
        </button>
      )}

      {/* Shares of text-only posts get the original's chip under the
          snippet — there's no media tile to carry it. */}
      {post.sharedPost && !video && imageUrls.length === 0 && !linkPreview && (
        <div className="mt-2">
          <CategoryChip category={post.sharedPost.category} />
        </div>
      )}

      {/* Media — layout depends on post type, like PostCard's media block */}
      {(video || imageUrls.length > 0) && (
        <button
          type="button"
          onClick={openPost}
          aria-label={`View post by ${post.authorName}`}
          className="relative -mx-3.5 mt-2.5 block w-[calc(100%+1.75rem)] overflow-hidden text-left"
        >
          {video && imageUrls.length === 0 ? (
            <VideoTile video={video} />
          ) : (
            <ImageGrid urls={imageUrls} />
          )}

          {post.sharedPost && (
            <span
              className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm"
              title="Shared post"
            >
              <ShareIcon className="h-3.5 w-3.5" />
            </span>
          )}
          {post.sharedPost && (
            <CategoryChip
              category={post.sharedPost.category}
              solid
              className="absolute right-2 top-2"
            />
          )}
        </button>
      )}

      {/* Category specialties — reposts show the original's embeds, matching
          how the tile already flattens the share's content and media. */}
      <SpecialtyEmbeds
        post={embedPost}
        compact
        authenticated={post.viewerAuthenticated}
      />

      <div className="flex-1" />

      <div className="mt-3 flex items-center gap-4 border-t border-black/5 pt-2.5">
        <LikeButton
          postId={post.id}
          initialLiked={post.likedByMe}
          initialCount={post.likeCount}
          authenticated={post.viewerAuthenticated}
        />
        <button
          type="button"
          onClick={openPost}
          aria-label="View comments"
          className="flex items-center gap-1.5 text-sm text-neutral-500 transition-colors hover:text-neutral-900"
        >
          <CommentIcon className="h-5 w-5" />
          <span>{formatCount(post.commentCount)}</span>
        </button>

        {post.likers.length > 0 && (
          <span
            className="ml-auto flex items-center -space-x-2"
            title={`Liked by ${post.likers.map((liker) => liker.name).join(', ')}`}
          >
            {post.likers.map((liker) => (
              <Link
                key={liker.username}
                href={`/profile/${liker.username}`}
                aria-label={liker.name}
                className="rounded-full ring-2 ring-white transition-transform hover:z-10 hover:scale-110"
              >
                <Avatar src={liker.avatarUrl} name={liker.name} size="xs" />
              </Link>
            ))}
          </span>
        )}
      </div>

      <PostSheet postId={post.id} open={postOpen} onCloseAction={closePost} />

      <NsfwGate post={post} />
    </article>
  )
})

// Compact link card body — site name over a clamped title. Embed providers
// (YouTube, TikTok, …) show the provider name when no OG title was stored.
function LinkTileBody({ link }: { link: NonNullable<PostCardData['linkPreview']> }) {
  let host = link.url
  try {
    host = new URL(link.url).hostname.replace(/^www\./, '')
  } catch {
    // keep the raw url as the label
  }
  const provider = getEmbed(link.url)?.provider
  return (
    <div className="p-2.5">
      <p className="wrap-break-word text-[10px] font-medium uppercase tracking-wide text-neutral-500">
        {link.siteName || provider || host}
      </p>
      <p className="mt-0.5 line-clamp-2 wrap-break-word text-[13px] font-semibold leading-snug">
        {link.title || provider || host}
      </p>
      {link.description && (
        <p className="mt-0.5 line-clamp-2 wrap-break-word text-[11px] leading-snug text-neutral-500">
          {link.description}
        </p>
      )}
    </div>
  )
}

// Video post — thumbnail with a centered play affordance, duration and play
// count badges. Still a preview: playback happens inside the PostSheet.
function VideoTile({ video }: { video: PostVideoData }) {
  const ready = video.status === 'ready'

  return (
    <div className="relative aspect-[4/3] w-full bg-neutral-900">
      {ready && video.thumbnailUrl ? (
        <BlurImage
          src={video.thumbnailUrl}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-accent-100/70">
          <VideoIcon className="h-8 w-8 text-accent-400" />
        </div>
      )}

      {ready && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/45 text-white shadow-lg backdrop-blur-md transition-transform duration-300 group-hover:scale-110">
            <PlayIcon className="ml-0.5 h-6 w-6" fill="currentColor" stroke="none" />
          </span>
        </span>
      )}

      {ready && video.playCount > 0 && (
        <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
          {formatCount(video.playCount)} {video.playCount === 1 ? 'play' : 'plays'}
        </span>
      )}
      <span className="absolute bottom-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
        {ready && video.duration != null ? fmtDuration(video.duration) : 'Processing…'}
      </span>
    </div>
  )
}

// Image post — count-aware grid matching PostImages:
//   1 → single cover · 2 → side-by-side · 3 → large left + two stacked ·
//   4+ → 2×2 with a "+N" overlay on the last tile
function ImageGrid({ urls }: { urls: string[] }) {
  const shown = urls.slice(0, 4)
  const extra = urls.length - shown.length
  const aspect = 'aspect-[4/3]'

  if (shown.length === 1) {
    return (
      <BlurImage
        src={toCdnUrl(urls[0])}
        alt=""
        loading="lazy"
        className={`${aspect} w-full bg-neutral-200/70 object-cover transition-transform duration-300 group-hover:scale-[1.03]`}
      />
    )
  }

  return (
    <div className={`grid ${aspect} w-full grid-cols-2 grid-rows-2 gap-0.5`}>
      {shown.map((url, i) => (
        <div
          key={url + i}
          className={`relative overflow-hidden ${
            shown.length === 2 ? 'row-span-2' : shown.length === 3 && i === 0 ? 'row-span-2' : ''
          }`}
        >
          <BlurImage
            src={toCdnUrl(url)}
            alt=""
            loading="lazy"
            className="h-full w-full bg-neutral-200/70 object-cover transition-transform duration-300 group-hover:scale-105"
          />
          {extra > 0 && i === shown.length - 1 && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-lg font-semibold text-white">
              +{extra}
            </span>
          )}
        </div>
      ))}
    </div>
  )
}
