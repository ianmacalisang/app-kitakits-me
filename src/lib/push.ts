import http2 from 'node:http2'

import { SignJWT, importPKCS8 } from 'jose'
import type { Payload } from 'payload'

// Native push delivery for the Capacitor app shells. Both providers are
// env-gated and silently no-op until credentials exist:
//
//   Android → FCM HTTP v1
//     FCM_SERVICE_ACCOUNT_JSON  minified service-account JSON (client_email,
//                               private_key, project_id, token_uri)
//
//   iOS → APNs token auth (HTTP/2, no extra deps)
//     APNS_KEY_P8_BASE64        base64 of the .p8 key from Apple Developer
//     APNS_KEY_ID               10-char key id
//     APNS_TEAM_ID              Apple Developer team id
//     APNS_TOPIC                defaults to the app bundle id
//     APNS_PRODUCTION=1         use api.push.apple.com; unset → sandbox
//
// Tokens that come back as unregistered/invalid are deleted so dead installs
// don't accumulate.

export type PushPayload = { title: string; body: string; url?: string }

// Maps to the checkboxes on users.pushNotifications — 'other' covers any
// future notification type that doesn't get its own toggle (defaults on).
export type PushKind =
  | 'likes'
  | 'comments'
  | 'follows'
  | 'testimonials'
  | 'badges'
  | 'hangouts'
  | 'mail'
  | 'other'

type ServiceAccount = {
  client_email: string
  private_key: string
  project_id: string
  token_uri?: string
}

const fcmConfig = (() => {
  const raw = process.env.FCM_SERVICE_ACCOUNT_JSON
  if (!raw) return null
  try {
    const sa = JSON.parse(raw) as ServiceAccount
    return sa.client_email && sa.private_key && sa.project_id ? sa : null
  } catch {
    return null
  }
})()

const apnsConfig = (() => {
  const key = process.env.APNS_KEY_P8_BASE64
  const keyId = process.env.APNS_KEY_ID
  const teamId = process.env.APNS_TEAM_ID
  if (!key || !keyId || !teamId) return null
  return {
    key,
    keyId,
    teamId,
    topic: process.env.APNS_TOPIC || 'me.kitakits.app',
    host:
      process.env.APNS_PRODUCTION === '1'
        ? 'https://api.push.apple.com'
        : 'https://api.sandbox.push.apple.com',
  }
})()

export const pushConfigured = Boolean(fcmConfig || apnsConfig)

// ── FCM ──────────────────────────────────────────────────────────────────

let fcmAccessToken: { token: string; expiresAt: number } | null = null

const getFcmAccessToken = async (sa: ServiceAccount): Promise<string> => {
  if (fcmAccessToken && fcmAccessToken.expiresAt > Date.now() + 60_000) {
    return fcmAccessToken.token
  }
  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token'
  const now = Math.floor(Date.now() / 1000)
  const assertion = await new SignJWT({
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
  })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(sa.client_email)
    .setAudience(tokenUri)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(await importPKCS8(sa.private_key, 'RS256'))

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  })
  if (!res.ok) throw new Error(`FCM token exchange failed: ${res.status}`)
  const data = (await res.json()) as { access_token: string; expires_in: number }
  fcmAccessToken = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 }
  return data.access_token
}

const sendFcm = async (
  sa: ServiceAccount,
  deviceToken: string,
  { title, body, url }: PushPayload,
): Promise<'ok' | 'invalid-token' | 'error'> => {
  try {
    const accessToken = await getFcmAccessToken(sa)
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token: deviceToken,
            notification: { title, body },
            data: url ? { url } : {},
            android: { priority: 'HIGH' },
          },
        }),
      },
    )
    if (res.ok) return 'ok'
    const detail = (await res.json().catch(() => ({}))) as {
      error?: { details?: { errorCode?: string }[] }
    }
    const code = detail.error?.details?.[0]?.errorCode
    if (code === 'UNREGISTERED' || res.status === 404) return 'invalid-token'
    return 'error'
  } catch {
    return 'error'
  }
}

