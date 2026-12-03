'use server'

import { getCurrentUser } from '@/lib/auth'
import { scrapeLinkPreview } from '@/lib/linkPreview'
import type { LinkPreviewData } from '@/lib/links'

// Composer link preview — auth-gated so the scraper isn't an open proxy.
export async function fetchLinkPreview(url: string): Promise<LinkPreviewData | null> {
  const user = await getCurrentUser()
  if (!user || !url || url.length > 2048) return null
  return scrapeLinkPreview(url)
}
