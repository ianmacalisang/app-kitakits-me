'use client'

import { useServerInsertedHTML } from 'next/navigation'

// Sets the public page's fixed theme on <html> before the first paint. The
// script is inserted into <head> during SSR via useServerInsertedHTML — it
// never appears in the client render tree, so React's "script tag while
// rendering" warning can't fire (next/script and raw <script> elements both
// trip it here). PublicPageTheme covers the client-nav case.
export function PrePaintTheme({ dark }: { dark: boolean }) {
  useServerInsertedHTML(() => (
    <script
      id="kitakits-prepaint-theme"
      dangerouslySetInnerHTML={{
        __html: `try{document.documentElement.classList.toggle('dark',${JSON.stringify(dark)})}catch(e){}`,
      }}
    />
  ))
  return null
}