// ── APNs ─────────────────────────────────────────────────────────────────

let apnsJwt: { token: string; issuedAt: number } | null = null

const getApnsJwt = async (cfg: NonNullable<typeof apnsConfig>): Promise<string> => {
  // APNs provider tokens are valid 60 min; refresh at 50.
  if (apnsJwt && Date.now() - apnsJwt.issuedAt < 50 * 60_000) return apnsJwt.token
  const p8 = Buffer.from(cfg.key, 'base64').toString('utf8')
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: cfg.keyId })
    .setIssuer(cfg.teamId)
    .setIssuedAt()
    .sign(await importPKCS8(p8, 'ES256'))
  apnsJwt = { token, issuedAt: Date.now() }
  return token
}

type ApnsResult = 'ok' | { status: number; reason: string }

const sendApns = (
  cfg: NonNullable<typeof apnsConfig>,
  deviceToken: string,
  { title, body, url }: PushPayload,
): Promise<ApnsResult> =>
  (async () => {
    const jwt = await getApnsJwt(cfg)
    const session = http2.connect(cfg.host)
    try {
      const { status, reason } = await new Promise<{
        status: number
        reason: string
      }>((resolve, reject) => {
        let status = 0
        let reason = ''
        const req = session.request({
          ':method': 'POST',
          ':path': `/3/device/${deviceToken}`,
          authorization: `bearer ${jwt}`,
          'apns-topic': cfg.topic,
          'apns-push-type': 'alert',
          'apns-priority': '10',
        })
        req.on('response', (headers) => (status = Number(headers[':status'])))
        req.on('data', (chunk) => (reason += chunk))
        req.on('end', () => resolve({ status, reason }))
        req.on('error', reject)
        req.end(
          JSON.stringify({
            aps: { alert: { title, body }, sound: 'default' },
            ...(url ? { url } : {}),
          }),
        )
      })
      if (status === 200) return 'ok'
      return { status, reason }
    } finally {
      session.close()
    }
  })().catch((err) => ({ status: 0, reason: String(err) }) as ApnsResult)

// ── Public API ────────────────────────────────────────────────────────────

// Sends a push to every registered device of the user and prunes tokens the
// providers report as dead. No-ops until FCM/APNS env creds are configured.
// `kind` gates on the user's pushNotifications toggles — unset prefs are on.
export const sendPushToUser = async (
  payload: Payload,
  userId: number,
  kind: PushKind,
  message: PushPayload,
): Promise<void> => {
  if (!pushConfigured) return

  const recipient = await payload
    .findByID({ collection: 'users', id: userId, depth: 0, overrideAccess: true })
    .catch(() => null)
  if (kind !== 'other' && recipient?.pushNotifications?.[kind] === false) return

  const { docs: devices } = await payload.find({
    collection: 'device-tokens',
    where: { user: { equals: userId } },
    limit: 100,
    depth: 0,
    overrideAccess: true,
  })

  await Promise.all(
    devices.map(async (device) => {
      const result =
        device.platform === 'android' && fcmConfig
          ? await sendFcm(fcmConfig, device.token, message)
          : device.platform === 'ios' && apnsConfig
            ? await sendApns(apnsConfig, device.token, message)
            : 'ok'

      if (result === 'ok') return

      // APNs 400/410 and FCM UNREGISTERED mean the token is dead — prune it.
      // Other statuses are transient/provider-side and worth keeping.
      const dead =
        result === 'invalid-token' ||
        (typeof result === 'object' && (result.status === 400 || result.status === 410))
      const detail = typeof result === 'object' ? result : {}

      if (dead) {
        payload.logger.warn({
          msg: 'Push token rejected, deleting',
          platform: device.platform,
          deviceTokenId: device.id,
          ...detail,
        })
        await payload.delete({
          collection: 'device-tokens',
          id: device.id,
          overrideAccess: true,
        })
      } else {
        payload.logger.error({
          msg: 'Push delivery failed',
          platform: device.platform,
          deviceTokenId: device.id,
          ...detail,
        })
      }
    }),
  )
}
