import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

const nextConfig: NextConfig = {
  // Standalone output is only for the Docker image — the Dockerfile sets
  // BUILD_STANDALONE=1 and copies .next/standalone as the runtime. Vercel
  // does its own output tracing and breaks on standalone builds.
  ...(process.env.BUILD_STANDALONE === '1' ? { output: 'standalone' as const } : {}),
  experimental: {
    // Keep the router cache alive for dynamic pages so navigating back is
    // instant. 0 would disable it entirely. Payload warns about non-zero
    // values because the router cache is global and also applies to /admin
    // client-side navigations — accepted trade-off; Payload calls
    // router.refresh() after mutations which mitigates most staleness.
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
    serverActions: {
      bodySizeLimit: '45mb',
    },
    // Tree-shake barrel-file packages so the WebView parses less JS per
    // navigation — the heavy client deps all ship index re-exports.
    optimizePackageImports: [
      'livekit-client',
      '@tiptap/react',
      '@tiptap/starter-kit',
      'hls.js',
      'qr-scanner',
      'qrcode',
    ],
  },
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  // Cache policy for the WebView's HTTP cache and the Bunny edge (which
  // origin-pulls media + icons from here). The service worker owns page
  // caching; these headers cover everything it deliberately skips.
  async headers() {
    return [
      // The SW must revalidate every load — a cached stale worker wedges
      // the app's whole offline layer. offline.html/manifest likewise.
      ...['/sw.js', '/offline.html', '/manifest.webmanifest'].map((source) => ({
        source,
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      })),
      {
        // App icons change rarely and aren't content-hashed — a day of
        // freshness plus a week of stale-while-revalidate.
        source: '/icons/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        // Payload/UploadThing media filenames are unique per upload — safe
        // to treat as immutable. The SW skips /api paths, so this is what
        // lets the WebView HTTP cache and CDN edge hold media long-term.
        source: '/api/media/file/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ]
  },
  // Universal Links / App Links verification files for the native shell —
  // the handlers are env-gated (APPLE_TEAM_ID, ANDROID_CERT_SHA256) and 404
  // until those are set for the production deploy.
  async rewrites() {
    return [
      {
        source: '/.well-known/apple-app-site-association',
        destination: '/api/well-known/apple-app-site-association',
      },
      {
        source: '/.well-known/assetlinks.json',
        destination: '/api/well-known/assetlinks',
      },
    ]
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
