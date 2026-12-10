'use client'

import { useState, useTransition } from 'react'

import { votePoll } from '@/actions/posts'
import type { PollData } from '@/lib/serialize'

import { AuthPrompt } from './AuthPrompt'
import { CheckIcon, ScaleIcon } from './icons'

// The verdict visuals — the "May point ba?" label with the leading split,
// the judgment bar, the two vote buttons, and the tally. Exported on its
// own so previews (landing showcase) can render the real verdict without
// the vote plumbing.
export function VerdictView({
  poll,
  onVote,
  pending = false,
}: {
  poll: PollData
  // Optional so Server Components (the landing showcase) can render a
  // static verdict — clicks on the buttons simply do nothing.
  onVote?: (key: string) => void
  pending?: boolean
}) {
  const voted = poll.myVote !== null
  const point = poll.options.find((o) => o.key === 'point') ?? poll.options[0]
  const pointPct = poll.totalVotes > 0 ? Math.round((point.votes / poll.totalVotes) * 100) : 0

  return (
    <>
      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-widest text-neutral-400">
        <ScaleIcon className="h-3 w-3 text-red-500" />
        May point ba?
        {poll.totalVotes > 0 && (
          <span
            className={`ml-auto shrink-0 normal-case tracking-normal ${
              pointPct >= 50
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {pointPct}% may point
          </span>
        )}
      </p>
      {/* Split bar — May point fills from the left in emerald, OA lang
          takes the remainder in red. Empty until the first vote lands. */}
      <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-neutral-200/70 dark:bg-white/10">
        {poll.totalVotes > 0 && (
          <>
            <div
              className="bg-emerald-500 transition-[width] duration-300"
              style={{ width: `${pointPct}%` }}
            />
            <div className="flex-1 bg-red-500" />
          </>
        )}
      </div>
      <div className="mt-2 flex gap-1.5">
        {poll.options.map((option) => {
          const mine = poll.myVote === option.key
          const isPoint = option.key === 'point'
          const pct =
            poll.totalVotes > 0 ? Math.round((option.votes / poll.totalVotes) * 100) : 0
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => onVote?.(option.key)}
              disabled={pending}
              aria-pressed={mine}
              className={`flex flex-1 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors active:scale-[0.99] disabled:opacity-70 ${
                mine
                  ? isPoint
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300'
                  : 'border-black/8 bg-white/50 hover:bg-white/80 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10'
              }`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                {mine && <CheckIcon className="h-3.5 w-3.5 shrink-0" />}
                <span className="truncate font-medium">{option.text}</span>
              </span>
              <span className="shrink-0 text-xs text-neutral-500 dark:text-neutral-400">
                {pct}% · {option.votes}
              </span>
            </button>
          )
        })}
      </div>
      <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
        {poll.totalVotes} hatol{voted && ' · tap again to retract'}
      </p>
    </>
  )
}

// The opt-in "May point ba?" verdict on a Rant post — a fixed two-option
// poll rendered as one split judgment bar rather than PollBlock's option
// rows. Same optimistic vote lifecycle: same choice retracts, the other
// switches, votePoll reconciles the tallies.
export function VerdictBlock({
  postId,
  poll: initial,
  authenticated = true,
  bleed = false,
  embedded = false,
}: {
  postId: number
  poll: PollData
  authenticated?: boolean
  // Cancels the PostCard's p-4 so the strip runs edge-to-edge. Off inside
  // embedded shared posts, which keep their inset frame.
  bleed?: boolean
  // Drops the tinted frame — RantEmbed supplies the card and divider.
  embedded?: boolean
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

  return (
    <div className={embedded ? '' : `mt-3 ${bleed ? '-mx-4 w-[calc(100%+2rem)]' : ''}`}>
      <div
        className={
          embedded
            ? ''
            : `overflow-hidden border-red-500/15 bg-red-500/[0.04] dark:bg-red-500/10 ${
                bleed ? 'border-y px-4 py-3' : 'rounded-2xl border px-3 py-2.5'
              }`
        }
      >
        <VerdictView poll={poll} onVote={vote} pending={pending} />
      </div>
      <AuthPrompt open={authPromptOpen} onCloseAction={() => setAuthPromptOpen(false)} />
    </div>
  )
}
