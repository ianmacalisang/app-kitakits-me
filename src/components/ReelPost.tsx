'use client'

import Link from 'next/link'
import { useCallback, useRef, useState } from 'react'

import { formatCount } from '@/lib/format'
import type { PostCardData } from '@/lib/serialize'

import { Avatar } from './Avatar'
import { CreatorMark } from './CreatorMark'
import { CategoryChip } from './CategoryChip'
import { CommentsSheet } from './CommentsSheet'
import { CommentIcon, LockIcon, TagIcon, UsersIcon } from './icons'
import { LikeButton } from './LikeButton'
import { NsfwGate } from './NsfwGate'
import { PostVideo } from './PostVideo'
import { RelativeTime } from './RelativeTime'
import { ReportPostButton } from './ReportPostButton'
import { SaveButton } from './SaveButton'
import { ShareButton } from './ShareButton'
import { TagText } from './TagText'

// Reels-style card for the Videos feed filter — the video fills a tall
// snap-friendly frame while author, caption, and the action rail float on
// top, like the reels section on Facebook.
export function ReelPost({ post }: { post: PostCardData }) {
  const [commentsOpen, setCommentsOpen] = useState(false)
  const closeComments = useCallback(() => setCommentsOpen(false), [])
  // The player's viewport observers watch this card — post-card-cv's
  // content-visibility skips the subtree while off-screen, which makes
  // inner elements "never intersecting" to IntersectionObserver.
  const cardRef = useRef<HTMLElement | null>(null)
  // Stale router-cache payloads can predate the field — default to untagged.
  const tagged = post.taggedUsers ?? []

  return (
    <article
      ref={cardRef}
      className="post-card-cv bleed-x relative h-[75dvh] w-full overflow-hidden rounded-xl bg-neutral-950 max-sm:h-dvh"
    >
      {post.video && (
        <PostVideo video={post.video} variant="reel" appChrome observeTarget={cardRef} />
      )}

      {/* Legibility scrim behind the caption + rail */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />

      {/* Category badge — beside the volume button on the top chrome row;
          solid so it stays readable over the video. Desktop-only spot —
          on mobile it lives above the author row instead. */}
      {post.category && (
        <CategoryChip
          category={post.category}
          solid
          className="absolute left-[52px] top-[19px] max-sm:hidden"
        />
      )}

      {/* Right-side action rail — like / comment / share / save. Cleared
          above the seek bar's container (~2.9rem tall) on mobile. */}
      <div className="absolute bottom-16 right-2.5 flex flex-col items-center gap-4 text-sm drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)] max-sm:bottom-[calc(var(--dock-clearance)+3.25rem)] max-sm:right-[calc(0.625rem+env(safe-area-inset-right))] max-sm:gap-5">
        <LikeButton
          postId={post.id}
          initialLiked={post.likedByMe}
          initialCount={post.likeCount}
          authenticated={post.viewerAuthenticated}
          onDark
        />
        <button
          type="button"
          onClick={() => setCommentsOpen(true)}
          aria-label="View comments"
          className="flex flex-col items-center gap-0.5 text-sm text-white/85 transition-colors hover:text-white"
        >
          <CommentIcon className="h-5 w-5" />
          <span>{formatCount(post.commentCount)}</span>
        </button>
        {(post.canShare || post.canEdit || !post.viewerAuthenticated) && (
          <ShareButton
            postId={post.sharedPost?.id ?? post.id}
            initialShared={post.sharedByMe}
            initialCount={post.shareCount}
            authenticated={post.viewerAuthenticated}
            canRepost={post.canShare}
            onDark
          />
        )}
        {!post.canEdit && (
          <>
            <SaveButton
              postId={post.id}
              initialSaved={post.savedByMe}
              initialCount={post.saveCount}
              authenticated={post.viewerAuthenticated}
              onDark
            />
            <ReportPostButton postId={post.id} authenticated={post.viewerAuthenticated} onDark />
          </>
        )}
      </div>

      {/* Bottom-left author + caption overlay — cleared above the seek
          bar's container (~2.9rem) so they don't overlap. */}
      <div className="absolute inset-x-3 bottom-14 right-16 flex flex-col gap-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] max-sm:bottom-[calc(var(--dock-clearance)+3.25rem)] max-sm:left-[calc(0.75rem+env(safe-area-inset-left))] max-sm:right-[calc(4rem+env(safe-area-inset-right))]">
        {post.category && (
          <CategoryChip category={post.category} solid className="w-fit sm:hidden" />
        )}
        <Link
          href={`/profile/${post.authorUsername}`}
          className="flex min-w-0 items-center gap-2.5"
        >
          <Avatar src={post.authorAvatarUrl} name={post.authorName} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {post.authorName} {post.authorIsCreator && <CreatorMark light />}
            </p>
            <p className="truncate text-xs text-white/60">
              @{post.authorUsername} · <RelativeTime iso={post.createdAt} />
              {post.visibility === 'followers' && (
                <LockIcon className="ml-1 inline h-3 w-3 align-[-0.125em]" />
              )}
              {post.visibility === 'mutuals' && (
                <UsersIcon className="ml-1 inline h-3 w-3 align-[-0.125em]" />
              )}
            </p>
          </div>
        </Link>
        {tagged.length > 0 && (
          <p className="flex items-center gap-1.5 text-xs text-white/60">
            <TagIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 truncate">
              with{' '}
              {tagged.map((user, i) => (
                <span key={user.id}>
                  {i > 0 && (i === tagged.length - 1 ? ' and ' : ', ')}
                  <Link
                    href={`/profile/${user.username}`}
                    className="font-medium text-white/85 hover:underline"
                  >
                    {user.name}
                  </Link>
                </span>
              ))}
            </span>
          </p>
        )}
        {post.content && (
          <p className="line-clamp-2 whitespace-pre-wrap text-sm leading-snug text-white/90">
            <TagText
              content={post.content}
              tagClassName="font-medium text-accent-300 transition-colors hover:text-white hover:underline"
            />
          </p>
        )}
      </div>

      <CommentsSheet
        postId={post.id}
        open={commentsOpen}
        onCloseAction={closeComments}
        authenticated={post.viewerAuthenticated}
        commentsDisabled={post.commentsDisabled}
      />

      <NsfwGate post={post} />
    </article>
  )
}
