'use client'

import { useState, useTransition } from 'react'

import { updatePrivacy } from '@/actions/users'
import { toast } from '@/lib/events'

import { CommentIcon, EyeIcon, LinkIcon, LockIcon, SearchIcon, TestimonialIcon } from './icons'
import { SegmentedControl, SettingsRow, SettingsSection, Toggle } from './SettingsSection'

type Permission = 'everyone' | 'followers' | 'off'

const PERMISSIONS: { value: Permission; label: string }[] = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'followers', label: 'Followers' },
  { value: 'off', label: 'No one' },
]

export function PrivacySettings({
  initial,
  username,
  onChangeAction,
}: {
  initial: {
    isPrivate: boolean
    discoverable: boolean
    publicProfile: boolean
    profileViewTracking: boolean
    commentPermission: Permission
    testimonialPermission: Permission
  }
  username: string
  // Reports each toggle's new value so parents (e.g. the onboarding wizard)
  // can reflect it live; also fires with the rolled-back value on failure.
  onChangeAction?: (
    key: 'isPrivate' | 'discoverable' | 'publicProfile' | 'profileViewTracking',
    value: boolean,
  ) => void
}) {
  const [isPrivate, setIsPrivate] = useState(initial.isPrivate)
  const [discoverable, setDiscoverable] = useState(initial.discoverable)
  const [publicProfile, setPublicProfile] = useState(initial.publicProfile)
  const [profileViewTracking, setProfileViewTracking] = useState(initial.profileViewTracking)
  const [permission, setPermission] = useState<Permission>(initial.commentPermission)
  const [testimonialPermission, setTestimonialPermission] = useState<Permission>(
    initial.testimonialPermission,
  )
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const save = (data: Parameters<typeof updatePrivacy>[0], rollback: () => void) => {
    setError(null)
    startTransition(async () => {
      const result = await updatePrivacy(data)
      if (result.error) {
        rollback()
        setError(result.error)
      } else {
        toast('Privacy settings saved')
      }
    })
  }

  const toggle = (
    key: 'isPrivate' | 'discoverable' | 'publicProfile' | 'profileViewTracking',
    current: boolean,
    set: (value: boolean) => void,
  ) => {
    set(!current)
    onChangeAction?.(key, !current)
    save({ [key]: !current }, () => {
      set(current)
      onChangeAction?.(key, current)
    })
  }

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/@${username}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {}
  }

  const choose = (next: Permission) => {
    const prev = permission
    setPermission(next)
    save({ commentPermission: next }, () => setPermission(prev))
  }

  const chooseTestimonial = (next: Permission) => {
    const prev = testimonialPermission
    setTestimonialPermission(next)
    save({ testimonialPermission: next }, () => setTestimonialPermission(prev))
  }

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="Visibility" description="Control who can find and see you.">
        <SettingsRow
          icon={LockIcon}
          title="Private account"
          description="Only mutuals — people who follow each other or connected by QR — can see your posts."
          action={
            <Toggle
              on={isPrivate}
              disabled={pending}
              label="Private account"
              onToggleAction={() => toggle('isPrivate', isPrivate, setIsPrivate)}
            />
          }
        />
        <SettingsRow
          icon={SearchIcon}
          title="Show in search"
          description="Allow others to find you in Explore."
          action={
            <Toggle
              on={discoverable}
              disabled={pending}
              label="Show in search"
              onToggleAction={() => toggle('discoverable', discoverable, setDiscoverable)}
            />
          }
        />
        <SettingsRow
          icon={LinkIcon}
          title="Public profile"
          description="Anyone with the link can view your profile — no account needed."
          action={
            <Toggle
              on={publicProfile}
              disabled={pending}
              label="Public profile"
              onToggleAction={() => toggle('publicProfile', publicProfile, setPublicProfile)}
            />
          }
        >
          {publicProfile && (
            <div className="flex items-center gap-2">
              <code className="min-w-0 truncate rounded-lg bg-accent-500/10 px-2 py-1 text-[11px] font-medium text-accent-700">
                /@{username}
              </code>
              <button
                type="button"
                onClick={copyShareLink}
                className="shrink-0 rounded-full bg-black/5 px-2.5 py-1 text-[11px] font-medium text-neutral-600 transition-colors hover:bg-black/10"
              >
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          )}
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Interactions" description="Choose who can engage with your content.">
        <SettingsRow icon={CommentIcon} title="Comments" description="Who can comment on your posts.">
          <SegmentedControl
            label="Who can comment"
            value={permission}
            options={PERMISSIONS}
            onChangeAction={choose}
            disabled={pending}
          />
        </SettingsRow>
        <SettingsRow
          icon={TestimonialIcon}
          title="Testimonials"
          description="Who can write a testimonial on your profile. You always approve them before they show."
        >
          <SegmentedControl
            label="Who can write testimonials"
            value={testimonialPermission}
            options={PERMISSIONS}
            onChangeAction={chooseTestimonial}
            disabled={pending}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Activity">
        <SettingsRow
          icon={EyeIcon}
          title="Who viewed your profile"
          description="See who viewed your profile in Activities. Members who also turned this on can see when you view theirs."
          action={
            <Toggle
              on={profileViewTracking}
              disabled={pending}
              label="Who viewed your profile"
              onToggleAction={() =>
                toggle('profileViewTracking', profileViewTracking, setProfileViewTracking)
              }
            />
          }
        />
      </SettingsSection>

      {error && (
        <p role="alert" className="-mt-3 px-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}
