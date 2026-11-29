import type { Metadata } from 'next'

import { CheckIcon, MicIcon } from '@/components/icons'
import { KnockDemo } from '@/components/PlatformDemos'
import { getCurrentUser } from '@/lib/auth'

import { HANGOUTS, SectionHeading, SectionLink } from '../shared'

export const metadata: Metadata = { title: 'Hangouts' }

export default async function PlatformHangoutsPage() {
  const user = await getCurrentUser()

  return (
    <>
      <SectionHeading title="Hangouts — ang tambayan">
        Live rooms para sa mutuals mo, lahat naka-mic — parang magkakatabi lang kayo.
      </SectionHeading>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {HANGOUTS.map(({ title, tag, tagClass, description, cover }, i) => (
          <div
            key={title}
            className="glass overflow-hidden rounded-3xl transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-accent-600/10"
          >
            {/* Cover — the room's in-app gradient, shrunk to a card banner.
                Presence chip is a decorative mock. */}
            <div className={`relative h-20 overflow-hidden bg-gradient-to-br ${cover}`}>
              <span
                aria-hidden
                className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.07)_1px,transparent_1px)] bg-[size:18px_18px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]"
              />
              <span
                aria-hidden
                className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/40 backdrop-blur-sm"
              >
                <MicIcon className="h-4 w-4" />
              </span>
              <span
                aria-hidden
                className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full bg-black/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white backdrop-blur-sm"
              >
                <span className="h-1 w-1 animate-pulse rounded-full bg-emerald-300" />
                {3 + i * 2} inside
              </span>
            </div>
            <div className="p-3.5">
              <span className="flex items-center gap-2">
                <span className="truncate text-sm font-bold tracking-tight text-neutral-800">
                  {title}
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${tagClass}`}
                >
                  {tag}
                </span>
              </span>
              <p className="mt-1.5 text-[13px] leading-snug text-neutral-500">{description}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Knock flow — the same handshake the real rooms use. */}
      <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-accent-600">
        Paano pumasok
      </p>
      <div className="mt-3">
        <KnockDemo />
      </div>
      <p className="mt-2 text-xs text-neutral-400">
        Subukan mo — i-knock ang room at hintayin ang host.
      </p>

      <ul className="mt-5 space-y-1.5 text-sm text-neutral-600">
        {[
          'Mutuals lang ang nakakapasok — walang random na tao',
          'Knock ka lang — host ang pumipili kung sino sasali',
          'Voice at video ay real-time, hindi nire-record ng app',
        ].map((note) => (
          <li key={note} className="flex items-start gap-2.5">
            <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" />
            {note}
          </li>
        ))}
      </ul>
      <SectionLink href={user ? '/explore?tab=hangouts' : '/register'}>
        {user ? 'Tambay na sa Hangouts' : 'Join to enter a hangout'}
      </SectionLink>
    </>
  )
}
