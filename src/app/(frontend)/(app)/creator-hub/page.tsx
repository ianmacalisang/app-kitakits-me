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

const HERO_GLOW = (
  <>
    <span
      className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10 blur-3xl"
      aria-hidden="true"
    />
    <span
      className="pointer-events-none absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-white/5 blur-3xl"
      aria-hidden="true"
    />
  </>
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
      <div className="flex items-start justify-between gap-3 px-1">
        <div>
          <h1 className="text-xl font-bold">Creator Hub</h1>
          <p className="mt-0.5 text-sm text-neutral-500">
            Turn your profile into a subscription — fans pay monthly for subscriber-only posts.
          </p>
        </div>
        {creator ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-500/25 dark:text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Active
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-black/[0.04] px-3 py-1 text-[11px] font-semibold text-neutral-500 ring-1 ring-inset ring-black/5">
            <LockIcon className="h-3 w-3" />
            {supporter ? 'Eligible' : 'Supporters only'}
          </span>
        )}
      </div>

      {creator ? (
        <>
          {/* Hero — headline metric on the brand's charcoal gradient */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent-700 via-accent-900 to-accent-950 p-5 text-white shadow-lg shadow-accent-950/20 sm:p-6">
            {HERO_GLOW}
            <div className="relative">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-white/60">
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
            </div>
          </div>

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
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent-700 via-accent-900 to-accent-950 p-5 text-white shadow-lg shadow-accent-950/20 sm:p-6">
            {HERO_GLOW}
            <div className="relative">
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
            </div>
          </div>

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
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent-700 via-accent-900 to-accent-950 p-5 text-white shadow-lg shadow-accent-950/20 sm:p-8">
            {HERO_GLOW}
            <div className="relative max-w-md">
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
          </div>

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
