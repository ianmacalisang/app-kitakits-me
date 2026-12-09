import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

import { CreatorEnableForm, CreatorSettingsForm, PayoutDestinationForm } from '@/components/CreatorForms'
import { CreatorHubTabs } from '@/components/CreatorHubTabs'
import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  BookmarkIcon,
  CardIcon,
  CheckIcon,
  CommentIcon,
  EyeIcon,
  HeartIcon,
  LockIcon,
  ShareIcon,
  SparklesIcon,
  StarIcon,
  TagIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
} from '@/components/icons'
import { PaywallSheet } from '@/components/PaywallSheet'
import { getCurrentUser } from '@/lib/auth'
import {
  PLATFORM_FEE_PERCENT,
  creatorAnalytics,
  creatorBillingHistory,
  creatorEarnings,
  creatorPayoutHistory,
  lockedPostCount,
  nextPayoutDate,
  payoutDestination,
  recentSubscribers,
} from '@/lib/creatorSubs'
import { formatCount } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'
import { creatorCoverUrl } from '@/lib/serialize'
import {
  PAYOUT_METHOD_LABELS,
  PAYOUT_MINIMUM_PHP,
  bankLabel,
  creatorPricePoint,
  isActiveSupporter,
  isCreator,
} from '@/lib/subscription'
import { CREATOR_HUB_TABS, type CreatorHubTab } from '@/lib/tabs'

export const metadata: Metadata = { title: 'Creator Hub' }

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

const longDate = (d: Date) =>
  d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })


const maskAccount = (n: string) => (n.length > 4 ? `•••• ${n.slice(-4)}` : n)

