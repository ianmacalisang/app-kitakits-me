import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

// Apple App Site Association — enables Universal Links so kitakits.me URLs
// (email verify, password reset, shared posts) open in the iOS shell.
// APPLE_TEAM_ID must be set in prod (find it in the Apple Developer portal
// membership page); without it we 404 rather than serve a broken file.
export async function GET() {
  const teamId = process.env.APPLE_TEAM_ID
  if (!teamId) return new NextResponse('Not found', { status: 404 })

  return NextResponse.json(
    {
      applinks: {
        details: [
          {
            appIDs: [`${teamId}.me.kitakits.app`],
            components: [{ '/': '*' }],
          },
        ],
      },
    },
    {
      headers: {
        // Apple fetches this unauthenticated from its CDN — cacheable.
        'Cache-Control': 'public, max-age=3600',
      },
    },
  )
}
