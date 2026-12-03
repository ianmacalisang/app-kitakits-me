'use client'

import { Capacitor } from '@capacitor/core'

// Open a URL outside the app. On the web it's a plain new tab; inside the
// Capacitor shell a raw target=_blank makes the WebView spawn an external
// browser over a window that comes back black — so we route through the
// Browser plugin (SFSafariViewController / Chrome Custom Tab) instead, which
// dismisses cleanly back into the app.
export async function openExternal(url: string) {
  if (!Capacitor.isNativePlatform()) {
    window.open(url, '_blank', 'noopener')
    return
  }
  try {
    const { Browser } = await import('@capacitor/browser')
    await Browser.open({ url })
  } catch {
    // Browser plugin unavailable or user dismissed — nothing to recover.
  }
}
