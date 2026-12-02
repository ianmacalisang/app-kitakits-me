import type { Metadata } from 'next'
import Link from 'next/link'

import { CheckIcon, SparklesIcon, StarIcon } from '@/components/icons'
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

const SUPPORTERS = [
  {
    name: 'Suki',
    price: '₱49',
    perks: [
      'Supporter badge sa profile mo',
      'Unlocks Kitakits Creators — sell subscriptions sa fans mo',
      'Early access sa bagong features',
    ],
  },
  {
    name: 'Alamat',
    price: '₱99',
    perks: [
      'Lahat ng Suki perks',
      'Mas malaking ambag sa server costs',
      'Priority sa mga susunod na premium extras',
    ],
  },
]

export default async function PlatformPricingPage() {
  const [user, settings] = await Promise.all([getCurrentUser(), getSiteSettings()])

  return (
    <>
      <SectionHeading title="Libre ang core app — supporters keep it running">
        {settings.appName} is free — every feature that makes it the app you know stays that
        way. Optional supporter subs fund the servers and unlock extras.
      </SectionHeading>

      {/* Free plan card */}
      <div className="glass relative mt-4 overflow-hidden rounded-3xl p-6 ring-2 ring-accent-500/25">
        <span
          className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-accent-400/15 blur-2xl"
          aria-hidden="true"
        />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-500/10 px-3 py-1 text-xs font-semibold text-accent-700 ring-1 ring-inset ring-accent-500/20">
              <SparklesIcon className="h-3 w-3" />
              Para sa lahat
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

      {/* Supporter tiers */}
      <div className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
          Supporter tiers — optional
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {SUPPORTERS.map(({ name, price, perks }) => (
            <div key={name} className="glass rounded-3xl p-5 ring-1 ring-accent-500/15">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-500/10 px-3 py-1 text-xs font-semibold text-accent-700 ring-1 ring-inset ring-accent-500/20">
                <StarIcon className="h-3 w-3" />
                {name}
              </span>
              <p className="mt-3 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold tracking-tight text-neutral-900">
                  {price}
                </span>
                <span className="text-sm text-neutral-500">/month</span>
              </p>
              <ul className="mt-3 space-y-1.5">
                {perks.map((perk) => (
                  <li
                    key={perk}
                    className="flex items-start gap-2 text-xs leading-relaxed text-neutral-600"
                  >
                    <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-600" />
                    {perk}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-neutral-500">
          Subscriptions are purchased inside the {settings.appName} app (iOS/Android). Hindi
          kailangan para mag-enjoy — pero ang bawat supporter, malaking tulong sa pagpapaandar
          ng servers.
        </p>
      </div>

      {/* Creator earn section */}
      <div className="glass mt-8 rounded-3xl p-6">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-800">
          <StarIcon className="h-4 w-4 text-accent-500" />
          Creators earn here too
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-600">
          Supporters can become Kitakits Creators — turn your profile into a Subscription
          Profile, set your own monthly price (₱49, ₱99, o ₱199), at mag-post ng content na
          para lang sa paying subscribers mo.
        </p>
        <Link
          href="/creator-hub"
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent-500/10 px-5 py-2.5 text-sm font-semibold text-accent-700 ring-1 ring-inset ring-accent-500/20 transition hover:bg-accent-500/20"
        >
          Open Creator Hub →
        </Link>
      </div>

      <SectionLink href="/terms">Terms of Service</SectionLink>
    </>
  )
}