const STEPS = [
  {
    n: '01',
    icon: TagIcon,
    title: 'Choose your price',
    body: 'Set a monthly price for your subscription profile — you can adjust it anytime.',
    // Stacked peso coins drifting off the corner.
    decor: (
      <span aria-hidden className="pointer-events-none absolute -bottom-3 -right-3 flex items-end">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-500/[0.07] text-base font-bold text-accent-500/40 ring-1 ring-inset ring-accent-500/15">
          ₱
        </span>
        <span className="-mb-1 -ml-5 flex h-8 w-8 items-center justify-center rounded-full bg-accent-500/15 text-xs font-bold text-accent-500/60 ring-1 ring-inset ring-accent-500/25">
          ₱
        </span>
      </span>
    ),
  },
  {
    n: '02',
    icon: LockIcon,
    title: 'Publish subscriber-only posts',
    body: 'Mark posts "Subscribers only" in the composer so only paying supporters can read them.',
    // Mini post card with a lock seal.
    decor: (
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-2 -right-2 h-14 w-16 rotate-6 rounded-xl bg-accent-500/[0.07] p-2.5 ring-1 ring-inset ring-accent-500/15"
      >
        <span className="block h-1.5 w-9 rounded-full bg-accent-500/25" />
        <span className="mt-1.5 block h-1.5 w-6 rounded-full bg-accent-500/15" />
        <span className="absolute -bottom-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent-500 text-white shadow-sm">
          <LockIcon className="h-2.5 w-2.5" />
        </span>
      </span>
    ),
  },
  {
    n: '03',
    icon: WalletIcon,
    title: 'Get paid monthly',
    body: 'Earnings pay out every month, minus store and platform fees.',
    // Ascending payout bars climbing off the bottom edge.
    decor: (
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-0 right-4 flex items-end gap-1"
      >
        {[8, 14, 22, 32].map((h) => (
          <span
            key={h}
            className="w-2 rounded-t-sm bg-gradient-to-t from-accent-500/15 to-accent-500/40"
            style={{ height: h }}
          />
        ))}
      </span>
    ),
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

const PAYOUT_STATUS_STYLES: Record<string, { label: string; className: string }> = {
  paid: {
    label: 'Paid',
    className:
      'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-400',
  },
  pending: {
    label: 'Pending',
    className: 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400',
  },
  processing: {
    label: 'Processing',
    className: 'bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-400',
  },
  failed: {
    label: 'Failed',
    className: 'bg-red-500/10 text-red-700 ring-red-500/25 dark:text-red-400',
  },
  canceled: {
    label: 'Canceled',
    className: 'bg-black/[0.04] text-neutral-500 ring-black/5',
  },
}

const payoutStatusOf = (payout: { status?: string | null; paidAt?: string | null }) =>
  payout.status ?? (payout.paidAt ? 'paid' : 'pending')

// Fan subscription statuses → billing-row chip copy. Non-expired rows append
// the expiry/renewal date after the label.
const BILLING_STYLES: Record<string, { label: string; className: string }> = {
  active: {
    label: 'Renews',
    className:
      'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-400',
  },
  canceled: {
    label: 'Ends',
    className: 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400',
  },
  past_due: {
    label: 'Retry',
    className: 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400',
  },
  expired: {
    label: 'Ended',
    className: 'bg-black/[0.04] text-neutral-500 ring-black/5',
  },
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
  <div className="bleed-x relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent-600 via-accent-900 to-accent-950 p-5 text-white shadow-xl shadow-accent-950/25 ring-1 ring-inset ring-white/10 sm:p-6">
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

const KpiTile = ({
  icon: Icon,
  label,
  value,
  sub,
  className,
}: {
  icon: typeof UsersIcon
  label: string
  value: string
  sub?: string
  className?: string
}) => (
  <div
    className={`glass rounded-2xl p-4 shadow-sm transition-transform duration-300 hover:-translate-y-0.5 ${className ?? ''}`}
  >
    <div className="flex items-center justify-between gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-accent-500/15 to-accent-500/5 text-accent-600 ring-1 ring-inset ring-accent-500/15 dark:text-accent-400">
        <Icon className="h-4 w-4" />
      </span>
      {sub && (
        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-500/25 dark:text-emerald-400">
          {sub}
        </span>
      )}
    </div>
    <p className="mt-3 truncate text-xl font-bold tracking-tight tabular-nums text-neutral-900">
      {value}
    </p>
    <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-neutral-500">
      {label}
    </p>
  </div>
)

const ChecklistRow = ({ ok, label }: { ok: boolean; label: string }) => (
  <li className="flex items-center gap-2.5 text-sm">
    <span
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ${
        ok
          ? 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/25 dark:text-emerald-400'
          : 'bg-black/[0.04] text-neutral-400 ring-black/5'
      }`}
    >
      <CheckIcon className="h-3 w-3" />
    </span>
    <span className={ok ? 'text-neutral-700' : 'text-neutral-500'}>{label}</span>
  </li>
)

const GrowthChart = ({ data, labels }: { data: number[]; labels: string[] }) => {
  const max = Math.max(...data, 1)
  const total = data.reduce((a, b) => a + b, 0)
  return (
    <div className="glass bleed-x rounded-3xl p-5">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-neutral-800">Subscriber growth</p>
          <p className="mt-0.5 text-xs text-neutral-500">New subscribers per week</p>
        </div>
        <p className="text-sm font-semibold tabular-nums text-neutral-900">
          {formatCount(total)} <span className="text-xs font-normal text-neutral-500">in 12 weeks</span>
        </p>
      </div>
      <div className="mt-4 flex h-28 items-end gap-1.5">
        {data.map((count, i) => (
          <div key={labels[i]} className="group relative flex h-full flex-1 flex-col justify-end">
            <div
              className="w-full rounded-t-md bg-gradient-to-t from-accent-500/15 via-accent-500/30 to-accent-500/50 transition-all duration-300 group-hover:from-accent-500/30 group-hover:via-accent-500/45 group-hover:to-accent-500/70 group-active:from-accent-500/30 group-active:via-accent-500/45 group-active:to-accent-500/70"
              style={{ height: `${Math.max((count / max) * 100, 3)}%` }}
            />
            <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-neutral-900 px-1.5 py-0.5 text-[10px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-active:opacity-100 dark:bg-white dark:text-neutral-900">
              {formatCount(count)} · {labels[i]}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[10px] font-medium text-neutral-400">
        <span>{labels[0]}</span>
        <span>{labels[Math.floor(labels.length / 2)]}</span>
        <span>{labels[labels.length - 1]}</span>
      </div>
    </div>
  )
}

const Steps = () => (
  <ol className="grid gap-3 sm:grid-cols-3">
    {STEPS.map(({ n, icon: Icon, title, body, decor }) => (
      <li key={n} className="glass bleed-x relative overflow-hidden rounded-2xl p-4">
        {decor}
        <div className="relative flex items-center justify-between">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-accent-500/15 to-accent-500/5 text-accent-600 ring-1 ring-inset ring-accent-500/15 dark:text-accent-400">
            <Icon className="h-4 w-4" />
          </span>
          <span className="text-[11px] font-bold tracking-widest text-accent-500">{n}</span>
        </div>
        <p className="relative mt-2.5 text-sm font-semibold text-neutral-800">{title}</p>
        <p className="relative mt-1 text-xs leading-relaxed text-neutral-500">{body}</p>
      </li>
    ))}
  </ol>
)

interface ChecklistStep {
  title: string
  body: string
  done: boolean
  href?: string
  action?: string
}

// Guided setup for new creators — each step reflects live account state so
// the checklist doubles as a progress tracker, not just documentation.
const SetupChecklist = ({ steps }: { steps: ChecklistStep[] }) => {
  const done = steps.filter((s) => s.done).length
  const complete = done === steps.length
  return (
    <div className="glass bleed-x rounded-3xl p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-neutral-800">
            {complete ? 'You\u2019re all set' : 'Finish your creator setup'}
          </p>
          <p className="mt-0.5 text-xs text-neutral-500">
            {done} of {steps.length} requirements complete
          </p>
        </div>
        <span className="text-sm font-bold tabular-nums text-accent-600">
          {Math.round((done / steps.length) * 100)}%
        </span>
      </div>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
        <div
          className={`h-full rounded-full transition-all ${
            complete ? 'bg-emerald-500' : 'bg-accent-500'
          }`}
          style={{ width: `${(done / steps.length) * 100}%` }}
        />
      </div>

      <ol className="mt-4 flex flex-col gap-3">
        {steps.map((step, i) => (
          <li key={step.title} className="flex items-start gap-3">
            <span
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-1 ring-inset ${
                step.done
                  ? 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/25 dark:text-emerald-400'
                  : 'bg-black/[0.04] text-neutral-400 ring-black/5'
              }`}
            >
              {step.done ? <CheckIcon className="h-3 w-3" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={`text-sm font-medium ${
                  step.done ? 'text-neutral-500' : 'text-neutral-800'
                }`}
              >
                {step.title}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-neutral-500">{step.body}</p>
            </div>
            {!step.done && step.href && (
              <Link
                href={step.href}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-500/10 px-3 py-1.5 text-xs font-semibold text-accent-700 ring-1 ring-inset ring-accent-500/20 transition hover:bg-accent-500/20 dark:text-accent-300"
              >
                {step.action ?? 'Go'}
                <ArrowUpRightIcon className="h-3 w-3" />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

export default async function CreatorHubPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  // ?tab= persists the selected dashboard tab across refreshes.
  const { tab: rawTab } = await searchParams
  const initialTab: CreatorHubTab | undefined = (
    CREATOR_HUB_TABS as readonly string[]
  ).includes(rawTab ?? '')
    ? (rawTab as CreatorHubTab)
    : undefined

  const payload = await getPayloadClient()
  const fullUser = await payload.findByID({
    collection: 'users',
    id: user.id,
    // depth 1 so creator.coverImage resolves to a media object for the URL.
    depth: 1,
    user,
    overrideAccess: false,
  })

  const creator = isCreator(fullUser)
  const supporter = isActiveSupporter(fullUser)
  const pricePoint = creatorPricePoint(fullUser)

  const [earnings, payouts, subscribers, lockedCount, analytics, billing] = creator
    ? await Promise.all([
        creatorEarnings(payload, user.id),
        creatorPayoutHistory(payload, user.id),
        recentSubscribers(payload, user.id),
        lockedPostCount(payload, user.id),
        creatorAnalytics(payload, user.id),
        creatorBillingHistory(payload, user.id),
      ])
    : [null, [], [], 0, null, []]

  const destination = creator ? payoutDestination(fullUser) : null
  const payoutDate = nextPayoutDate()
  const accrued = analytics ? analytics.pendingPayout + earnings!.netMonthly : 0
  const meetsMinimum = accrued >= PAYOUT_MINIMUM_PHP

  const hasPitch = Boolean(fullUser.creator?.pitch?.trim())
  const setupSteps: ChecklistStep[] = [
    {
      title: 'Choose your monthly price',
      body: `You're charging ${peso(pricePoint)}/month — existing subscribers keep their original price if you change it.`,
      done: true,
    },
    {
      title: 'Write your supporter pitch',
      body: 'A short line on what subscribers get — it shows on your locked posts and profile.',
      done: hasPitch,
      href: '/creator-hub?tab=settings',
      action: 'Write pitch',
    },
    {
      title: 'Add your payout destination',
      body: 'Structured account details for automatic monthly payouts via GCash, Maya, or bank transfer.',
      done: Boolean(destination?.isComplete),
      href: '/creator-hub?tab=payouts',
      action: 'Set up',
    },
    {
      title: 'Publish a subscriber-only post',
      body: 'Mark a post "Subscribers only" in the composer\u2019s audience picker so fans have a reason to subscribe.',
      done: lockedCount > 0,
      href: '/home',
      action: 'New post',
    },
    {
      title: `Reach the ${peso(PAYOUT_MINIMUM_PHP)} payout minimum`,
      body: `Balances under ${peso(PAYOUT_MINIMUM_PHP)} roll into the next month — you\u2019re at ${peso(accrued)}.`,
      done: meetsMinimum,
    },
  ]
  const setupComplete = setupSteps.every((s) => s.done)

  return (
    <div className="flex flex-col gap-5">
      {creator ? (
        <>
          {/* Dashboard header */}
          <div className="flex items-center justify-between gap-3 px-1">
            <div>
              <h1 className="text-xl font-bold">Creator Hub</h1>
              <p className="mt-0.5 text-sm text-neutral-500">
                Your subscription business at a glance.
              </p>
            </div>
            <Link
              href={`/profile/${fullUser.username}`}
              className="glass inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold text-neutral-700 transition hover:bg-black/[0.04]"
            >
              {`@${fullUser.username}`}
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Hero — headline metric on the brand's charcoal gradient */}
          <HeroCard>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-white/60">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                Monthly recurring revenue
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/80 ring-1 ring-inset ring-white/20">
                <WalletIcon className="h-3 w-3" />
                Next payout ~{shortDate(payoutDate.toISOString())}
              </span>
            </div>
            <p className="mt-5 text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
              {peso(earnings!.netMonthly)}
            </p>
            <p className="mt-1 text-sm text-white/60">
              Est. monthly payout · {peso(earnings!.grossMonthly)} gross −{' '}
              {PLATFORM_FEE_PERCENT}% platform fee
            </p>
            <p className="mt-4 border-t border-white/10 pt-4 text-sm text-white/70">
              {peso(pricePoint)}/month plan · {earnings!.activeSubscribers}{' '}
              {earnings!.activeSubscribers === 1 ? 'subscriber' : 'subscribers'}
              {analytics!.lifetimePaid > 0 &&
                ` · ${peso(analytics!.lifetimePaid)} paid out all-time`}
            </p>
          </HeroCard>

          {/* Setup checklist — step-by-step guide through the creator
              requirements; hides once everything is done. */}
          {!setupComplete && (
            <section>
              <SectionLabel>Getting set up</SectionLabel>
              <SetupChecklist steps={setupSteps} />
            </section>
          )}

          <CreatorHubTabs
            initialTab={initialTab}
            overview={
              <>
                {/* KPI tiles — horizontal snap-scroll strip on mobile, grid
                    from sm up. bleed-x + px-3 runs the strip edge-to-edge
                    while the first/last tile aligns with the page gutter. */}
                <div className="bleed-x no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
                  <KpiTile
                    icon={UsersIcon}
                    label="Subscribers"
                    value={formatCount(earnings!.activeSubscribers)}
                    sub={
                      analytics!.newSubscribers30d > 0
                        ? `+${formatCount(analytics!.newSubscribers30d)} · 30d`
                        : undefined
                    }
                    className="w-40 shrink-0 snap-start sm:w-auto"
                  />
                  <KpiTile
                    icon={TrendingUpIcon}
                    label="Net MRR"
                    value={peso(earnings!.netMonthly)}
                    className="w-40 shrink-0 snap-start sm:w-auto"
                  />
                  <KpiTile
                    icon={WalletIcon}
                    label="Lifetime paid"
                    value={peso(analytics!.lifetimePaid)}
                    className="w-40 shrink-0 snap-start sm:w-auto"
                  />
                  <KpiTile
                    icon={LockIcon}
                    label="Locked posts"
                    value={formatCount(lockedCount)}
                    className="w-40 shrink-0 snap-start sm:w-auto"
                  />
                  <KpiTile
                    icon={UsersIcon}
                    label="Followers"
                    value={formatCount(analytics!.audience.followers)}
                    className="w-40 shrink-0 snap-start sm:w-auto"
                  />
                  <KpiTile
                    icon={EyeIcon}
                    label="Profile views"
                    value={formatCount(analytics!.audience.profileViews)}
                    className="w-40 shrink-0 snap-start sm:w-auto"
                  />
                </div>

                {/* Growth chart + engagement */}
                <section>
                  <SectionLabel>Analytics</SectionLabel>
                  <div className="grid gap-3">
                    <GrowthChart
                      data={analytics!.weeklyNewSubs}
                      labels={analytics!.weeklyLabels}
                    />
                    <div className="bleed-x no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
                      {[
                        {
                          icon: HeartIcon,
                          label: 'Likes',
                          value: formatCount(analytics!.engagement.likes),
                          chip: 'bg-rose-500/10 text-rose-600 ring-rose-500/20 dark:text-rose-400',
                        },
                        {
                          icon: CommentIcon,
                          label: 'Comments',
                          value: formatCount(analytics!.engagement.comments),
                          chip: 'bg-sky-500/10 text-sky-600 ring-sky-500/20 dark:text-sky-400',
                        },
                        {
                          icon: BookmarkIcon,
                          label: 'Saves',
                          value: formatCount(analytics!.engagement.saves),
                          chip: 'bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400',
                        },
                        {
                          icon: ShareIcon,
                          label: 'Shares',
                          value: formatCount(analytics!.engagement.shares),
                          chip: 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400',
                        },
                        {
                          icon: TrendingUpIcon,
                          label: 'New · 30 days',
                          value: `+${formatCount(analytics!.newSubscribers30d)}`,
                          chip: 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400',
                          valueClass: 'text-emerald-700 dark:text-emerald-400',
                        },
                        {
                          icon: ArrowDownRightIcon,
                          label: 'Churned · 30 days',
                          value: formatCount(analytics!.churned30d),
                          chip: 'bg-red-500/10 text-red-500 ring-red-500/20 dark:text-red-400',
                        },
                      ].map(({ icon: Icon, label, value, chip, valueClass }) => (
                        <div
                          key={label}
                          className="glass w-36 shrink-0 snap-start rounded-2xl p-4 shadow-sm transition-transform duration-300 hover:-translate-y-0.5 sm:w-auto"
                        >
                          <span className="flex items-center gap-2 text-xs font-medium text-neutral-500">
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${chip}`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            {label}
                          </span>
                          <p
                            className={`mt-2.5 text-xl font-bold tracking-tight tabular-nums ${valueClass ?? 'text-neutral-900'}`}
                          >
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                {subscribers.length > 0 && (
                  <section>
                    <SectionLabel>Recent subscribers</SectionLabel>
                    <div className="glass bleed-x divide-y divide-black/5 overflow-hidden rounded-3xl">
                      {subscribers.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent-500/15 to-accent-500/5 text-xs font-bold text-accent-600 ring-1 ring-inset ring-accent-500/15 dark:text-accent-400">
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
                            {sub.status === 'active' ? 'Renews' : 'Ends'}{' '}
                            {shortDate(sub.expiresAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            }
            payouts={
              <>
                {/* Payout status — readiness checklist for automatic payouts */}
                <section>
                  <SectionLabel>Payout status</SectionLabel>
                  <div className="glass bleed-x rounded-3xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-500/15 to-accent-500/5 text-accent-600 ring-1 ring-inset ring-accent-500/15 dark:text-accent-400">
                          <WalletIcon className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-neutral-800">
                            {longDate(payoutDate)} payout
                          </p>
                          <p className="text-xs text-neutral-500">
                            {analytics!.pendingPayout > 0
                              ? `${peso(analytics!.pendingPayout)} in transit · ${peso(earnings!.netMonthly)}/mo accruing`
                              : `${peso(earnings!.netMonthly)}/mo accruing`}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${
                          destination?.isComplete
                            ? 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-400'
                            : 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400'
                        }`}
                      >
                        {destination?.isComplete ? 'Auto-pay ready' : 'Setup needed'}
                      </span>
                    </div>

                    <div className="mt-4 border-t border-black/5 pt-4">
                      <p className="text-xs font-medium text-neutral-500">Destination</p>
                      {destination?.isComplete ? (
                        <p className="mt-1 text-sm font-medium text-neutral-800">
                          {PAYOUT_METHOD_LABELS[destination.method]} ·{' '}
                          {maskAccount(destination.accountNumber)}
                          {destination.bankName && ` · ${bankLabel(destination.bankName)}`}
                          {' · '}
                          <span className="text-neutral-500">{destination.accountName}</span>
                        </p>
                      ) : (
                        <p className="mt-1 text-sm text-neutral-500">
                          No destination on file — add one below to receive payouts.
                        </p>
                      )}

                      <ul className="mt-3 flex flex-col gap-2">
                        <ChecklistRow
                          ok={Boolean(destination?.isComplete)}
                          label="Payout destination saved"
                        />
                        <ChecklistRow
                          ok={meetsMinimum}
                          label={`Balance above ${peso(PAYOUT_MINIMUM_PHP)} minimum`}
                        />
                      </ul>
                    </div>
                  </div>
                </section>

                <section>
                  <SectionLabel>Payout destination</SectionLabel>
                  <PayoutDestinationForm
                    initialMethod={fullUser.creator?.payoutMethod ?? 'gcash'}
                    initialAccountName={fullUser.creator?.payoutAccountName ?? ''}
                    initialAccountNumber={fullUser.creator?.payoutAccountNumber ?? ''}
                    initialBankName={fullUser.creator?.payoutBankName ?? null}
                    initiallyComplete={Boolean(destination?.isComplete)}
                  />
                </section>
              </>
            }
            billing={
              <>
                <section>
                  <SectionLabel>Subscriber billings</SectionLabel>
                  {billing.length > 0 ? (
                    <div className="glass bleed-x divide-y divide-black/5 overflow-hidden rounded-3xl">
                      {billing.map((row) => (
                        <div
                          key={row.id}
                          className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent-500/15 to-accent-500/5 text-xs font-bold text-accent-600 ring-1 ring-inset ring-accent-500/15 dark:text-accent-400">
                            {(row.name || row.username || '?').charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0 flex-1">
                            <Link
                              href={`/profile/${row.username}`}
                              className="block truncate text-sm font-medium text-neutral-800 hover:underline"
                            >
                              {row.name || `@${row.username}`}
                            </Link>
                            <span className="block truncate text-xs text-neutral-500">
                              Since {shortDate(row.since)}
                              {row.source === 'manual' ? ' · manual' : ''}
                            </span>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${
                                BILLING_STYLES[row.status]?.className ??
                                BILLING_STYLES.expired.className
                              }`}
                            >
                              {BILLING_STYLES[row.status]?.label ?? row.status}
                              {row.status !== 'expired' && ` · ${shortDate(row.expiresAt)}`}
                            </span>
                            <span className="text-sm font-semibold tabular-nums text-neutral-900">
                              {peso(row.pricePoint)}/mo
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="glass bleed-x rounded-3xl p-5 text-sm text-neutral-500">
                      No subscriber billings yet — rows appear here as fans subscribe.
                    </div>
                  )}
                </section>

                {payouts.length > 0 && (
                  <section>
                    <SectionLabel>Payout history</SectionLabel>
                    <div className="glass bleed-x divide-y divide-black/5 overflow-hidden rounded-3xl">
                      {payouts.map((payout) => {
                        const status = payoutStatusOf(payout)
                        const style =
                          PAYOUT_STATUS_STYLES[status] ?? PAYOUT_STATUS_STYLES.pending
                        return (
                          <div
                            key={payout.id}
                            className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-neutral-800">
                                {shortDate(payout.periodStart)} – {shortDate(payout.periodEnd)}
                              </p>
                              <p className="mt-0.5 text-xs text-neutral-500">
                                {PAYOUT_METHOD_LABELS[payout.method]}
                                {payout.paidAt ? ` · Paid ${shortDate(payout.paidAt)}` : ''}
                                {payout.reference ? ` · Ref ${payout.reference}` : ''}
                              </p>
                            </div>
                            <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2.5">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${style.className}`}
                              >
                                {style.label}
                              </span>
                              <span className="text-sm font-semibold tabular-nums text-neutral-900">
                                {peso(payout.amount)}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                )}
              </>
            }
            settings={
              <>
                <section>
                  <SectionLabel>Your plan</SectionLabel>
                  <div className="glass bleed-x divide-y divide-black/5 overflow-hidden rounded-3xl">
                    <DetailRow
                      label="Price per subscriber"
                      value={`${peso(pricePoint)}/month`}
                    />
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
                    Mark posts &ldquo;Subscribers only&rdquo; in the composer&apos;s audience
                    picker. Payouts are sent monthly via GCash or bank after store fees and
                    the platform share.
                  </p>
                </section>

                <section>
                  <SectionLabel>Subscription settings</SectionLabel>
                  <CreatorSettingsForm
                    initialPricePoint={pricePoint}
                    initialPitch={fullUser.creator?.pitch ?? ''}
                    initialCoverUrl={creatorCoverUrl(fullUser)}
                  />
                </section>
              </>
            }
          />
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
              <div
                key={title}
                className="glass bleed-x rounded-2xl p-4 shadow-sm transition-transform duration-300 hover:-translate-y-0.5"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-accent-500/15 to-accent-500/5 text-accent-600 ring-1 ring-inset ring-accent-500/15 dark:text-accent-400">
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
