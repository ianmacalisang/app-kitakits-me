'use server'

import { sql } from 'drizzle-orm'
import { redirect } from 'next/navigation'
import type { Payload } from 'payload'

import { getCurrentUser } from '@/lib/auth'
import { drizzleOf } from '@/lib/db'
import { getTopBadgesForUsers } from '@/lib/gamification'
import { getPayloadClient } from '@/lib/payload'
import { relId, type CommentData, type Paged, toCommentData } from '@/lib/serialize'

import type { FormState } from './auth'

const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : 'Something went wrong.'

// One grouped count over the page's parent ids instead of a COUNT query per
// comment — replies aren't returned by the top-level listing.
const replyCountsFor = async (
  payload: Payload,
  commentIds: number[],
): Promise<Map<number, number>> => {
  const counts = new Map<number, number>()
  if (commentIds.length === 0) return counts
  const db = drizzleOf(payload)
  if (db) {
    type Row = { pid: number; cnt: number }
    const { rows } = (await db.execute(sql`
      SELECT parent_id AS pid, COUNT(*)::int AS cnt
      FROM comments
      WHERE parent_id IN (${sql.join(
        commentIds.map((id) => sql`${id}`),
        sql`, `,
      )})
      GROUP BY parent_id
    `)) as { rows: Row[] }
    for (const row of rows) counts.set(row.pid, row.cnt)
    return counts
  }
  const replies = await payload.find({
    collection: 'comments',
    where: { parent: { in: commentIds } },
    limit: 0,
    depth: 0,
    pagination: false,
    select: { parent: true },
  })
  for (const reply of replies.docs) {
    const pid = relId(reply.parent)
    if (pid) counts.set(pid, (counts.get(pid) ?? 0) + 1)
  }
  return counts
}

export async function getComments(
  postId: number,
  page = 1,
): Promise<Paged<CommentData> & { commentsDisabled: boolean }> {
  const user = await getCurrentUser()

  const payload = await getPayloadClient()
  const post = await payload.findByID({ collection: 'posts', id: postId, depth: 1 })
  const author = typeof post.author === 'object' && post.author !== null ? post.author : null
  const commentsDisabled = author?.commentPermission === 'off' && author.id !== user?.id

  const comments = await payload.find({
    collection: 'comments',
    // Signed-out readers get the anonymous canReadComments constraint inline —
    // default access so comment authors still populate for display. Replies
    // don't appear in the thread — they expand under their parent.
    where: user
      ? { and: [{ post: { equals: postId } }, { parent: { exists: false } }] }
      : {
          and: [
            { post: { equals: postId } },
            { parent: { exists: false } },
            { 'post.author.isPrivate': { not_equals: true } },
            { 'post.visibility': { not_in: ['followers', 'mutuals'] } },
          ],
        },
    sort: 'createdAt',
    page,
    limit: 30,
    depth: 2,
    ...(user ? { user, overrideAccess: false as const } : {}),
  })

  const [topBadges, replyCounts] = await Promise.all([
    getTopBadgesForUsers(
      payload,
      comments.docs.map((comment) =>
        typeof comment.author === 'object' && comment.author !== null
          ? comment.author.id
          : Number(comment.author),
      ),
    ),
    replyCountsFor(
      payload,
      comments.docs.map((comment) => comment.id),
    ),
  ])

  return {
    items: comments.docs.map((comment) =>
      toCommentData(
        comment,
        user,
        topBadges.get(
          typeof comment.author === 'object' && comment.author !== null
            ? comment.author.id
            : Number(comment.author),
        ),
        replyCounts.get(comment.id) ?? 0,
      ),
    ),
    hasMore: comments.hasNextPage,
    commentsDisabled,
  }
}

const REPLY_PAGE_SIZE = 20

export async function getReplies(parentId: number, page = 1): Promise<Paged<CommentData>> {
  const user = await getCurrentUser()

  const payload = await getPayloadClient()
  const replies = await payload.find({
    collection: 'comments',
    where: user
      ? { parent: { equals: parentId } }
      : {
          and: [
            { parent: { equals: parentId } },
            { 'post.author.isPrivate': { not_equals: true } },
            { 'post.visibility': { not_in: ['followers', 'mutuals'] } },
          ],
        },
    sort: 'createdAt',
    page,
    limit: REPLY_PAGE_SIZE,
    depth: 2,
    ...(user ? { user, overrideAccess: false as const } : {}),
  })

  const topBadges = await getTopBadgesForUsers(
    payload,
    replies.docs.map((reply) =>
      typeof reply.author === 'object' && reply.author !== null
        ? reply.author.id
        : Number(reply.author),
    ),
  )

  return {
    items: replies.docs.map((reply) =>
      toCommentData(
        reply,
        user,
        topBadges.get(
          typeof reply.author === 'object' && reply.author !== null
            ? reply.author.id
            : Number(reply.author),
        ),
      ),
    ),
    hasMore: replies.hasNextPage,
  }
}

export async function createComment(
  postId: number,
  content: string,
  parentId?: number,
): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const trimmed = content.trim()
  if (!trimmed) return { error: 'Comment cannot be empty.' }

  const payload = await getPayloadClient()

  try {
    await payload.create({
      collection: 'comments',
      data: {
        post: postId,
        author: user.id,
        content: trimmed,
        ...(parentId ? { parent: parentId } : {}),
      },
      user,
      overrideAccess: false,
    })
  } catch (err) {
    return { error: errorMessage(err) }
  }

  return { success: true }
}

export async function updateComment(commentId: number, content: string): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const trimmed = content.trim()
  if (!trimmed) return { error: 'Comment cannot be empty.' }

  const payload = await getPayloadClient()

  try {
    await payload.update({
      collection: 'comments',
      id: commentId,
      data: { content: trimmed },
      user,
      overrideAccess: false,
    })
  } catch (err) {
    return { error: errorMessage(err) }
  }

  return { success: true }
}

export async function deleteComment(commentId: number): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()

  try {
    await payload.delete({
      collection: 'comments',
      id: commentId,
      user,
      overrideAccess: false,
    })
  } catch (err) {
    return { error: errorMessage(err) }
  }

  return { success: true }
}
