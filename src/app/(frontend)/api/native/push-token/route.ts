import { type NextRequest, NextResponse } from 'next/server'

import { getCurrentUser } from '@/lib/auth'
import { getPayloadClient } from '@/lib/payload'

export const runtime = 'nodejs'

// Registers (upserts) the device's push token for the signed-in user, and
// deletes it on logout/uninstall. Called by NativeBridge inside the
// Capacitor shell — the session cookie rides along like any same-origin
// request.
const parseBody = async (req: NextRequest) => {
  try {
    const body = (await req.json()) as { token?: unknown; platform?: unknown }
    const token = typeof body.token === 'string' ? body.token.trim() : ''
    const platform: 'ios' | 'android' | null =
      body.platform === 'ios' || body.platform === 'android' ? body.platform : null
    return token && platform ? { token, platform } : null
  } catch {
    return null
  }
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })

  const parsed = await parseBody(req)
  if (!parsed) return NextResponse.json({ message: 'Invalid body' }, { status: 400 })

  const payload = await getPayloadClient()
  const existing = await payload.find({
    collection: 'device-tokens',
    where: { token: { equals: parsed.token } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })

  if (existing.docs.length > 0) {
    await payload.update({
      collection: 'device-tokens',
      id: existing.docs[0].id,
      data: { user: user.id, platform: parsed.platform },
      overrideAccess: true,
    })
  } else {
    await payload.create({
      collection: 'device-tokens',
      data: { user: user.id, token: parsed.token, platform: parsed.platform },
      overrideAccess: true,
    })
  }

  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })

  let token = ''
  try {
    const body = (await req.json()) as { token?: unknown }
    token = typeof body.token === 'string' ? body.token.trim() : ''
  } catch {
    /* fall through */
  }
  if (!token) return NextResponse.json({ message: 'Invalid body' }, { status: 400 })

  const payload = await getPayloadClient()
  await payload.delete({
    collection: 'device-tokens',
    where: { and: [{ token: { equals: token } }, { user: { equals: user.id } }] },
    overrideAccess: true,
  })

  return NextResponse.json({ ok: true })
}
