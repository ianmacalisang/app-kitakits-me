'use client'

import { Capacitor } from '@capacitor/core'
import type { AnchorHTMLAttributes, ReactNode } from 'react'

import { openExternal } from '@/lib/external'

// Anchor for links that leave the app — target=_blank on the web, the
// Capacitor Browser plugin in the native shell (see lib/external).
export function ExternalLink({
  href,
  className,
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={(e) => {
        if (!Capacitor.isNativePlatform()) return
        e.preventDefault()
        void openExternal(href)
      }}
      {...rest}
    >
      {children}
    </a>
  )
}
