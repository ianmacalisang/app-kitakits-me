import { cache } from 'react'

import { toCdnUrl } from './cdn'
import { getPayloadClient } from './payload'

export type TeamMemberLink = { label: string; url: string }

export type TeamMember = {
  id: string
  name: string
  role?: string
  bio?: string
  photoUrl?: string
  links: TeamMemberLink[]
}

const mediaUrl = (value: unknown): string | undefined => {
  if (typeof value === 'object' && value !== null) {
    return toCdnUrl((value as { url?: string | null }).url)
  }
  return undefined
}

// The production credit doubles as the fallback when no team members have
// been added in the CMS yet.
const FALLBACK_MEMBER: TeamMember = {
  id: 'ian-andrew-macalisang',
  name: 'Ian Andrew Macalisang',
  role: 'Developer',
  links: [],
}

// Server-only. Cached per request — pages that need the roster share one read.
export const getTeamMembers = cache(async (): Promise<TeamMember[]> => {
  try {
    const payload = await getPayloadClient()
    const { docs } = await payload.find({
      collection: 'team-members',
      depth: 1,
      limit: 50,
      sort: 'sort',
    })

    if (docs.length === 0) return [FALLBACK_MEMBER]

    return docs.map((doc) => ({
      id: String(doc.id),
      name: doc.name,
      role: doc.role ?? undefined,
      bio: doc.bio ?? undefined,
      photoUrl: mediaUrl(doc.photo),
      links: (doc.links ?? [])
        .filter(
          (link): link is { label: string; url: string } =>
            typeof link?.label === 'string' && typeof link?.url === 'string',
        )
        .map((link) => ({ label: link.label, url: link.url })),
    }))
  } catch {
    return [FALLBACK_MEMBER]
  }
})
