import { Avatar } from '@/components/Avatar'
import { CreatorMark } from '@/components/CreatorMark'
import { LockIcon, StarIcon, WalletIcon } from '@/components/icons'

// Decorative creator-profile preview for the Creator Hub upsell hero —
// cover, subscribe pill, a blurred subscriber-only post, and a floating
// "new subscriber" chip. Purely visual, hidden from assistive tech. Pass the
// viewer's own name/handle/avatar to preview their future creator profile.
export function CreatorProfileMock({
  price,
  name = 'Gabriela S.',
  handle = 'gabsilang',
  tagline = 'Travel vlogger',
  avatarSrc,
  coverSrc,
}: {
  price: number
  name?: string
  handle?: string
  tagline?: string
  avatarSrc?: string
  coverSrc?: string
}) {
  return (
    <div className="relative mx-auto w-full max-w-xs" aria-hidden="true">
      <div className="overflow-hidden rounded-3xl bg-white text-neutral-900 shadow-2xl shadow-black/30 ring-1 ring-white/20 dark:bg-neutral-900 dark:text-neutral-100">
        {coverSrc ? (
          // eslint-disable-next-line @next/next/no-img-element -- CDN URL, decorative
          <img src={coverSrc} alt="" className="h-20 w-full object-cover" />
        ) : (
          <div className="h-20 bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600" />
        )}
        <div className="px-4 pb-4">
          <div className="-mt-6 flex items-end justify-between">
            <span className="rounded-full ring-4 ring-white dark:ring-neutral-900">
              <Avatar name={name} src={avatarSrc} size="md" />
            </span>
            <span className="flex items-center gap-1 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-blue-600/30">
              <StarIcon className="h-3.5 w-3.5" fill="currentColor" stroke="none" />
              Subscribe · ₱{price}/mo
            </span>
          </div>
          <p className="mt-2 flex min-w-0 items-center gap-1 text-sm font-semibold">
            <span className="truncate">{name}</span> <CreatorMark className="h-4 w-4" />
          </p>
          <p className="truncate text-xs text-neutral-500">
            @{handle} · {tagline}
          </p>
          <div className="relative mt-3 overflow-hidden rounded-2xl border border-black/5 bg-neutral-50 p-3 dark:border-white/10 dark:bg-neutral-800">
            <div className="flex flex-col gap-1.5 blur-[3px]">
              <span className="h-2 w-full rounded-full bg-neutral-300 dark:bg-neutral-600" />
              <span className="h-2 w-4/5 rounded-full bg-neutral-300 dark:bg-neutral-600" />
              <span className="mt-1 h-16 rounded-xl bg-gradient-to-br from-emerald-300 to-sky-400" />
            </div>
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white/40 text-center dark:bg-neutral-900/40">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-900 text-white shadow-lg dark:bg-white dark:text-neutral-900">
                <LockIcon className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold">Para sa subscribers</span>
            </span>
          </div>
        </div>
      </div>
      <span className="glass-pop absolute -bottom-4 -left-3 flex items-center gap-2 rounded-2xl px-3 py-2 text-xs font-semibold text-neutral-700 shadow-lg motion-safe:animate-float-chip sm:-left-6">
        <WalletIcon className="h-4 w-4 text-emerald-600" />
        +₱{price} · Bagong subscriber
      </span>
    </div>
  )
}
