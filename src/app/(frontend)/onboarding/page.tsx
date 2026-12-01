import { redirect } from 'next/navigation'

import { getSuggestedPeople } from '@/actions/users'
import { OnboardingWizard } from '@/components/OnboardingWizard'
import { getCurrentUser } from '@/lib/auth'
import { safeConnectPath } from '@/lib/connect-path'
import { getPayloadClient } from '@/lib/payload'
import {
  profileAccentValue,
  profileCardStyleValue,
  profileFontValue,
  profileLayoutValue,
  profileThemeValue,
} from '@/lib/profileDesign'
import { avatarUrl, coverUrl, mediaUrl, toAboutBlocks } from '@/lib/serialize'

export const metadata = { title: 'Welcome' }

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await searchParams
  const safeNext = safeConnectPath(next)

  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const fullUser = await payload.findByID({
    collection: 'users',
    id: user.id,
    depth: 1,
    user,
    overrideAccess: false,
  })

  if (fullUser.onboardedAt) redirect(safeNext ?? '/home')

  const [suggestions, followers, following] = await Promise.all([
    getSuggestedPeople(1),
    payload.count({
      collection: 'follows',
      where: { following: { equals: user.id } },
      user,
      overrideAccess: false,
    }),
    payload.count({
      collection: 'follows',
      where: { follower: { equals: user.id } },
      user,
      overrideAccess: false,
    }),
  ])

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:py-8">
      <OnboardingWizard
        initial={{
          name: fullUser.name,
          username: fullUser.username,
          bio: fullUser.bio ?? '',
          website: fullUser.website ?? '',
          avatarUrl: avatarUrl(fullUser),
          coverUrl: coverUrl(fullUser),
          isPrivate: fullUser.isPrivate ?? false,
          discoverable: fullUser.discoverable ?? true,
          publicProfile: fullUser.publicProfile ?? false,
          profileViewTracking: fullUser.profileViewTracking ?? false,
          commentPermission: fullUser.commentPermission ?? 'everyone',
          testimonialPermission: fullUser.testimonialPermission ?? 'everyone',
          theme: fullUser.theme ?? 'light',
          about: toAboutBlocks(fullUser),
          profileLayout: profileLayoutValue(fullUser),
          profileAccent: profileAccentValue(fullUser),
          profileCardStyle: profileCardStyleValue(fullUser),
          profileTheme: profileThemeValue(fullUser),
          profileFont: profileFontValue(fullUser),
          profileBackgroundUrl: mediaUrl(fullUser.profileBackground),
          followers: followers.totalDocs,
          following: following.totalDocs,
        }}
        suggestions={suggestions.items}
        nextPath={safeNext ?? undefined}
      />
    </main>
  )
}
