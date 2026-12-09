'use client'

import { Capacitor } from '@capacitor/core'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { sharePost } from '@/actions/posts'
import { toast } from '@/lib/events'
import { formatCount } from '@/lib/format'

import { ActionSheet, type ActionSheetItem } from './ActionSheet'
import { AuthPrompt } from './AuthPrompt'
import { LinkIcon, RepostIcon, ShareIcon } from './icons'

export function ShareButton({
  postId,
  initialShared,
  initialCount,
  authenticated = true,
  canRepost = true,
  onDark = false,
}: {
  postId: number
  initialShared: boolean
  initialCount: number
  authenticated?: boolean
  // Hides the repost option — own posts can't be reposted, but their link
  // can still be shared, so the button calls shareLink() directly.
  canRepost?: boolean
  // Renders legibly over dark media (reels overlay rail) — the count
  // stacks under the icon to match the rail's vertical layout.
  onDark?: boolean
}) {
  const router = useRouter()
  const [shared, setShared] = useState(initialShared)
  const [count, setCount] = useState(initialCount)
  const [authPromptOpen, setAuthPromptOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  const toggleRepost = () => {
    if (!authenticated) {
      setAuthPromptOpen(true)
      return
    }
    // Optimistic update, then reconcile with the server result.
    setShared(!shared)
    setCount(count + (shared ? -1 : 1))
    startTransition(async () => {
      const result = await sharePost(postId)
      if (result.error) {
        setShared(shared)
        setCount(count)
        return
      }
      setShared(Boolean(result.shared))
      setCount(result.count ?? 0)
      router.refresh()
    })
  }

  // External share — native share sheet inside the Capacitor shell
  // (WKWebView/Android WebView don't expose the Web Share API), then the
  // Web Share API on mobile browsers, then clipboard copy. Same cascade as
  // ShareProfileButton; the /p/[id] permalink is reachable signed out.
  const shareLink = async () => {
    const url = `${window.location.origin}/p/${postId}`
    if (Capacitor.isNativePlatform()) {
      try {
        const { Share } = await import('@capacitor/share')
        await Share.share({ title: 'Check out this post', url })
      } catch {}
      return
    }
    if (navigator.share) {
      try {
        await navigator.share({ url })
      } catch {}
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      toast('Link copied')
    } catch {}
  }

  const items: ActionSheetItem[] = [
    // Signed-out viewers keep the repost row — it routes to the auth prompt.
    ...(canRepost || !authenticated
      ? [
          {
            key: 'repost',
            label: shared ? 'Undo repost' : 'Repost',
            icon: <RepostIcon className="h-5 w-5" />,
            onSelect: toggleRepost,
          },
        ]
      : []),
    {
      key: 'link',
      label: 'Share link',
      icon: <LinkIcon className="h-5 w-5" />,
      onSelect: () => void shareLink(),
    },
  ]

  return (
    <>
      <button
        onClick={() => (items.length === 1 ? void shareLink() : setMenuOpen(true))}
        disabled={pending}
        className={`-m-2 flex p-2 text-sm transition-colors ${
          onDark ? 'flex-col items-center gap-0.5' : 'items-center gap-1.5'
        } ${
          shared
            ? onDark
              ? 'text-accent-400'
              : 'text-accent-500'
            : onDark
              ? 'text-white/85 hover:text-accent-300'
              : 'text-neutral-500 hover:text-accent-500'
        }`}
        aria-label="Share post"
        aria-pressed={shared}
      >
        <ShareIcon className="h-5 w-5" />
        <span>{formatCount(count)}</span>
      </button>
      {menuOpen && <ActionSheet items={items} onCloseAction={() => setMenuOpen(false)} />}
      <AuthPrompt open={authPromptOpen} onCloseAction={() => setAuthPromptOpen(false)} />
    </>
  )
}
