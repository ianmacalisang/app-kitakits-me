'use server'

import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/lib/auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRate } from '@/lib/rate-limit'
import { isReportReason } from '@/lib/reports'

import type { FormState } from './auth'

const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : 'Something went wrong.'

export async function reportPost(
  postId: number,
  reason: string,
  details?: string,
): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  if (!isReportReason(reason)) return { error: 'Pick a reason for the report.' }
  if (!checkRate(`report:${user.id}`, 10, 60_000)) {
    return { error: "You're reporting too fast — try again in a minute." }
  }

  const payload = await getPayloadClient()

  try {
    await payload.create({
      collection: 'reports',
      data: {
        reporter: user.id,
        post: postId,
        reason,
        details: details?.trim().slice(0, 500) || undefined,
      },
      user,
      overrideAccess: false,
    })
  } catch (err) {
    return { error: errorMessage(err) }
  }

  return { success: true }
}
