import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

// Android App Links verification — lets the Play build open kitakits.me URLs
// directly instead of showing the browser disambiguation. Set
// ANDROID_CERT_SHA256 in prod to the SHA-256 fingerprint of the upload
// signing cert (Play Console → App signing, or your local keystore).
// Multiple fingerprints (e.g. Play signing + debug) can be comma-separated.
export async function GET() {
  const fingerprints = (process.env.ANDROID_CERT_SHA256 ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
  if (fingerprints.length === 0) return new NextResponse('Not found', { status: 404 })

  return NextResponse.json(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'me.kitakits.app',
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ],
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  )
}
