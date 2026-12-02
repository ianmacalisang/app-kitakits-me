import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

import { CreatorEnableForm, CreatorSettingsForm, PayoutDetailsForm } from '@/components/CreatorForms'
import {
  ActivityIcon,
  ArrowUpRightIcon,
  CardIcon,
  LockIcon,
  SparklesIcon,
  StarIcon,
  TagIcon,
  UsersIcon,
} from '@/components/icons'
import { PaywallSheet } from '@/components/PaywallSheet'
import { getCurrentUser } from '@/lib/auth'
import {
  PLATFORM_FEE_PERCENT,
  creatorEarnings,
  creatorPayoutHistory,
  lockedPostCount,
  recentSubscribers,
} from '@/lib/creatorSubs'
import { getPayloadClient } from '@/lib/payload'
import { creatorPricePoint, isActiveSupporter, isCreator } from '@/lib/subscription'

export const metadata: Metadata = { title: 'Creator Hub' }

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

const STEPS = [
  {
    n: '01',
    title: 'Choose your price',
    body: 'Set a monthly price for your subscription profile — you can adjust it anytime.',
  },
  {
    n: '02',
    title: 'Publish subscriber-only posts',
    body: 'Mark posts "Subscribers only" in the composer so only paying supporters can read them.',
  },
  {
    n: '03',
    title: 'Get paid monthly',
    body: 'Earnings pay out every month, minus store and platform fees.',
  },
]

const FEATURES = [
  {
    icon: TagIcon,
    title: 'Set your price',
    body: 'Charge ₱49, ₱99, or ₱199 a month — the rate is yours to pick.',
  },
  {
    icon: LockIcon,
    title: 'Subscriber-only posts',
    body: 'Gate any post behind your subscription with a single toggle.',
  },
  {
    icon: CardIcon,
    title: 'Monthly payouts',
    body: 'Earnings are sent each month via GCash, Maya, or bank transfer.',
  },
]

const PAYOUT_METHODS: Record<string, string> = {
  gcash: 'GCash',
  maya: 'Maya',
  bank: 'Bank transfer',
  other: 'Other',
}

const HERO_BARS = [10, 16, 13, 22, 18, 30, 25, 38, 33, 46]

const HERO_DECOR = (
  <>
    {/* Soft light blooms */}
    <span
      className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10 blur-3xl"
      aria-hidden="true"
    />
    <span
      className="pointer-events-none absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-white/5 blur-3xl"
      aria-hidden="true"
    />
    {/* Orbit rings clipped by the card's top-right corner */}
    <span
      className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full border border-white/10"
      aria-hidden="true"
    />
    <span
      className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full border border-white/[0.07]"
      aria-hidden="true"
    />
    {/* Periodic sheen sweeping across the card */}
    <span
      className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/[0.07] to-transparent motion-safe:animate-shimmer"
      aria-hidden="true"
    />
    {/* Floating glyphs */}
    <SparklesIcon
      className="pointer-events-none absolute right-20 top-14 h-3.5 w-3.5 text-white/25 motion-safe:animate-float"
      aria-hidden="true"
    />
    <StarIcon
      className="pointer-events-none absolute right-9 top-24 h-2.5 w-2.5 text-white/20 motion-safe:animate-float"
      style={{ animationDelay: '1.4s' }}
      aria-hidden="true"
    />
    <SparklesIcon
      className="pointer-events-none absolute right-36 top-8 h-2.5 w-2.5 text-white/15 motion-safe:animate-float"
      style={{ animationDelay: '2.6s' }}
      aria-hidden="true"
    />
    {/* Ascending bars — growth motif along the bottom edge */}
    <span
      className="pointer-events-none absolute bottom-0 right-6 flex items-end gap-1"
      aria-hidden="true"
    >
      {HERO_BARS.map((h) => (
        <span key={h} className="w-1.5 rounded-t-sm bg-white/15" style={{ height: h }} />
      ))}
    </span>
  </>
)

