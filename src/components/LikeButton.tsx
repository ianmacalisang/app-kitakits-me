'use client'

import { useEffect, useState, useTransition } from 'react'

import { toggleLike } from '@/actions/likes'
import {
  POST_LIKE_REQUESTED,
  type PostActionRequestedDetail,
} from '@/lib/events'
import { formatCount } from '@/lib/format'
import { impactTick } from '@/lib/haptics'

import { AuthPrompt } from './AuthPrompt'
import { HeartIcon } from './icons'

export function LikeButton({
  postId,
  initialLiked,
  initialCount,
  authenticated = true,
  onDark = false,
}: {
  postId: number
  initialLiked: boolean
  initialCount: number
  authenticated?: boolean
  // Renders legibly over dark media (reels overlay rail) — the count
  // stacks under the icon to match the rail's vertical layout.
  onDark?: boolean
}) {
  const [liked, setLiked] = useState(initialLiked)
  const [count, setCount] = useState(initialCount)
  const [authPromptOpen, setAuthPromptOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  const handleClick = () => {
    if (!authenticated) {
      setAuthPromptOpen(true)
      return
    }
    // Optimistic update, then reconcile with the server result.
    setLiked(!liked)
    setCount(count + (liked ? -1 : 1))
    if (!liked) impactTick()
    startTransition(async () => {
      const result = await toggleLike(postId)
      setLiked(result.liked)
      setCount(result.count)
    })
  }

  // Double-tap gestures on the post body ask this button to like — routing
  // through the same path keeps its optimistic state and server reconcile
  // the single source of truth. Double-tap only ever LIKES, never unlikes.
  useEffect(() => {
    const onRequest = (e: Event) => {
      const detail = (e as CustomEvent<PostActionRequestedDetail>).detail
      if (detail?.postId !== postId || !authenticated || liked || pending) return
      handleClick()
    }
    window.addEventListener(POST_LIKE_REQUESTED, onRequest)
    return () => window.removeEventListener(POST_LIKE_REQUESTED, onRequest)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleClick is rebuilt per render; deps capture the latest like state
  }, [postId, authenticated, liked, pending])

  return (
    <>
      {/* -m-2/p-2 grows the tap target to ~36px+ without changing layout —
          the visual button stays the same size for sighted alignment. */}
      <button
        onClick={handleClick}
        disabled={pending}
        className={`-m-2 flex p-2 text-sm transition-colors ${
          onDark ? 'flex-col items-center gap-0.5' : 'items-center gap-1.5'
        } ${
          liked
            ? 'text-rose-500'
            : onDark
              ? 'text-white/85 hover:text-rose-400'
              : 'text-neutral-500 hover:text-rose-500'
        }`}
        aria-label={liked ? 'Unlike' : 'Like'}
        aria-pressed={liked}
      >
        <HeartIcon className="h-5 w-5" filled={liked} />
        <span>{formatCount(count)}</span>
      </button>
      <AuthPrompt open={authPromptOpen} onCloseAction={() => setAuthPromptOpen(false)} />
    </>
  )
}
