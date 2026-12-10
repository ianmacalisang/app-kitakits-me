'use server'

import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/lib/auth'
import { revalidateNavCounts } from '@/lib/nav-cache'
import { getPayloadClient } from '@/lib/payload'
import { type NotificationData, type Paged, toNotificationData } from '@/lib/serialize'

export async function getNotifications(page = 1): Promise<Paged<NotificationData>> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'notifications',
    where: { recipient: { equals: user.id } },
    sort: '-createdAt',
    page,
    limit: 20,
    // Depth 3 reaches post.sharedPost's image/video so shared-post rows can
    // resolve a thumbnail (post media itself sits at depth 2).
    depth: 3,
    user,
    overrideAccess: false,
  })

  return {
    items: result.docs
      .map((n) => toNotificationData(n))
      .filter((n): n is NotificationData => n !== null),
    hasMore: result.hasNextPage,
  }
}

export async function markNotificationsRead(notificationIds: number[]) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (notificationIds.length === 0) return

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'notifications',
    where: {
      and: [{ id: { in: notificationIds } }, { recipient: { equals: user.id } }],
    },
    data: { read: true },
    user,
    overrideAccess: false,
  })

  revalidateNavCounts(user.id)
}

export async function markAllNotificationsRead() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'notifications',
    where: {
      and: [{ recipient: { equals: user.id } }, { read: { equals: false } }],
    },
    data: { read: true },
    user,
    overrideAccess: false,
  })

  revalidateNavCounts(user.id)
}
