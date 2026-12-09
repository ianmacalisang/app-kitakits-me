import Link from 'next/link'

import { SubscribeButton } from '@/components/SubscribeButton'
import { BlurImage } from '@/components/BlurImage'
import { LockIcon, StarIcon } from '@/components/icons'
import { formatCount } from '@/lib/format'

// Lock banner on a creator's profile for non-subscribers — the only thing a
// non-subscriber ever learns about gated content is the count and the pitch
// (posts themselves never leave the server).
export function CreatorGate({
  viewerId,
  creatorId,
  creatorUsername,
  pitch,
  lockedCount,
  pricePoint,
  isSubscribed,
  coverUrl,
}: {
  viewerId: number | null
  creatorId: number
  creatorUsername: string
  pitch: string | null
  lockedCount: number
  pricePoint: number
  isSubscribed: boolean
  coverUrl?: string
}) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent-700 via-accent-900 to-accent-950 p-5 text-white shadow-lg shadow-accent-950/20">
      {coverUrl && (
        <>
          <BlurImage
            src={coverUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          {/* Scrim — keeps the pitch/CTA readable over any photo */}
          <span
            className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/30 to-black/70"
            aria-hidden="true"
          />
        </>
      )}
      <span
        className="pointer-events-none absolute -right-14 -top-16 h-44 w-44 rounded-full bg-white/10 blur-3xl"
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute -bottom-20 -left-12 h-40 w-40 rounded-full bg-white/5 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-white/80 ring-1 ring-inset ring-white/20">
          <StarIcon className="h-3 w-3" />
          Kitakits Creator
        </span>

        <p className="mt-4 text-base font-semibold leading-snug sm:text-lg">
          {pitch || `Unlock subscriber-only posts from @${creatorUsername}.`}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-white/10 pt-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/60">
            <LockIcon className="h-3.5 w-3.5" />
            {formatCount(lockedCount)} subscriber-only {lockedCount === 1 ? 'post' : 'posts'}
          </span>
          {viewerId === null ? (
            <Link
              href={`/login?next=/profile/${creatorUsername}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-sm font-semibold text-accent-900 shadow-md transition hover:bg-white/90 active:scale-[0.98]"
            >
              Sign in · ₱{pricePoint}/mo
            </Link>
          ) : (
            <SubscribeButton
              viewerId={viewerId}
              creatorId={creatorId}
              creatorUsername={creatorUsername}
              pricePoint={pricePoint}
              initialSubscribed={isSubscribed}
              inverse
            />
          )}
        </div>
      </div>
    </div>
  )
}
