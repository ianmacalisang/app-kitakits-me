'use client'

import { useState, useTransition } from 'react'

import { updatePushNotifications } from '@/actions/users'
import { toast } from '@/lib/events'

import {
  CommentIcon,
  HeartIcon,
  MailboxIcon,
  MedalIcon,
  SparklesIcon,
  TestimonialIcon,
  UsersIcon,
} from './icons'
import { SettingsRow, SettingsSection, Toggle } from './SettingsSection'

type PushPrefKey =
  | 'likes'
  | 'comments'
  | 'follows'
  | 'testimonials'
  | 'badges'
  | 'hangouts'
  | 'mail'

const ROWS: {
  key: PushPrefKey
  icon: typeof HeartIcon
  title: string
  description: string
}[] = [
  {
    key: 'likes',
    icon: HeartIcon,
    title: 'Likes',
    description: 'When someone likes your post.',
  },
  {
    key: 'comments',
    icon: CommentIcon,
    title: 'Comments',
    description: 'When someone comments on your post.',
  },
  {
    key: 'follows',
    icon: UsersIcon,
    title: 'New followers',
    description: 'When someone starts following you.',
  },
  {
    key: 'testimonials',
    icon: TestimonialIcon,
    title: 'Testimonials',
    description: 'When someone sends you a testimonial update.',
  },
  {
    key: 'badges',
    icon: MedalIcon,
    title: 'Badges',
    description: 'When you earn a new badge.',
  },
  {
    key: 'hangouts',
    icon: SparklesIcon,
    title: 'Hangouts',
    description: 'Hangout invites and join requests.',
  },
  {
    key: 'mail',
    icon: MailboxIcon,
    title: 'Mail',
    description: 'New messages in your mailbox.',
  },
]

export function NotificationSettings({
  initial,
}: {
  initial: Record<PushPrefKey, boolean>
}) {
  const [prefs, setPrefs] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const toggle = (key: PushPrefKey) => {
    const prev = prefs[key]
    setPrefs((p) => ({ ...p, [key]: !prev }))
    setError(null)
    startTransition(async () => {
      const result = await updatePushNotifications({ [key]: !prev })
      if (result.error) {
        setPrefs((p) => ({ ...p, [key]: prev }))
        setError(result.error)
      } else {
        toast('Notification settings saved')
      }
    })
  }

  return (
    <SettingsSection
      title="Push notifications"
      description="Choose which alerts reach your devices. In-app notifications still appear in the bell menu."
    >
      {ROWS.map(({ key, icon, title, description }) => (
        <SettingsRow
          key={key}
          icon={icon}
          title={title}
          description={description}
          action={
            <Toggle
              on={prefs[key]}
              disabled={pending}
              label={title}
              onToggleAction={() => toggle(key)}
            />
          }
        />
      ))}
      {error && (
        <p role="alert" className="px-5 pb-4 -mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </SettingsSection>
  )
}
