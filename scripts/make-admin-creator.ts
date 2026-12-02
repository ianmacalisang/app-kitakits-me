// One-off: permanently enable the Kitakits Creator program on an admin
// account — bypasses the Suki/Alamat eligibility check by granting a manual,
// non-expiring Alamat subscription alongside creator.enabled.
//   pnpm tsx scripts/make-admin-creator.ts [--username <handle>]
import 'dotenv/config'

import { getPayload } from 'payload'
import type { Where } from 'payload'

import configPromise from '../src/payload.config'

const NEVER = '9999-12-31T23:59:59.000Z'

const main = async () => {
  const payload = await getPayload({ config: configPromise })
  const flagIdx = process.argv.indexOf('--username')
  const arg =
    process.argv.find((a) => a.startsWith('--username='))?.split('=')[1] ??
    (flagIdx >= 0 ? process.argv[flagIdx + 1] : undefined)

  const where: Where = arg ? { username: { equals: arg } } : { role: { equals: 'admin' } }
  const found = await payload.find({
    collection: 'users',
    where,
    limit: 10,
    depth: 0,
    overrideAccess: true,
  })
  if (found.totalDocs === 0) {
    payload.logger.error(arg ? `No user @${arg}` : 'No admin users found')
    process.exit(1)
  }
  if (!arg && found.totalDocs > 1) {
    payload.logger.error(
      `${found.totalDocs} admins found — pass --username to pick one: ` +
        found.docs.map((u) => u.username).join(', '),
    )
    process.exit(1)
  }

  const user = found.docs[0]
  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      subscription: {
        ...user.subscription,
        tier: 'alamat',
        status: 'active',
        expiresAt: NEVER,
        source: 'manual',
      },
      creator: {
        ...user.creator,
        enabled: true,
        pricePoint: user.creator?.pricePoint ?? '49',
        enabledAt: user.creator?.enabledAt ?? new Date().toISOString(),
      },
    },
    overrideAccess: true,
  })

  // Award the 'creator' badge when seeded — unique index makes re-grants a no-op.
  const badge = await payload.find({
    collection: 'badges',
    where: { slug: { equals: 'creator' } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (badge.docs[0]) {
    await payload
      .create({
        collection: 'user-badges',
        data: { user: user.id, badge: badge.docs[0].id },
        overrideAccess: true,
      })
      .catch(() => null)
  }

  payload.logger.info(`@${user.username} is now a permanent Kitakits Creator (Alamat, never expires).`)
  process.exit(0)
}
main()
