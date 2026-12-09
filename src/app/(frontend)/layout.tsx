import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import React from 'react'

import { BrandingProvider, BrandMark } from '@/components/Branding'
import { NativeBridge } from '@/components/NativeBridge'
import { StaleBuildGuard } from '@/components/StaleBuildGuard'
import { getCurrentUser } from '@/lib/auth'
import { getSiteSettings } from '@/lib/settings'

import './globals.css'

// Self-hosted under src/lib/fonts — no Google Fonts fetch at build time.
const poppins = localFont({
  src: [
    { path: '../../lib/fonts/poppins-400.woff2', weight: '400' },
    { path: '../../lib/fonts/poppins-500.woff2', weight: '500' },
    { path: '../../lib/fonts/poppins-600.woff2', weight: '600' },
    { path: '../../lib/fonts/poppins-700.woff2', weight: '700' },
  ],
  variable: '--font-poppins',
  display: 'swap',
})

// Warm the connection to media/streaming origins before the first <img> or
// video requests them — in the WebView shell this saves a full DNS+TLS
// round-trip on cold start. https origins get preconnect; everything else
// (the wss chat endpoint) gets a cheap dns-prefetch.
const originOf = (value?: string): string | undefined => {
  try {
    const url = value && new URL(value)
    return url && url.protocol === 'https:' ? url.origin : undefined
  } catch {
    return undefined
  }
}

const PRECONNECT_ORIGINS = Array.from(
  new Set(
    [
      originOf(process.env.NEXT_PUBLIC_CDN_URL),
      originOf(process.env.BUNNY_STREAM_HOSTNAME),
      'https://utfs.io',
    ].filter((o): o is string => Boolean(o)),
  ),
)

const DNS_PREFETCH_HOSTS = Array.from(
  new Set(
    [
      (() => {
        try {
          return new URL(process.env.NEXT_PUBLIC_CHAT_WS_URL ?? '').hostname || undefined
        } catch {
          return undefined
        }
      })(),
    ]
      .concat(PRECONNECT_ORIGINS.map((o) => new URL(o).hostname))
      .filter((h): h is string => Boolean(h)),
  ),
)

// Lock the viewport scale — app-like fixed layout, no pinch/double-tap zoom.
// viewportFit cover lets env(safe-area-inset-*) resolve on notched iPhones so
// the floating nav can clear the status bar / home indicator; resizes-content
// shrinks the layout viewport with the software keyboard on Android.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings()
  return {
    // Absolute base for canonical + OG URLs — matches payload.config.serverURL.
    metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
    title: {
      default: settings.metaTitle,
      template: `%s — ${settings.appName}`,
    },
    description: settings.metaDescription,
    openGraph: settings.ogImageUrl ? { images: [{ url: settings.ogImageUrl }] } : undefined,
    appleWebApp: {
      capable: true,
      statusBarStyle: 'default',
      title: settings.appName,
    },
  }
}

export default async function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props
  const [settings, user] = await Promise.all([getSiteSettings(), getCurrentUser()])
  const theme = user?.theme ?? 'light'

  return (
    <html
      lang="en"
      className={`${poppins.variable}${theme === 'dark' ? ' dark' : ''}`}
      data-theme={theme}
      suppressHydrationWarning
    >
      <head>
        {PRECONNECT_ORIGINS.map((origin) => (
          <link key={origin} rel="preconnect" href={origin} />
        ))}
        {DNS_PREFETCH_HOSTS.map((host) => (
          <link key={host} rel="dns-prefetch" href={`//${host}`} />
        ))}
        {/* Flags installed-PWA launches before paint so the launch screen
            (hidden by default) can show. matchMedia covers Android/desktop;
            navigator.standalone covers iOS home-screen apps. The Capacitor
            shell gets its own flag so web-only chrome (e.g. the auth
            screens' "back to home" link) can hide inside the native app. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(window.matchMedia('(display-mode: standalone)').matches||window.matchMedia('(display-mode: fullscreen)').matches||window.navigator.standalone===true)document.documentElement.classList.add('is-pwa');if(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())document.documentElement.classList.add('is-native')}catch(e){}",
          }}
        />
        {theme === 'system' && (
          <script
            dangerouslySetInnerHTML={{
              __html:
                "try{if(window.matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.classList.add('dark')}catch(e){}",
            }}
          />
        )}
        {/* Suppress the browser's long-press context menu on touch devices
            (Android link preview menu, generic WebView menu) — the app owns
            long-press (PostCard action sheets). Editable targets keep their
            menu so paste/select-all still works; PostCard's React
            onContextMenu still fires because preventDefault doesn't stop
            propagation. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "document.addEventListener('contextmenu',function(e){if(!window.matchMedia('(hover: none)').matches)return;var t=e.target;if(t&&t.closest&&t.closest('input,textarea,[contenteditable=\"true\"],[contenteditable=\"\"]'))return;e.preventDefault()})",
          }}
        />
        {/* PWA service worker — enables offline.html + browser install. The
            custom install prompt was removed; users install via the browser's
            own UI (or the native app shell). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})",
          }}
        />
      </head>
      <body>
        <StaleBuildGuard />
        <NativeBridge theme={theme} isAuthenticated={!!user} />
        <BrandingProvider branding={settings}>
          {children}
          {/* Installed-PWA launch screen — shown only under `html.is-pwa`
              (set by the head script above); CSS fades and hides it. */}
          <div id="launch-screen" aria-hidden>
            <div className="flex flex-col items-center gap-4">
              <BrandMark size="xl" />
              <span className="text-lg font-semibold tracking-tight">{settings.appName}</span>
            </div>
          </div>
        </BrandingProvider>
      </body>
    </html>
  )
}
