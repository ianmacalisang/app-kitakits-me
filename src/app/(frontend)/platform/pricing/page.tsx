import type { Metadata } from 'next'
import Link from 'next/link'

import { CheckIcon, ChevronRightIcon, StarIcon, XIcon } from '@/components/icons'
import { getCurrentUser } from '@/lib/auth'
import { PLATFORM_FEE_PERCENT } from '@/lib/creatorSubs'
import { getSiteSettings } from '@/lib/settings'
import { CREATOR_PRICE_POINTS, PAYOUT_METHOD_LABELS, PAYOUT_MINIMUM_PHP } from '@/lib/subscription'

import { CheckList, Faq, SectionHeading, SectionLink, SubHeading } from '../shared'

export const metadata: Metadata = { title: 'Pricing' }

const INCLUDED = [
  'Unlimited kwento, comments, at likes',
  'Mail na may attachments',
  'Hangouts — videoke, card games, party games',
  'Public @handle page, levels, at badges',
  'Light at dark themes',
  'Full privacy controls sa bawat post',
]

// Price and perks mirror the in-app PaywallSheet tiers.
const TIERS = [
  {
    name: 'Libre',
    price: '₱0',
    period: 'forever',
    blurb: 'Lahat ng core features, para sa lahat.',
  },
  {
    name: 'Suki',
    price: '₱49',
    period: '/buwan',
    blurb: 'Suportahan ang platform at i-unlock ang creator tools.',
  },
  {
    name: 'Alamat',
    price: '₱99',
    period: '/buwan',
    blurb: 'Lahat ng Suki, plus ang pinakamalaking ambag.',
    highlight: true,
  },
]

// Comparison rows — `true`/`false` render as check/dash, strings as text.
const COMPARISON: {
  label: string
  values: [boolean | string, boolean | string, boolean | string]
}[] = [
  { label: 'Feed, mail, hangouts, profile', values: [true, true, true] },
  { label: 'Privacy controls at themes', values: [true, true, true] },
  { label: 'Walang ads, walang trackers', values: [true, true, true] },
  { label: 'Supporter badge sa profile', values: [false, true, true] },
  { label: 'Kitakits Creators program', values: [false, true, true] },
  { label: 'Early access sa bagong features', values: [false, true, true] },
  { label: 'Priority sa susunod na perks', values: [false, false, true] },
]

const FAQS = [
  {
    q: 'May feature bang mawawala kapag hindi ako nag-subscribe?',
    a: 'Wala. Ang core app — feed, mail, hangouts, profile, at privacy controls — ay libre at mananatiling libre.',
  },
  {
    q: 'Saan ako makakabili ng Suki o Alamat?',
    a: 'Sa loob ng app sa iOS o Android, through the App Store o Google Play. Doon din puwedeng i-cancel anytime.',
  },
  {
    q: 'Paano kumikita ang creators?',
    a: `Pipili ka ng monthly price para sa subscribers mo. Matapos ang app store fees, ${100 - PLATFORM_FEE_PERCENT}% ay sa’yo at ${PLATFORM_FEE_PERCENT}% ang platform fee. Monthly ang payouts once umabot ng ₱${PAYOUT_MINIMUM_PHP}.`,
  },
]

const renderCell = (value: boolean | string) =>
  value === true ? (
    <CheckIcon className="mx-auto h-4 w-4 text-emerald-600" aria-label="Included" />
  ) : value === false ? (
    <XIcon className="mx-auto h-3.5 w-3.5 text-neutral-300" aria-label="Not included" />
  ) : (
    <span className="text-xs font-semibold text-neutral-700">{value}</span>
  )

