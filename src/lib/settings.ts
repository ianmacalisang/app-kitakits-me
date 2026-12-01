import { unstable_cache } from 'next/cache'
import { cache } from 'react'

import { DEFAULT_BRANDING, type SiteBranding } from './branding'
import { toCdnUrl } from './cdn'
import { getPayloadClient } from './payload'

const mediaUrl = (value: unknown): string | undefined => {
  if (typeof value === 'object' && value !== null) {
    return toCdnUrl((value as { url?: string | null }).url)
  }
  return undefined
}

// Cached across requests — this read sits in the root layout and
// generateMetadata, so every page render would otherwise pay a Postgres
// round-trip. Invalidated by the SiteSettings global's afterChange hook;
// the 5-minute TTL is a safety net for missed invalidation.
const loadSiteSettings = unstable_cache(
  async (): Promise<SiteBranding> => {
    try {
      const payload = await getPayloadClient()
      const settings = await payload.findGlobal({ slug: 'site-settings', depth: 1 })

      const appName = settings.appName?.trim() || DEFAULT_BRANDING.appName
      return {
        appName,
        logoUrl: mediaUrl(settings.logo),
        metaTitle: settings.metaTitle?.trim() || appName,
        metaDescription: settings.metaDescription?.trim() || DEFAULT_BRANDING.metaDescription,
        ogImageUrl: mediaUrl(settings.ogImage),
        heroHeading: settings.heroHeading?.trim() || appName,
        heroTagline: settings.heroTagline?.trim() || DEFAULT_BRANDING.heroTagline,
        loginPrompt: settings.loginPrompt?.trim() || DEFAULT_BRANDING.loginPrompt,
        registerPrompt: settings.registerPrompt?.trim() || DEFAULT_BRANDING.registerPrompt,
      }
    } catch {
      return DEFAULT_BRANDING
    }
  },
  ['site-settings'],
  { tags: ['site-settings'], revalidate: 300 },
)

// Server-only. The React cache dedupes the (already-cheap) lookup when a
// layout and its pages all read settings within one render.
export const getSiteSettings = cache(async (): Promise<SiteBranding> => loadSiteSettings())