const HeroCard = ({ children }: { children: ReactNode }) => (
  <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent-600 via-accent-900 to-accent-950 p-5 text-white shadow-xl shadow-accent-950/25 ring-1 ring-inset ring-white/10 sm:p-6">
    {HERO_DECOR}
    <div className="relative">{children}</div>
  </div>
)

const SectionLabel = ({ children }: { children: ReactNode }) => (
  <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
    {children}
  </h2>
)

const DetailRow = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
    <span className="text-neutral-500">{label}</span>
    <span className="text-right font-medium tabular-nums text-neutral-800">{value}</span>
  </div>
)

const Steps = () => (
  <ol className="grid gap-3 sm:grid-cols-3">
    {STEPS.map((step) => (
      <li key={step.n} className="glass rounded-2xl p-4">
        <span className="text-[11px] font-bold tracking-widest text-accent-500">{step.n}</span>
        <p className="mt-2 text-sm font-semibold text-neutral-800">{step.title}</p>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500">{step.body}</p>
      </li>
    ))}
  </ol>
)

export default async function CreatorHubPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const payload = await getPayloadClient()
  const fullUser = await payload.findByID({
    collection: 'users',
    id: user.id,
    depth: 0,
    user,
    overrideAccess: false,
  })

  const creator = isCreator(fullUser)
  const supporter = isActiveSupporter(fullUser)
  const pricePoint = creatorPricePoint(fullUser)

  const [earnings, payouts, subscribers, lockedCount] = creator
    ? await Promise.all([
        creatorEarnings(payload, user.id),
        creatorPayoutHistory(payload, user.id),
        recentSubscribers(payload, user.id),
        lockedPostCount(payload, user.id),
      ])
    : [null, [], [], 0]

  return (
    <div className="flex flex-col gap-5">
      {creator ? (
        <>
          {/* Hero — headline metric on the brand's charcoal gradient */}
          <HeroCard>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-white/60">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                {`@${fullUser.username}`}
              </span>
              <Link
                href={`/profile/${fullUser.username}`}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/20"
              >
                View profile
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
            <p className="mt-5 text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
              {peso(earnings!.netMonthly)}
            </p>
            <p className="mt-1 text-sm text-white/60">Estimated monthly payout</p>
            <p className="mt-4 border-t border-white/10 pt-4 text-sm text-white/70">
              {peso(pricePoint)}/month plan · {earnings!.activeSubscribers}{' '}
              {earnings!.activeSubscribers === 1 ? 'subscriber' : 'subscribers'}
            </p>
          </HeroCard>

          {/* KPI strip */}
          <div className="grid grid-cols-3 gap-3">
            {[
              {
                icon: UsersIcon,
                label: 'Subscribers',
                value: String(earnings!.activeSubscribers),
              },
              {
                icon: ActivityIcon,
                label: 'Gross / month',
                value: peso(earnings!.grossMonthly),
              },
              { icon: LockIcon, label: 'Locked posts', value: String(lockedCount) },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="glass rounded-2xl p-4">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-500/10 text-accent-700">
                  <Icon className="h-4 w-4" />
                </span>
                <p className="mt-3 truncate text-xl font-bold tabular-nums text-neutral-900">
                  {value}
                </p>
                <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-neutral-500">
                  {label}
                </p>
              </div>
            ))}
          </div>

          <section>
            <SectionLabel>Your plan</SectionLabel>
            <div className="glass divide-y divide-black/5 overflow-hidden rounded-3xl">
              <DetailRow label="Price per subscriber" value={`${peso(pricePoint)}/month`} />
              <DetailRow
                label="Revenue split"
                value={`${100 - PLATFORM_FEE_PERCENT}% to you after store fees`}
              />
              <DetailRow label="Subscriber-only posts" value={String(lockedCount)} />
              <div className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
                <span className="text-neutral-500">Public profile</span>
                <Link
                  href={`/profile/${fullUser.username}`}
                  className="inline-flex items-center gap-1 font-medium text-accent-600 hover:underline"
                >
                  {`@${fullUser.username}`}
                  <ArrowUpRightIcon className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
            <p className="mt-2 px-1 text-xs leading-relaxed text-neutral-500">
              Mark posts &ldquo;Subscribers only&rdquo; in the composer&apos;s audience picker.
              Payouts are sent monthly via GCash or bank after store fees and the platform
              share.
            </p>
          </section>

          {subscribers.length > 0 && (
            <section>
              <SectionLabel>Recent subscribers</SectionLabel>
              <div className="glass divide-y divide-black/5 overflow-hidden rounded-3xl">
                {subscribers.map((sub) => (
                  <div key={sub.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-500/10 text-xs font-bold text-accent-700 ring-1 ring-inset ring-accent-500/15">
                      {(sub.name || sub.username || '?').charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/profile/${sub.username}`}
                        className="block truncate text-sm font-medium text-neutral-800 hover:underline"
                      >
                        {sub.name || `@${sub.username}`}
                      </Link>
                      <span className="block truncate text-xs text-neutral-500">
                        {`@${sub.username}`}
                      </span>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${
                        sub.status === 'active'
                          ? 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-400'
                          : 'bg-black/[0.04] text-neutral-500 ring-black/5'
                      }`}
                    >
                      {sub.status === 'active' ? 'Renews' : 'Ends'} {shortDate(sub.expiresAt)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <SectionLabel>Subscription settings</SectionLabel>
            <CreatorSettingsForm
              initialPricePoint={pricePoint}
              initialPitch={fullUser.creator?.pitch ?? ''}
            />
          </section>

          <section>
            <SectionLabel>Payout details</SectionLabel>
            <PayoutDetailsForm
              initialMethod={fullUser.creator?.payoutMethod ?? 'gcash'}
              initialDetails={fullUser.creator?.payoutDetails ?? ''}
            />
          </section>

          {payouts.length > 0 && (
            <section>
              <SectionLabel>Payout history</SectionLabel>
              <div className="glass divide-y divide-black/5 overflow-hidden rounded-3xl">
                {payouts.map((payout) => (
                  <div
                    key={payout.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-neutral-800">
                        {shortDate(payout.periodStart)} – {shortDate(payout.periodEnd)}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        {PAYOUT_METHODS[payout.method]}
                        {payout.paidAt ? ` · Paid ${shortDate(payout.paidAt)}` : ' · Pending'}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-neutral-900">
                      {peso(payout.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      ) : supporter ? (
        <>
          <HeroCard>
            <span className="text-[11px] font-semibold uppercase tracking-widest text-white/60">
              Kitakits Creators
            </span>
            <h2 className="mt-4 max-w-sm text-2xl font-bold tracking-tight">
              Become a Kitakits Creator
            </h2>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-white/70">
              Your supporter plan unlocks creator tools. Enable a subscription profile and
              earn directly from the people who already follow you.
            </p>
          </HeroCard>

          <section>
            <SectionLabel>How it works</SectionLabel>
            <Steps />
          </section>

          <section>
            <SectionLabel>Enable your subscription profile</SectionLabel>
            <CreatorEnableForm />
          </section>
        </>
      ) : (
        <>
          <HeroCard>
            <div className="max-w-md">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/80 ring-1 ring-inset ring-white/20">
                <LockIcon className="h-3 w-3" />
                Supporters only
              </span>
              <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
                Earn from your stories
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-white/70">
                Kitakits Creators turn their profile into a subscription — fans pay a monthly
                price you choose for access to subscriber-only posts.
              </p>
            </div>
          </HeroCard>

          <div className="grid gap-3 sm:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="glass rounded-2xl p-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-500/10 text-accent-700">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <p className="mt-3 text-sm font-semibold text-neutral-800">{title}</p>
                <p className="mt-1 text-xs leading-relaxed text-neutral-500">{body}</p>
              </div>
            ))}
          </div>

          <section>
            <SectionLabel>How it works</SectionLabel>
            <Steps />
          </section>

          <section>
            <div className="mb-2 px-1">
              <h2 className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                Unlock with a supporter plan
              </h2>
              <p className="mt-0.5 text-xs text-neutral-500">
                Creator tools come with an active Suki or Alamat subscription.
              </p>
            </div>
            <PaywallSheet viewerId={user.id} />
          </section>
        </>
      )}
    </div>
  )
}