export default async function PlatformPricingPage() {
  const [user, settings] = await Promise.all([getCurrentUser(), getSiteSettings()])
  const payoutMethods = Object.entries(PAYOUT_METHOD_LABELS)
    .filter(([key]) => key !== 'other')
    .map(([, label]) => label)
    .join(', ')

  return (
    <>
      <SectionHeading eyebrow="Pricing" title="Libre ang core app — supporters keep it running">
        {settings.appName} is free — every feature that makes it the app you know stays that way.
        Optional supporter subs fund the servers and unlock extras.
      </SectionHeading>

      {/* Tier cards */}
      <div className="mt-6 grid gap-3 md:grid-cols-3">
        {TIERS.map((tier) => (
          <div
            key={tier.name}
            className={`relative flex flex-col overflow-hidden rounded-[1.75rem] p-5 ${
              tier.highlight ? 'bg-neutral-950 text-white shadow-xl shadow-neutral-950/20' : 'glass'
            }`}
          >
            {tier.highlight && (
              <>
                <span
                  aria-hidden
                  className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-amber-400/30 blur-3xl"
                />
                <span className="absolute right-4 top-4 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white/80">
                  Best support
                </span>
              </>
            )}
            <span
              className={`relative inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                tier.highlight ? 'bg-white/10 text-white' : 'bg-black/5 text-neutral-700'
              }`}
            >
              {tier.name !== 'Libre' && <StarIcon className="h-3 w-3" />}
              {tier.name}
            </span>
            <p className="relative mt-4 flex items-baseline gap-1.5">
              <span className="text-4xl font-extrabold tracking-tighter">{tier.price}</span>
              <span className={`text-sm ${tier.highlight ? 'text-white/60' : 'text-neutral-500'}`}>
                {tier.period}
              </span>
            </p>
            <p
              className={`relative mt-2 text-sm leading-relaxed ${
                tier.highlight ? 'text-white/75' : 'text-neutral-500'
              }`}
            >
              {tier.blurb}
            </p>
          </div>
        ))}
      </div>

      <div className="glass mt-3 rounded-[1.75rem] p-5">
        <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400">
          Kasama sa libre
        </p>
        <CheckList className="mt-3 sm:grid-cols-2" items={INCLUDED} />
        <Link
          href={user ? '/home' : '/register'}
          className="btn-primary mt-5 inline-flex items-center gap-1.5 rounded-full px-6 py-3 text-sm"
        >
          {user ? 'Balik sa feed' : 'Gumawa ka na — libre lang'}
          <ChevronRightIcon className="h-4 w-4" />
        </Link>
      </div>

      {/* Comparison table */}
      <SubHeading eyebrow="Ikumpara" title="Ano ang kasama sa bawat tier" />
      <div className="glass mt-4 overflow-x-auto rounded-3xl">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-black/5 text-[11px] font-semibold uppercase tracking-widest text-neutral-400">
              <th className="px-4 py-3 text-left font-semibold">Feature</th>
              {TIERS.map((tier) => (
                <th key={tier.name} className="w-14 px-1 py-3 text-center font-semibold sm:w-20 sm:px-2">
                  {tier.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-black/5">
            {COMPARISON.map((row) => (
              <tr key={row.label}>
                <td className="py-3 pl-4 pr-2 text-neutral-700">{row.label}</td>
                {row.values.map((value, i) => (
                  <td key={i} className="px-1 py-3 text-center sm:px-2">
                    {renderCell(value)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-neutral-400">
        Binibili ang subscriptions sa loob ng {settings.appName} app (iOS/Android). Hindi kailangan
        para mag-enjoy — pero bawat supporter, malaking tulong sa servers.
      </p>

      {/* Creators */}
      <SubHeading eyebrow="Kitakits Creators" title="Kumita sa kwento mo" />
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {[
          {
            value: CREATOR_PRICE_POINTS.map((p) => `₱${p}`).join(' / '),
            label: 'Monthly price na ikaw ang pipili',
          },
          {
            value: `${100 - PLATFORM_FEE_PERCENT}%`,
            label: `Sa’yo — ${PLATFORM_FEE_PERCENT}% platform fee matapos ang app store fees`,
          },
          {
            value: `₱${PAYOUT_MINIMUM_PHP}`,
            label: `Minimum payout, monthly via ${payoutMethods}`,
          },
        ].map((stat) => (
          <div key={stat.label} className="glass rounded-2xl p-4">
            <p className="text-xl font-extrabold tracking-tight text-neutral-950">{stat.value}</p>
            <p className="mt-1 text-xs leading-relaxed text-neutral-500">{stat.label}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-neutral-600">
        Supporters (Suki o Alamat) can become Kitakits Creators — turn your profile into a
        Subscription Profile at mag-post ng kwento na para lang sa paying subscribers mo.
      </p>
      {user && (
        <Link
          href="/creator-hub"
          className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/80 px-5 py-2.5 text-sm font-semibold text-neutral-800 shadow-sm transition hover:shadow-md"
        >
          Open Creator Hub
          <ChevronRightIcon className="h-4 w-4" />
        </Link>
      )}

      <SubHeading eyebrow="Mga tanong" title="Pricing FAQ" />
      <Faq items={FAQS} />

      <SectionLink href="/terms">Terms of Service</SectionLink>
    </>
  )
}
