import Link from 'next/link'
import { redirect } from 'next/navigation'

import { AppearanceSettings, PasswordSettings } from '@/components/AccountSettings'
import { DeleteAccount, DownloadData } from '@/components/DeleteAccount'
import { EditProfileForm } from '@/components/forms'
import { CalendarIcon, MailIcon, StarIcon } from '@/components/icons'
import { NotificationSettings } from '@/components/NotificationSettings'
import { PaywallSheet } from '@/components/PaywallSheet'
import { PrivacySettings } from '@/components/PrivacySettings'
import { ProfileMedia } from '@/components/ProfileMedia'
import { SettingsRow, SettingsSection } from '@/components/SettingsSection'
import { SettingsTabs } from '@/components/SettingsTabs'
import { getCurrentUser } from '@/lib/auth'
import { getPayloadClient } from '@/lib/payload'
import { avatarUrl, coverUrl } from '@/lib/serialize'
import { isActiveSupporter, tierOf } from '@/lib/subscription'
import { SETTINGS_TABS, type SettingsTab } from '@/lib/tabs'

export const metadata = { title: 'Settings' }

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  // ?tab= persists the selected settings tab across refreshes.
  const { tab: rawTab } = await searchParams
  const initialTab: SettingsTab | undefined = (SETTINGS_TABS as readonly string[]).includes(
    rawTab ?? '',
  )
    ? (rawTab as SettingsTab)
    : undefined

  const payload = await getPayloadClient()
  const fullUser = await payload.findByID({
    collection: 'users',
    id: user.id,
    depth: 1,
    user,
    overrideAccess: false,
  })

  const memberSince = new Date(fullUser.createdAt).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })
  const profileHref = `/profile/${fullUser.username}`
  const tier = tierOf(fullUser)
  const subExpiresAt = fullUser.subscription?.expiresAt ?? null

  return (
    <div className="flex flex-col gap-5">
      <div className="px-1">
        <h1 className="text-xl font-bold">Settings</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          Manage your profile, privacy, and account.
        </p>
      </div>

      <SettingsTabs
        initialTab={initialTab}
        profile={
          <>
            <div>
              <div className="bleed-x relative overflow-hidden rounded-3xl pb-5 ring-1 ring-black/5 sm:pb-6">
                <ProfileMedia
                  isSelf
                  avatarUrl={avatarUrl(fullUser)}
                  coverUrl={coverUrl(fullUser)}
                  name={fullUser.name}
                  username={fullUser.username}
                  isCreator={isActiveSupporter(fullUser)}
                >
                  <Link
                    href={profileHref}
                    className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-inset ring-white/30 backdrop-blur transition hover:bg-white/25"
                  >
                    View profile
                  </Link>
                </ProfileMedia>
              </div>
              <p className="mt-2 px-1 text-xs text-neutral-500">
                Tap your photo or &ldquo;Edit cover&rdquo; to change them — they save instantly.
              </p>
            </div>

            <SettingsSection title="Profile details">
              <div className="p-5">
                <EditProfileForm
                  initial={{
                    name: fullUser.name,
                    username: fullUser.username,
                    bio: fullUser.bio ?? '',
                    website: fullUser.website ?? '',
                  }}
                />
              </div>
            </SettingsSection>
          </>
        }
        privacy={
          <PrivacySettings
            username={fullUser.username}
            initial={{
              isPrivate: fullUser.isPrivate ?? false,
              discoverable: fullUser.discoverable ?? true,
              publicProfile: fullUser.publicProfile ?? false,
              profileViewTracking: fullUser.profileViewTracking ?? false,
              commentPermission: fullUser.commentPermission ?? 'everyone',
              testimonialPermission: fullUser.testimonialPermission ?? 'everyone',
            }}
          />
        }
        account={
          <>
            <SettingsSection title="Account">
              <SettingsRow
                icon={MailIcon}
                title="Email"
                description={<span className="break-all">{fullUser.email}</span>}
              />
              <SettingsRow icon={CalendarIcon} title="Member since" description={memberSince} />
            </SettingsSection>

            <SettingsSection
              title="Subscription"
              description="Your supporter tier and creator tools."
            >
              <SettingsRow
                icon={StarIcon}
                title={
                  tier === 'none'
                    ? 'No subscription'
                    : `${tier === 'alamat' ? 'Alamat' : 'Suki'} supporter`
                }
                description={
                  tier === 'none' ? (
                    <Link href="/creator-hub" className="text-accent-600 hover:underline">
                      Subscribe to unlock Creator Hub →
                    </Link>
                  ) : (
                    <>
                      {subExpiresAt &&
                        `until ${new Date(subExpiresAt).toLocaleDateString('en-US', {
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                        })}`}{' '}
                      <Link href="/creator-hub" className="text-accent-600 hover:underline">
                        Open Creator Hub →
                      </Link>
                    </>
                  )
                }
              />
              {tier === 'none' && (
                <div className="p-5 pt-0">
                  <PaywallSheet viewerId={fullUser.id} />
                </div>
              )}
            </SettingsSection>

            <SettingsSection title="Appearance">
              <AppearanceSettings initial={fullUser.theme ?? 'light'} />
            </SettingsSection>

            <NotificationSettings
              initial={{
                likes: fullUser.pushNotifications?.likes ?? true,
                comments: fullUser.pushNotifications?.comments ?? true,
                follows: fullUser.pushNotifications?.follows ?? true,
                testimonials: fullUser.pushNotifications?.testimonials ?? true,
                badges: fullUser.pushNotifications?.badges ?? true,
                hangouts: fullUser.pushNotifications?.hangouts ?? true,
                mail: fullUser.pushNotifications?.mail ?? true,
              }}
            />

            <SettingsSection title="Security">
              <PasswordSettings />
            </SettingsSection>

            <SettingsSection title="Your data">
              <DownloadData username={fullUser.username} />
            </SettingsSection>

            <SettingsSection
              title="Danger zone"
              description="These actions are permanent and can't be undone."
              danger
            >
              <DeleteAccount username={fullUser.username} />
            </SettingsSection>
          </>
        }
      />
    </div>
  )
}
