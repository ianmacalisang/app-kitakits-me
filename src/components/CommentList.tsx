import Link from 'next/link'
import { memo, useCallback, useEffect, useRef, useState, useTransition } from 'react'

import { deleteComment, getReplies, updateComment } from '@/actions/comments'
import { formatCount } from '@/lib/format'
import type { CommentData } from '@/lib/serialize'

import { Avatar } from './Avatar'
import { CreatorMark } from './CreatorMark'
import { EmptyState } from './EmptyState'
import { CommentIcon } from './icons'
import { RelativeTime } from './RelativeTime'
import { Spinner } from './Spinner'
import { TagText } from './TagText'

export function CommentList({
  comments,
  onChangedAction,
  canReply = false,
  expandTarget = null,
  onReplyAction,
  className = '',
}: {
  comments: CommentData[]
  onChangedAction: () => void
  canReply?: boolean
  // Bumped per reply submission so that comment's thread auto-expands — a
  // nonce, not just the id, so repeat replies to the same comment re-signal.
  expandTarget?: { id: number; nonce: number } | null
  onReplyAction?: (comment: CommentData) => void
  className?: string
}) {
  return (
    <ul className={`flex flex-col divide-y divide-black/5 ${className}`}>
      {comments.map((comment) => (
        <CommentItem
          key={comment.id}
          comment={comment}
          onChangedAction={onChangedAction}
          canReply={canReply}
          expandNonce={expandTarget?.id === comment.id ? expandTarget.nonce : undefined}
          onReplyAction={onReplyAction}
        />
      ))}
      {comments.length === 0 && (
        <li>
          <EmptyState
            plain
            compact
            icon={<CommentIcon />}
            title="No comments yet"
            message="Be the first to comment."
          />
        </li>
      )}
    </ul>
  )
}

const REPLY_PAGE_SIZE = 20

