import type { Metadata } from 'next'
import Link from 'next/link'

import { CheckIcon, SparklesIcon } from '@/components/icons'
import { getCurrentUser } from '@/lib/auth'
import { getSiteSettings } from '@/lib/settings'

import { SectionHeading, SectionLink } from '../shared'

export const metadata: Metadata = { title: 'Pricing' }

const INCLUDED = [
  'Unlimited kwento, comments, at likes',
  'Mail na may attachments',
  'Hangouts — videoke, card games, party games',
  'Public @handle page, badges, at streaks',
  'Light at dark themes',
  'Full privacy controls sa bawat post',
]

export default async function PlatformPricingPage() {
  const [user, settings] = await Promise.all([getCurrentUser(), getSiteSettings()])

  return (
    <>
      <SectionHeading title="Libre, forever">
        {settings.appName} is free — walang premium tiers, walang paywalled features.
      </SectionHeading>

      {/* Plan card — styled like a pricing tier, at the only price the
          platform will ever have. */}
      <div className="glass relative mt-4 overflow-hidden rounded-3xl p-6 ring-2 ring-accent-500/25">
        <span
          className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-accent-400/15 blur-2xl"
          aria-hidden="true"
        />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-500/10 px-3 py-1 text-xs font-semibold text-accent-700 ring-1 ring-inset ring-accent-500/20">
              <SparklesIcon className="h-3 w-3" />
              Ang tanging plan
            </span>
            <p className="mt-4 flex items-baseline gap-2">
              <span className="text-4xl font-bold tracking-tight text-neutral-900">₱0</span>
              <span className="text-sm font-medium text-neutral-500">/ forever</span>
            </p>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600">
              Isang minuto lang ang sign-up at kasama ka na sa community. Walang ads, walang
              trackers, walang binebentang data — tambay ka lang.
            </p>
          </div>
        </div>
        <ul className="relative mt-5 grid gap-1.5 border-t border-black/5 pt-4 sm:grid-cols-2">
          {INCLUDED.map((item) => (
            <li key={item} className="flex items-start gap-2.5 text-sm text-neutral-700">
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" />
              {item}
            </li>
          ))}
        </ul>
        <Link
          href={user ? '/home' : '/register'}
          className="btn-primary relative mt-5 inline-flex items-center gap-1.5 rounded-full px-7 py-3 text-sm"
        >
          {user ? 'Balik sa feed' : 'Gumawa ka na — libre lang'}
        </Link>
      </div>

      <SectionLink href="/terms">Terms of Service</SectionLink>
    </>
  )
}
