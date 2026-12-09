'use client'

import { useEffect, useState, useTransition } from 'react'

import { toggleSave } from '@/actions/saves'
import {
  POST_SAVE_REQUESTED,
  POST_SAVE_TOGGLED,
  type PostActionRequestedDetail,
  type PostSaveToggledDetail,
} from '@/lib/events'
import { formatCount } from '@/lib/format'

import { AuthPrompt } from './AuthPrompt'
import { BookmarkIcon } from './icons'

export function SaveButton({
  postId,
  initialSaved,
  initialCount,
  authenticated = true,
  onDark = false,
}: {
  postId: number
  initialSaved: boolean
  initialCount: number
  authenticated?: boolean
  // Renders legibly over dark media (reels overlay rail) — the count
  // stacks under the icon to match the rail's vertical layout.
  onDark?: boolean
}) {
  const [saved, setSaved] = useState(initialSaved)
  const [count, setCount] = useState(initialCount)
  const [authPromptOpen, setAuthPromptOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  const handleClick = () => {
    if (!authenticated) {
      setAuthPromptOpen(true)
      return
    }
    // Optimistic update, then reconcile with the server result.
    setSaved(!saved)
    setCount(count + (saved ? -1 : 1))
    startTransition(async () => {
      const result = await toggleSave(postId)
      setSaved(result.saved)
      setCount(result.count)
      // Let the Saved tab (if mounted) add/remove the card.
      window.dispatchEvent(
        new CustomEvent<PostSaveToggledDetail>(POST_SAVE_TOGGLED, {
          detail: { postId, saved: result.saved },
        }),
      )
    })
  }

  // Long-press menus ask this button to toggle — same reasoning as
  // LikeButton's like-request listener.
  useEffect(() => {
    const onRequest = (e: Event) => {
      const detail = (e as CustomEvent<PostActionRequestedDetail>).detail
      if (detail?.postId !== postId || !authenticated || pending) return
      handleClick()
    }
    window.addEventListener(POST_SAVE_REQUESTED, onRequest)
    return () => window.removeEventListener(POST_SAVE_REQUESTED, onRequest)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleClick is rebuilt per render; deps capture the latest save state
  }, [postId, authenticated, saved, pending])

  return (
    <>
      <button
        onClick={handleClick}
        disabled={pending}
        className={`-m-2 flex p-2 text-sm transition-colors ${
          onDark ? 'flex-col items-center gap-0.5' : 'items-center gap-1.5'
        } ${
          saved
            ? onDark
              ? 'text-accent-400'
              : 'text-accent-600'
            : onDark
              ? 'text-white/85 hover:text-accent-300'
              : 'text-neutral-500 hover:text-accent-600'
        }`}
        aria-label={saved ? 'Remove from saved' : 'Save post'}
        aria-pressed={saved}
      >
        <BookmarkIcon className="h-5 w-5" filled={saved} />
        {count > 0 && <span>{formatCount(count)}</span>}
      </button>
      <AuthPrompt open={authPromptOpen} onCloseAction={() => setAuthPromptOpen(false)} />
    </>
  )
}