const CommentItem = memo(function CommentItem({
  comment,
  onChangedAction,
  canReply = false,
  isReply = false,
  expandNonce,
  onReplyAction,
}: {
  comment: CommentData
  onChangedAction: () => void
  canReply?: boolean
  isReply?: boolean
  expandNonce?: number
  onReplyAction?: (comment: CommentData) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(comment.content)
  const [pending, startTransition] = useTransition()
  const [expanded, setExpanded] = useState(false)
  const [replies, setReplies] = useState<CommentData[] | null>(null)
  const [repliesPage, setRepliesPage] = useState(1)
  const [repliesMore, setRepliesMore] = useState(false)
  const [repliesPending, startRepliesTransition] = useTransition()

  // Fetch reply pages 1..`pages` merged in order — used both for the
  // expander and to resync the thread after replies are added or deleted.
  const loadReplies = useCallback(
    async (pages: number) => {
      const results = await Promise.all(
        Array.from({ length: pages }, (_, i) => getReplies(comment.id, i + 1)),
      )
      const seen = new Set<number>()
      const merged: CommentData[] = []
      for (const result of results) {
        for (const item of result.items) {
          if (!seen.has(item.id)) {
            seen.add(item.id)
            merged.push(item)
          }
        }
      }
      setReplies(merged)
      setRepliesPage(pages)
      setRepliesMore(results[results.length - 1]?.hasMore ?? false)
    },
    [comment.id],
  )

  // The composer just posted a reply to this comment — auto-expand so it
  // shows up right away. The just-posted reply sorts last, so fetch enough
  // pages to reach the end of the thread.
  const prevExpandNonce = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (expandNonce === undefined || expandNonce === prevExpandNonce.current) return
    prevExpandNonce.current = expandNonce
    let cancelled = false
    const pages = Math.max(
      repliesPage,
      Math.ceil((comment.replyCount + 1) / REPLY_PAGE_SIZE),
    )
    void loadReplies(pages).then(() => {
      if (!cancelled) setExpanded(true)
    })
    return () => {
      cancelled = true
    }
  }, [expandNonce, comment.replyCount, repliesPage, loadReplies])

  const toggleReplies = () => {
    if (expanded) {
      setExpanded(false)
      return
    }
    setExpanded(true)
    if (replies === null && !repliesPending) {
      startRepliesTransition(async () => {
        await loadReplies(1)
      })
    }
  }

  const loadMoreReplies = () => {
    if (repliesPending) return
    startRepliesTransition(async () => {
      const next = repliesPage + 1
      const result = await getReplies(comment.id, next)
      setReplies((prev) => {
        const seen = new Set((prev ?? []).map((r) => r.id))
        return [...(prev ?? []), ...result.items.filter((r) => !seen.has(r.id))]
      })
      setRepliesPage(next)
      setRepliesMore(result.hasMore)
    })
  }

  const save = () => {
    startTransition(async () => {
      const result = await updateComment(comment.id, draft)
      if (!result.error) {
        setEditing(false)
        onChangedAction()
      }
    })
  }

  const remove = () => {
    startTransition(async () => {
      const result = await deleteComment(comment.id)
      if (!result.error) onChangedAction()
    })
  }

  // Edits/deletes inside the replies list resync both the thread and the
  // parent list (the reply count lives on the parent comment).
  const replyChanged = () => {
    startRepliesTransition(async () => {
      await loadReplies(Math.max(repliesPage, Math.ceil(comment.replyCount / REPLY_PAGE_SIZE)))
    })
    onChangedAction()
  }

  return (
    <li className="flex gap-3 py-3">
      <Link href={`/profile/${comment.authorUsername}`}>
        <Avatar
          src={comment.authorAvatarUrl}
          name={comment.authorName}
          size={isReply ? 'xs' : 'sm'}
        />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-neutral-500">
          <Link
            href={`/profile/${comment.authorUsername}`}
            className="font-semibold text-neutral-900 hover:underline"
          >
            {comment.authorName}
          </Link>{' '}
          {comment.authorIsCreator && <CreatorMark />} · <RelativeTime iso={comment.createdAt} />
        </p>
        {editing ? (
          <div className="mt-1 flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={1000}
              className="w-full rounded-xl border border-neutral-200/60 bg-white/60 px-3 py-1.5 text-sm outline-none focus:border-accent-400 focus:ring-4 focus:ring-accent-500/10"
            />
            <button
              onClick={save}
              disabled={pending || !draft.trim()}
              className="text-sm font-medium text-neutral-900 hover:underline disabled:opacity-50"
            >
              Save
            </button>
            <button
              onClick={() => {
                setEditing(false)
                setDraft(comment.content)
              }}
              className="text-sm text-neutral-500 hover:underline"
            >
              Cancel
            </button>
          </div>
        ) : (
          <p className="mt-0.5 whitespace-pre-wrap text-sm">
            {comment.replyToAuthorUsername && (
              <>
                <Link
                  href={`/profile/${comment.replyToAuthorUsername}`}
                  className="font-medium text-accent-600 hover:underline"
                >
                  @{comment.replyToAuthorUsername}
                </Link>{' '}
              </>
            )}
            <TagText content={comment.content} />
          </p>
        )}
        {(canReply || comment.canEdit) && !editing && (
          <div className="mt-1 flex gap-3 text-xs text-neutral-500">
            {canReply && (
              <button onClick={() => onReplyAction?.(comment)} className="hover:text-neutral-900">
                Reply
              </button>
            )}
            {comment.canEdit && (
              <>
                <button onClick={() => setEditing(true)} className="hover:text-neutral-900">
                  Edit
                </button>
                <button
                  onClick={remove}
                  disabled={pending}
                  className="hover:text-red-600 disabled:opacity-50"
                >
                  Delete
                </button>
              </>
            )}
          </div>
        )}
        {!isReply && comment.replyCount > 0 && (
          <div className="mt-1">
            <button
              onClick={toggleReplies}
              className="text-xs font-medium text-neutral-500 hover:text-neutral-900"
            >
              {expanded
                ? 'Hide replies'
                : `View ${formatCount(comment.replyCount)} ${comment.replyCount === 1 ? 'reply' : 'replies'}`}
            </button>
            {expanded && (
              <ul className="mt-1 flex flex-col divide-y divide-black/5">
                {replies === null ? (
                  <li className="flex justify-center py-3">
                    <Spinner />
                  </li>
                ) : (
                  replies.map((reply) => (
                    <CommentItem
                      key={reply.id}
                      comment={reply}
                      isReply
                      canReply={canReply}
                      onReplyAction={onReplyAction}
                      onChangedAction={replyChanged}
                    />
                  ))
                )}
                {repliesMore && (
                  <li className="py-1.5">
                    <button
                      onClick={loadMoreReplies}
                      disabled={repliesPending}
                      className="text-xs font-medium text-neutral-500 hover:text-neutral-900 disabled:opacity-50"
                    >
                      View more replies
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>
        )}
      </div>
    </li>
  )
})
