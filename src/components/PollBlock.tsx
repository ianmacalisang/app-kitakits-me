'use client'

import { useState, useTransition } from 'react'

import { votePoll } from '@/actions/posts'
import { CATEGORY_TINTS, type CategoryTint } from '@/lib/categories'
import type { PollData } from '@/lib/serialize'

import { AuthPrompt } from './AuthPrompt'
import { CheckIcon } from './icons'

// Votable poll on a Tanong post — every option shows its tally as a
// percentage bar; tapping votes, tapping the same choice retracts, and
// tapping another switches. Optimistic like LikeButton, reconciled with the
// fresh tallies the action returns.
export function PollBlock({
  postId,
  poll: initial,
  authenticated = true,
  tint = 'sky',
  bleed = false,
}: {
  postId: number
  poll: PollData
  authenticated?: boolean
  tint?: CategoryTint
  // Cancels the PostCard's p-4 so option rows run edge-to-edge. Off inside
  // embedded shared posts, which keep their inset frame.
  bleed?: boolean
}) {
  const [poll, setPoll] = useState(initial)
  const [authPromptOpen, setAuthPromptOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  // Re-sync when a hydrated update (POST_UPDATED / live refetch) replaces
  // the post underneath this card — adjusted during render, not in an effect.
  const [prevInitial, setPrevInitial] = useState(initial)
  if (prevInitial !== initial) {
    setPrevInitial(initial)
    setPoll(initial)
  }

  const tints = CATEGORY_TINTS[tint]

  const vote = (key: string) => {
    if (!authenticated) {
      setAuthPromptOpen(true)
      return
    }
    setPoll((p) => {
      const removing = p.myVote === key
      return {
        options: p.options.map((o) => ({
          ...o,
          votes:
            o.votes +
            (o.key === key ? (removing ? -1 : 1) : o.key === p.myVote && !removing ? -1 : 0),
        })),
        totalVotes: p.totalVotes + (removing ? -1 : p.myVote ? 0 : 1),
        myVote: removing ? null : key,
      }
    })
    startTransition(async () => {
      const result = await votePoll(postId, key)
      if (result.poll) setPoll(result.poll)
    })
  }

  const voted = poll.myVote !== null
  const max = Math.max(1, poll.totalVotes)

  return (
    <div className={`mt-3 ${bleed ? '-mx-4 w-[calc(100%+2rem)]' : ''}`}>
      <div className="flex flex-col gap-1.5">
        {poll.options.map((option) => {
          const mine = poll.myVote === option.key
          const pct = Math.round((option.votes / max) * 100)
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => vote(option.key)}
              disabled={pending}
              aria-pressed={mine}
              className={`relative overflow-hidden py-2 text-left text-sm transition-colors active:scale-[0.99] disabled:opacity-70 ${
                bleed ? 'border-y px-4' : 'rounded-xl border px-3'
              } ${mine ? tints.chip : 'border-black/8 bg-white/50 hover:bg-white/80'}`}
            >
              <span
                aria-hidden
                className={`absolute inset-y-0 left-0 transition-[width] duration-300 ${
                  mine ? 'bg-sky-500/15' : 'bg-neutral-500/12'
                }`}
                style={{ width: `${pct}%` }}
              />
              <span className="relative flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-medium">{option.text}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-neutral-500">
                  {mine && <CheckIcon className={`h-3.5 w-3.5 ${tints.icon}`} />}
                  {pct}% · {option.votes}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <p className={`mt-1.5 text-xs text-neutral-500 ${bleed ? 'px-4' : ''}`}>
        {poll.totalVotes} {poll.totalVotes === 1 ? 'vote' : 'votes'}
        {voted && ' · tap again to retract'}
      </p>
      <AuthPrompt open={authPromptOpen} onCloseAction={() => setAuthPromptOpen(false)} />
    </div>
  )
}
