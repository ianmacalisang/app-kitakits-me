'use client'

import { Capacitor } from '@capacitor/core'
import type { ReactNode } from 'react'

import { openExternal } from '@/lib/external'

// Legal/document links that should leave the app shell's WebView. On the web
// it's a plain target=_blank link; inside Capacitor it opens the in-app
// browser (SFSafariViewController / Chrome Custom Tab) so the page renders
// in a real browser chrome instead of replacing the app.
export function LegalLink({
  href,
  className,
  children,
}: {
  href: string
  className?: string
  children: ReactNode
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={(e) => {
        if (!Capacitor.isNativePlatform()) return
        e.preventDefault()
        void openExternal(new URL(href, window.location.origin).toString())
      }}
    >
      {children}
    </a>
  )
}
