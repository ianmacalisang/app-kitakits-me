import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

import { Avatar } from '@/components/Avatar'
import { BillingList } from '@/components/creator-hub/BillingList'
import { CreatorProfileMock } from '@/components/creator-hub/CreatorProfileMock'
import { DismissibleSetup } from '@/components/creator-hub/DismissibleSetup'
import { GrowthChart } from '@/components/creator-hub/GrowthChart'
import { EarningsCalculator } from '@/components/creator-hub/EarningsCalculator'
import { SectionNav } from '@/components/creator-hub/SectionNav'
import { StickySubscribeCta } from '@/components/creator-hub/StickySubscribeCta'
import {
  CreatorEnableForm,
  CreatorSettingsForm,
  DisableCreatorButton,
  PayoutDestinationForm,
} from '@/components/CreatorForms'
import { CreatorHubTabs } from '@/components/CreatorHubTabs'
import { CreatorMark } from '@/components/CreatorMark'
import {
  ArrowUpRightIcon,
  CheckIcon,
  ChevronRightIcon,
  ComposeIcon,
  EyeIcon,
  HeartIcon,
  ImageIcon,
  LockIcon,
  MedalIcon,
  SparklesIcon,
  StarIcon,
  TagIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
  ZapIcon,
} from '@/components/icons'
import { PaywallSheet } from '@/components/PaywallSheet'
import { ShareProfileButton } from '@/components/ShareProfileButton'
import { getCurrentUser } from '@/lib/auth'
import {
  PLATFORM_FEE_PERCENT,
  creatorAnalytics,
  creatorAudience,
  creatorBillingHistory,
  creatorEngagement,
  creatorEarnings,
  creatorPayoutHistory,
  creatorProgramStats,
  lockedPostActivity,
  lockedPostCount,
  nextPayoutDate,
  payoutDestination,
  recentSubscribers,
} from '@/lib/creatorSubs'
import { formatCount } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'
import { avatarUrl, coverUrl, creatorCoverUrl } from '@/lib/serialize'
import {
  CREATOR_PRICE_POINTS,
  CREATOR_SETUP_DISMISSED_COOKIE,
  PAYOUT_METHOD_LABELS,
  PAYOUT_MINIMUM_PHP,
  bankLabel,
  creatorPricePoint,
  isActiveSupporter,
  isCreator,
  tierOf,
} from '@/lib/subscription'
import { CREATOR_HUB_TABS, type CreatorHubTab } from '@/lib/tabs'

import { Faq } from '../../platform/shared'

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

const DAY_MS = 86_400_000
const daysUntil = (d: Date) => Math.max(0, Math.ceil((d.getTime() - Date.now()) / DAY_MS))
const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / DAY_MS)

// Rates read better with one decimal below 10% ("2.4%"), whole above ("38%").
const pct = (n: number) => `${n < 10 && n > 0 ? n.toFixed(1) : Math.round(n)}%`

const STEPS = [
  {
    n: '01',
    icon: TagIcon,
    title: 'Piliin ang presyo mo',
    body: 'Mag-set ng monthly price para sa subscribers mo — puwede mong palitan anytime.',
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
    title: 'Mag-post para sa subscribers',
    body: 'I-mark ang post na "Subscribers only" sa composer — sila lang ang makakabasa.',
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
    title: 'Kumita buwan-buwan',
    body: 'Monthly ang payout via GCash, Maya, o bank, matapos ang store at platform fees.',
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

const VALUE_PROPS = [
  {
    icon: TagIcon,
    title: 'Ikaw ang may hawak ng presyo',
    body: `${CREATOR_PRICE_POINTS.map((p) => `₱${p}`).join(', ')} kada buwan — ikaw ang pipili, at puwedeng palitan anytime.`,
  },
  {
    icon: LockIcon,
    title: 'Subscriber-only na kwento',
    body: 'Isang toggle lang para gawing exclusive ang post para sa pinaka-loyal mong fans.',
  },
  {
    icon: WalletIcon,
    title: `${100 - PLATFORM_FEE_PERCENT}% ng kita, sa’yo`,
    body: `${PLATFORM_FEE_PERCENT}% lang ang platform fee. Monthly payout via GCash, Maya, o bank transfer.`,
  },
  {
    icon: TrendingUpIcon,
    title: 'Creator Hub analytics',
    body: 'Subscribers, growth, engagement, at payouts — lahat nasa isang dashboard.',
  },
]

const UPSELL_FAQS = [
  {
    q: 'Bakit kailangan ng Suki o Alamat para maging creator?',
    a: 'Ang supporter subscription ang nagpapatakbo ng servers at nag-u-unlock ng Kitakits Creators program. Kasama na rin dito ang supporter badge at early access sa bagong features.',
  },
  {
    q: 'Saan ako makakabili, at puwede ba akong mag-cancel?',
    a: 'Sa loob ng Kitakits app sa iOS o Android, through the App Store o Google Play. Doon din puwedeng i-cancel anytime — tuloy ang perks hanggang matapos ang billing period.',
  },
  {
    q: 'Paano at kailan ako mababayaran?',
    a: `Matapos ang app store fees, ${100 - PLATFORM_FEE_PERCENT}% ay sa’yo at ${PLATFORM_FEE_PERCENT}% ang platform fee. Monthly ang payout via GCash, Maya, o bank transfer once umabot ng ₱${PAYOUT_MINIMUM_PHP} — kung kulang pa, iro-roll over sa susunod na buwan.`,
  },
  {
    q: 'Kailangan ko ba ng maraming followers?',
    a: 'Hindi. Kahit ilang loyal na fans lang, puwede ka nang magsimula — mas maaga, mas maaga ring nabubuo ang community mo.',
  },
  {
    q: 'Puwede ko bang palitan ang presyo ko?',
    a: 'Oo, anytime sa Creator Hub settings. Ang existing subscribers ay mananatili sa presyong sinalihan nila.',
  },
]

const SUPPORTER_SECTIONS = [
  { id: 'plan', label: 'Plan mo' },
  { id: 'audience', label: 'Audience' },
  { id: 'calculator', label: 'Kita' },
  { id: 'how', label: 'Paano' },
  { id: 'enable', label: 'I-enable' },
  { id: 'faq', label: 'FAQ' },
]

const AFTER_ENABLE = [
  {
    icon: WalletIcon,
    title: 'I-set ang payout destination',
    body: 'GCash, Maya, o bank — dito namin ipapadala ang monthly payout mo.',
  },
  {
    icon: ImageIcon,
    title: 'Pitch at cover ng creator card',
    body: 'Ito ang makikita ng non-subscribers sa locked posts at profile mo.',
  },
  {
    icon: LockIcon,
    title: 'Unang subscriber-only post',
    body: 'Piliin ang "Subscribers only" sa audience picker ng composer.',
  },
  {
    icon: MedalIcon,
    title: 'Creator badge, automatic',
    body: 'Lalabas ang creator mark sa pangalan mo para makilala ka ng fans.',
  },
]

const SUPPORTER_FAQS = [
  {
    q: 'May dagdag bayad ba para i-enable ang Creator Mode?',
    a: 'Wala. Kasama na sa Suki o Alamat plan mo — kikita ka lang, hindi magbabayad ng extra.',
  },
  {
    q: 'Ano ang mangyayari kapag nag-expire ang supporter plan ko?',
    a: 'Kailangan ng active na Suki o Alamat para gumana ang Creator Mode, kaya mapo-pause ang creator tools hanggang mag-renew ka. I-renew lang sa App Store o Google Play para bumalik.',
  },
  {
    q: 'Puwede ko bang i-disable ang Creator Mode mamaya?',
    a: 'Oo, anytime sa Settings tab ng Creator Hub. Mananatiling locked para sa subscribers ang subscriber-only posts mo.',
  },
  {
    q: 'Kailan at paano ako mababayaran?',
    a: `Monthly ang payout via GCash, Maya, o bank transfer. Matapos ang app store fees, ${100 - PLATFORM_FEE_PERCENT}% ay sa’yo. Kapag kulang pa sa ₱${PAYOUT_MINIMUM_PHP}, iro-roll over sa susunod na buwan.`,
  },
  {
    q: 'Anong klase ng posts ang bagay para sa subscribers?',
    a: 'Behind-the-scenes, early access sa content mo, personal na kwento, tips, o anumang hindi mo pino-post sa public. Mas consistent, mas tumatagal ang subscribers.',
  },
  {
    q: 'Puwede ko bang palitan ang presyo?',
    a: 'Oo, anytime. Ang bagong presyo ay para sa bagong subscribers — ang existing ay mananatili sa presyong sinalihan nila.',
  },
]

// Larger, marketing-weight section heading for the upsell — the dashboard
// keeps the compact SectionLabel.
const MarketingHeading = ({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: string
  children?: ReactNode
}) => (
  <div className="mb-3 px-1">
    <p className="text-[11px] font-semibold uppercase tracking-widest text-accent-600 dark:text-accent-400">
      {eyebrow}
    </p>
    <h2 className="mt-1 text-balance text-lg font-bold tracking-tight text-neutral-900 sm:text-xl">
      {title}
    </h2>
    {children && <p className="mt-1 text-sm leading-relaxed text-neutral-500">{children}</p>}
  </div>
)

// Social-proof floors — below these the stat is hidden so a young platform
// never advertises tiny numbers.
const PROOF_MIN_CREATORS = 10
const PROOF_MIN_SUPPORTERS = 50
const PROOF_MIN_PAID_OUT = 1000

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

const HERO_BARS = [10, 16, 13, 22, 18, 30, 25, 38, 33, 46]

// `bars` swaps the decorative growth motif for real weekly data (scaled to
// the same 46px ceiling) — the dashboard hero passes new-subs per week.
const heroDecor = (bars?: number[]) => {
  const max = bars ? Math.max(...bars, 1) : 0
  const heights = bars ? bars.map((b) => Math.max(Math.round((b / max) * 46), 4)) : HERO_BARS
  return (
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
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-1.5 rounded-t-sm ${bars && i === heights.length - 1 ? 'bg-emerald-300/50' : 'bg-white/15'}`}
          style={{ height: h }}
        />
      ))}
    </span>
  </>
  )
}

const HeroCard = ({ children, bars }: { children: ReactNode; bars?: number[] }) => (
  <div className="bleed-x relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent-600 via-accent-900 to-accent-950 p-5 text-white shadow-xl shadow-accent-950/25 ring-1 ring-inset ring-white/10 sm:p-6">
    {heroDecor(bars)}
    <div className="relative">{children}</div>
  </div>
)

interface Insight {
  tone: 'good' | 'warn' | 'info'
  title: string
  body: string
  href?: string
  action?: string
}

const INSIGHT_TONES: Record<Insight['tone'], { icon: typeof UsersIcon; chip: string }> = {
  good: {
    icon: TrendingUpIcon,
    chip: 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400',
  },
  warn: {
    icon: ZapIcon,
    chip: 'bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400',
  },
  info: {
    icon: SparklesIcon,
    chip: 'bg-sky-500/10 text-sky-600 ring-sky-500/20 dark:text-sky-400',
  },
}

// One-line insight inside a shared list card — icon, title + short body,
// optional action pill on the right.
const InsightRow = ({ tone, title, body, href, action }: Insight) => {
  const { icon: Icon, chip } = INSIGHT_TONES[tone]
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${chip}`}
      >
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-medium leading-snug text-neutral-800 sm:line-clamp-1">
          {title}
        </p>
        <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500 sm:line-clamp-1">{body}</p>
      </div>
      {href && (
        <Link
          href={href}
          className="inline-flex min-h-8 shrink-0 touch-manipulation items-center gap-1 rounded-full bg-accent-500/10 px-3 text-[11px] font-semibold text-accent-700 ring-1 ring-inset ring-accent-500/20 transition hover:bg-accent-500/20 dark:text-accent-300"
        >
          {action ?? 'Open'}
        </Link>
      )}
    </div>
  )
}

// Several figures in one card — 2×2 on mobile, a single row from sm up.
const StatStrip = ({
  stats,
}: {
  stats: { label: string; value: string; sub?: string; dot?: string }[]
}) => (
  <div
    className={`glass bleed-x grid gap-y-1 overflow-hidden rounded-2xl py-1 sm:divide-x sm:divide-black/5 dark:sm:divide-white/10 ${
      stats.length === 3 ? 'grid-cols-3 divide-x divide-black/5' : 'grid-cols-2 sm:grid-cols-4'
    }`}
  >
    {stats.map(({ label, value, sub, dot }) => (
      <div key={label} className="min-w-0 px-3 py-2.5 sm:px-4">
        <p className="flex items-center gap-1.5 truncate text-[11px] font-medium text-neutral-500">
          {dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />}
          <span className="truncate">{label}</span>
        </p>
        <p className="mt-0.5 flex min-w-0 items-baseline gap-1.5">
          <span className="truncate text-base font-bold tracking-tight tabular-nums text-neutral-900 sm:text-lg">
            {value}
          </span>
          {sub && (
            <span className="truncate text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
              {sub}
            </span>
          )}
        </p>
      </div>
    ))}
  </div>
)

const PAYOUT_SETTINGS_HREF = '/creator-hub?tab=settings#payout-destination'

const SettingsHeading = ({ title, description }: { title: string; description?: string }) => (
  <div className="mb-2 px-1">
    <h2 className="text-sm font-semibold text-neutral-800">{title}</h2>
    {description && <p className="mt-0.5 text-xs text-neutral-500">{description}</p>}
  </div>
)

const SectionLabel = ({ children }: { children: ReactNode }) => (
  <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
    {children}
  </h2>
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
// Compact: a progress bar plus one row per step; only open steps show their
// explanation.
const SetupChecklist = ({ steps }: { steps: ChecklistStep[] }) => {
  const done = steps.filter((s) => s.done).length
  const complete = done === steps.length
  return (
    <div className="glass bleed-x rounded-2xl p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-neutral-800">
          {complete ? 'You\u2019re all set' : 'Finish your creator setup'}
        </p>
        <span className="text-xs font-semibold tabular-nums text-neutral-500">
          {done}/{steps.length}
        </span>
      </div>

      <div className="mt-2 h-1 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
        <div
          className={`h-full rounded-full transition-all ${
            complete ? 'bg-emerald-500' : 'bg-accent-500'
          }`}
          style={{ width: `${(done / steps.length) * 100}%` }}
        />
      </div>

      <ol className="mt-3 flex flex-col gap-2.5">
        {steps.map((step, i) => (
          <li key={step.title} className="flex items-center gap-2.5">
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ring-1 ring-inset ${
                step.done
                  ? 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/25 dark:text-emerald-400'
                  : 'bg-black/[0.04] text-neutral-400 ring-black/5'
              }`}
            >
              {step.done ? <CheckIcon className="h-2.5 w-2.5" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={`truncate text-sm ${
                  step.done ? 'text-neutral-400 line-through decoration-neutral-300' : 'font-medium text-neutral-800'
                }`}
              >
                {step.title}
              </p>
              {!step.done && (
                <p className="truncate text-xs text-neutral-500">{step.body}</p>
              )}
            </div>
            {!step.done && step.href && (
              <Link
                href={step.href}
                className="inline-flex min-h-8 shrink-0 touch-manipulation items-center gap-1 rounded-full bg-accent-500/10 px-3 text-[11px] font-semibold text-accent-700 ring-1 ring-inset ring-accent-500/20 transition hover:bg-accent-500/20 dark:text-accent-300"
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

  const [earnings, payouts, subscribers, lockedCount, analytics, billing, lockedActivity] = creator
    ? await Promise.all([
        creatorEarnings(payload, user.id),
        creatorPayoutHistory(payload, user.id),
        recentSubscribers(payload, user.id),
        lockedPostCount(payload, user.id),
        creatorAnalytics(payload, user.id),
        creatorBillingHistory(payload, user.id),
        lockedPostActivity(payload, user.id),
      ])
    : [null, [], [], 0, null, [], null]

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
      href: PAYOUT_SETTINGS_HREF,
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
  const setupDismissed =
    (await cookies()).get(CREATOR_SETUP_DISMISSED_COOKIE)?.value === '1'

  // Creator dashboard derived figures — rates, payout countdown, insights,
  // and tab badges.
  const activeSubs = earnings?.activeSubscribers ?? 0
  const churned30d = analytics?.churned30d ?? 0
  const churnRate = activeSubs + churned30d > 0 ? (churned30d / (activeSubs + churned30d)) * 100 : 0
  const creatorFollowers = analytics?.audience.followers ?? 0
  const conversion = creatorFollowers > 0 ? (activeSubs / creatorFollowers) * 100 : 0
  const daysToPayout = daysUntil(payoutDate)
  const daysSinceLocked = lockedActivity?.lastAt ? daysSince(lockedActivity.lastAt) : null

  const insights: Insight[] = []
  if (creator && analytics && lockedActivity) {
    if (!destination?.isComplete) {
      insights.push({
        tone: 'warn',
        title: 'Add a payout destination',
        body: 'Without one, your earnings can’t be sent automatically on payout day.',
        href: PAYOUT_SETTINGS_HREF,
        action: 'Set up payouts',
      })
    }
    if (lockedActivity.last30d === 0) {
      insights.push({
        tone: 'warn',
        title:
          daysSinceLocked === null
            ? 'Publish your first subscriber-only post'
            : `No subscriber-only posts in ${daysSinceLocked} days`,
        body: 'Regular exclusive posts are what keep subscribers renewing.',
        href: '/home',
        action: 'New post',
      })
    } else {
      insights.push({
        tone: 'good',
        title: `${lockedActivity.last30d} subscriber-only ${lockedActivity.last30d === 1 ? 'post' : 'posts'} this month`,
        body:
          daysSinceLocked === 0
            ? 'You posted for subscribers today — nice consistency.'
            : `Last one ${daysSinceLocked} ${daysSinceLocked === 1 ? 'day' : 'days'} ago. Keep the rhythm going.`,
      })
    }
    if (churned30d > 0 && churnRate >= 10) {
      insights.push({
        tone: 'warn',
        title: `${pct(churnRate)} churn in the last 30 days`,
        body: `${churned30d} ${churned30d === 1 ? 'subscriber' : 'subscribers'} left. A welcome post or behind-the-scenes series can help people stay.`,
      })
    } else if (activeSubs > 0 && churned30d === 0) {
      insights.push({
        tone: 'good',
        title: 'No one left in the last 30 days',
        body: 'Every subscriber stayed — your content is landing.',
      })
    }
    if (creatorFollowers > 0) {
      insights.push({
        tone: 'info',
        title: `${pct(conversion)} of followers subscribe`,
        body: `${formatCount(activeSubs)} of ${formatCount(creatorFollowers)} followers. A public teaser of your locked posts helps convert more.`,
      })
    }
    if (!hasPitch && analytics.audience.profileViews > 0) {
      insights.push({
        tone: 'info',
        title: `${formatCount(analytics.audience.profileViews)} profile views`,
        body: 'Add a pitch so visitors know exactly what subscribing gets them.',
        href: '/creator-hub?tab=settings',
        action: 'Write pitch',
      })
    }
  }

  const billingCounts = billing.reduce<Record<string, number>>((acc, row) => {
    acc[row.status] = (acc[row.status] ?? 0) + 1
    return acc
  }, {})

  // Supporter (not yet creator) view — audience figures, plan status, and a
  // follower-based subscriber projection for the calculator.
  const supporterStats =
    !creator && supporter
      ? await Promise.all([
          creatorAudience(payload, user.id),
          creatorEngagement(payload, user.id),
          payload.count({
            collection: 'posts',
            where: { author: { equals: user.id } },
            overrideAccess: true,
          }),
        ]).then(([audience, engagement, posts]) => ({
          followers: audience.followers,
          profileViews: audience.profileViews,
          posts: posts.totalDocs,
          reactions: engagement.likes + engagement.comments,
        }))
      : null
  const tier = tierOf(fullUser)
  const tierName = tier === 'alamat' ? 'Alamat' : 'Suki'
  const subExpiresAt = fullUser.subscription?.expiresAt
  const subUntil = subExpiresAt ? longDate(new Date(subExpiresAt)) : null
  const planStatus =
    fullUser.subscription?.status === 'canceled'
      ? {
          label: 'Naka-cancel',
          detail: subUntil ? `Active hanggang ${subUntil}` : 'Active hanggang matapos ang period',
          className: 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400',
          warn: true,
        }
      : fullUser.subscription?.status === 'past_due'
        ? {
            label: 'May problema sa bayad',
            detail: 'I-update ang payment method sa App Store o Google Play',
            className: 'bg-red-500/10 text-red-700 ring-red-500/25 dark:text-red-400',
            warn: true,
          }
        : {
            label: 'Active',
            detail: subUntil ? `Magre-renew sa ${subUntil}` : 'Auto-renew monthly',
            className:
              'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-400',
            warn: false,
          }
  const supporterPerks = [
    { label: 'Supporter badge sa profile', ok: true },
    { label: 'Early access sa bagong features', ok: true },
    { label: 'Kitakits Creators — unlocked', ok: true },
    { label: tier === 'alamat' ? 'Priority sa susunod na perks' : 'Priority perks (Alamat)', ok: tier === 'alamat' },
  ]
  const followers = supporterStats?.followers ?? 0
  const projectedSubs = followers >= 20 ? Math.round(followers * 0.05) : 10
  const projectedNet = peso(
    Math.round(projectedSubs * CREATOR_PRICE_POINTS[1] * (100 - PLATFORM_FEE_PERCENT)) / 100,
  )
  const audienceInsight =
    followers >= 20
      ? `Kung 5% lang ng ${formatCount(followers)} followers mo ang mag-subscribe sa ₱${CREATOR_PRICE_POINTS[1]}, ≈ ${projectedNet} kada buwan na ’yan.`
      : `Kahit ${projectedSubs} loyal fans lang sa ₱${CREATOR_PRICE_POINTS[1]}, ≈ ${projectedNet} kada buwan na ’yan.`

  const programStats = !creator && !supporter ? await creatorProgramStats() : null
  const proofStats = programStats
    ? [
        programStats.creators >= PROOF_MIN_CREATORS && {
          value: formatCount(programStats.creators),
          label: 'creators na kumikita',
        },
        programStats.supporters >= PROOF_MIN_SUPPORTERS && {
          value: formatCount(programStats.supporters),
          label: 'supporters ng Kitakits',
        },
        programStats.totalPaidOut >= PROOF_MIN_PAID_OUT && {
          value: peso(Math.floor(programStats.totalPaidOut)),
          label: 'naipadala na sa creators',
        },
      ].filter((s): s is { value: string; label: string } => Boolean(s))
    : []

  return (
    <div className={`flex flex-col ${creator ? 'gap-4' : 'gap-5'}`}>
      {creator ? (
        <>
          {/* Dashboard header — identity + share */}
          <div className="flex items-center justify-between gap-3 px-1">
            <Link
              href={`/profile/${fullUser.username}`}
              className="group flex min-w-0 items-center gap-2.5"
            >
              <Avatar name={fullUser.name || fullUser.username} src={avatarUrl(fullUser)} size="sm" />
              <div className="min-w-0">
                <h1 className="flex items-center gap-1.5 text-lg font-bold leading-tight">
                  Creator Hub <CreatorMark className="h-4 w-4" />
                </h1>
                <p className="truncate text-xs text-neutral-500 group-hover:underline">
                  {`@${fullUser.username}`} · {peso(pricePoint)}/mo
                </p>
              </div>
            </Link>
            <ShareProfileButton
              username={fullUser.username}
              name={fullUser.name || fullUser.username}
            />
          </div>

          {/* Hero — net MRR, real 12-week signup sparkline, key rates */}
          <HeroCard bars={analytics!.weeklyNewSubs}>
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
                Payout in {daysToPayout} {daysToPayout === 1 ? 'day' : 'days'} ·{' '}
                {shortDate(payoutDate.toISOString())}
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
              {peso(earnings!.netMonthly)}
            </p>
            <p className="mt-0.5 text-xs text-white/60">
              Est. monthly payout · {peso(earnings!.grossMonthly)} gross −{' '}
              {PLATFORM_FEE_PERCENT}% platform fee
            </p>
            <dl className="mt-4 grid max-w-md grid-cols-3 gap-2 border-t border-white/10 pt-3 sm:gap-3">
              {[
                {
                  label: 'Subscribers',
                  value: formatCount(activeSubs),
                  sub:
                    analytics!.newSubscribers30d > 0
                      ? `+${formatCount(analytics!.newSubscribers30d)} · 30d`
                      : 'No new · 30d',
                },
                {
                  label: 'Churn · 30d',
                  value: pct(churnRate),
                  sub: `${churned30d} ended`,
                },
                {
                  label: 'Lifetime paid',
                  value: peso(analytics!.lifetimePaid),
                  sub:
                    analytics!.pendingPayout > 0
                      ? `${peso(analytics!.pendingPayout)} pending`
                      : 'All settled',
                },
              ].map(({ label, value, sub }) => (
                <div key={label} className="min-w-0">
                  <dt className="truncate text-[10px] font-semibold uppercase tracking-wide text-white/50">
                    {label}
                  </dt>
                  <dd className="truncate text-sm font-bold tabular-nums sm:text-base">{value}</dd>
                  <dd className="truncate text-[11px] text-white/50">{sub}</dd>
                </div>
              ))}
            </dl>
          </HeroCard>

          {/* Setup checklist — step-by-step guide through the creator
              requirements; hides once everything is done or when the
              creator dismisses it. */}
          {!setupComplete && !setupDismissed && (
            <DismissibleSetup label="Getting set up">
              <SetupChecklist steps={setupSteps} />
            </DismissibleSetup>
          )}

          <CreatorHubTabs
            initialTab={initialTab}
            badges={{
              billing: { count: billing.length, alert: (billingCounts.past_due ?? 0) > 0 },
              settings: { alert: !hasPitch || !destination?.isComplete },
            }}
            overview={
              <>
                {insights.length > 0 && (
                  <div className="glass bleed-x divide-y divide-black/5 overflow-hidden rounded-2xl dark:divide-white/10">
                    {insights.slice(0, 3).map((insight) => (
                      <InsightRow key={insight.title} {...insight} />
                    ))}
                  </div>
                )}

                <GrowthChart
                  data={analytics!.weeklyNewSubs}
                  churned={analytics!.weeklyChurned}
                  labels={analytics!.weeklyLabels}
                />

                <section>
                  <SectionLabel>Audience</SectionLabel>
                  <StatStrip
                    stats={[
                      { label: 'Profile views', value: formatCount(analytics!.audience.profileViews) },
                      { label: 'Followers', value: formatCount(creatorFollowers) },
                      { label: 'Follower → sub', value: pct(conversion) },
                      {
                        label: 'Locked posts',
                        value: formatCount(lockedCount),
                        sub: lockedActivity!.last30d > 0 ? `+${lockedActivity!.last30d}` : undefined,
                      },
                    ]}
                  />
                </section>

                <section>
                  <SectionLabel>Engagement</SectionLabel>
                  <StatStrip
                    stats={[
                      { label: 'Likes', value: formatCount(analytics!.engagement.likes) },
                      { label: 'Comments', value: formatCount(analytics!.engagement.comments) },
                      { label: 'Saves', value: formatCount(analytics!.engagement.saves) },
                      { label: 'Shares', value: formatCount(analytics!.engagement.shares) },
                    ]}
                  />
                </section>

                {subscribers.length > 0 && (
                  <section>
                    <div className="mb-2 flex items-center justify-between px-1">
                      <h2 className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                        Recent subscribers
                      </h2>
                      <Link
                        href="/creator-hub?tab=billing"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-accent-600 hover:underline dark:text-accent-400"
                      >
                        View all
                        <ChevronRightIcon className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                    <div className="glass bleed-x divide-y divide-black/5 overflow-hidden rounded-3xl">
                      {subscribers.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-black/[0.02] sm:px-5 dark:hover:bg-white/[0.03]"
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
                  <div className="glass bleed-x rounded-2xl p-4 sm:p-5">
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
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-medium text-neutral-500">Destination</p>
                        <Link
                          href={PAYOUT_SETTINGS_HREF}
                          className="inline-flex min-h-8 items-center gap-1 rounded-full px-2 text-xs font-semibold text-accent-600 hover:underline dark:text-accent-400"
                        >
                          {destination?.isComplete ? 'Edit' : 'Add in Settings'}
                          <ChevronRightIcon className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                      {destination?.isComplete ? (
                        <p className="text-sm font-medium text-neutral-800">
                          {PAYOUT_METHOD_LABELS[destination.method]} ·{' '}
                          {maskAccount(destination.accountNumber)}
                          {destination.bankName && ` · ${bankLabel(destination.bankName)}`}
                          {' · '}
                          <span className="text-neutral-500">{destination.accountName}</span>
                        </p>
                      ) : (
                        <p className="text-sm text-neutral-500">
                          No destination on file yet — payouts can&rsquo;t be sent until you add one.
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

                      {/* Progress toward the payout minimum */}
                      <div className="mt-4">
                        <div className="flex justify-between text-[11px] font-medium text-neutral-500">
                          <span>{peso(accrued)} accrued</span>
                          <span>{peso(PAYOUT_MINIMUM_PHP)} minimum</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
                          <div
                            className={`h-full rounded-full ${meetsMinimum ? 'bg-emerald-500' : 'bg-accent-500'}`}
                            style={{ width: `${Math.min((accrued / PAYOUT_MINIMUM_PHP) * 100, 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <StatStrip
                  stats={[
                    { label: 'Lifetime paid', value: peso(analytics!.lifetimePaid) },
                    { label: 'In transit', value: peso(analytics!.pendingPayout) },
                    { label: 'Payouts', value: formatCount(payouts.length) },
                  ]}
                />

                <section>
                  <SectionLabel>Payout history</SectionLabel>
                  {payouts.length > 0 ? (
                    <div className="glass bleed-x divide-y divide-black/5 overflow-hidden rounded-3xl">
                      {payouts.map((payout) => {
                        const status = payoutStatusOf(payout)
                        const style =
                          PAYOUT_STATUS_STYLES[status] ?? PAYOUT_STATUS_STYLES.pending
                        return (
                          <div
                            key={payout.id}
                            className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-black/[0.02] sm:px-5 dark:hover:bg-white/[0.03]"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-neutral-800">
                                {shortDate(payout.periodStart)} – {shortDate(payout.periodEnd)}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-neutral-500">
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
                  ) : (
                    <div className="glass bleed-x rounded-3xl p-5 text-sm text-neutral-500">
                      No payouts yet — your first one runs on {longDate(payoutDate)} once you
                      pass the {peso(PAYOUT_MINIMUM_PHP)} minimum.
                    </div>
                  )}
                </section>

              </>
            }
            billing={
              <>
                <StatStrip
                  stats={[
                    { label: 'Active', value: formatCount(billingCounts.active ?? 0), dot: 'bg-emerald-500' },
                    { label: 'Ending', value: formatCount(billingCounts.canceled ?? 0), dot: 'bg-amber-500' },
                    { label: 'Past due', value: formatCount(billingCounts.past_due ?? 0), dot: 'bg-red-500' },
                    { label: 'Ended', value: formatCount(billingCounts.expired ?? 0), dot: 'bg-neutral-400' },
                  ]}
                />
                {(billingCounts.past_due ?? 0) > 0 && (
                  <p className="bleed-x rounded-2xl bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-800 ring-1 ring-inset ring-amber-500/20 dark:text-amber-300">
                    {billingCounts.past_due} {billingCounts.past_due === 1 ? 'subscriber has' : 'subscribers have'}{' '}
                    a failed payment. The store retries automatically — access continues during
                    the retry window.
                  </p>
                )}

                <section>
                  <SectionLabel>Subscriber billings</SectionLabel>
                  <BillingList rows={billing} />
                </section>
              </>
            }
            settings={
              <>
                {/* Plan at a glance */}
                <section>
                  <StatStrip
                    stats={[
                      { label: 'Price', value: `${peso(pricePoint)}/mo` },
                      { label: 'You keep', value: `${100 - PLATFORM_FEE_PERCENT}%` },
                      { label: 'Locked posts', value: formatCount(lockedCount) },
                    ]}
                  />
                  <p className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 text-xs text-neutral-500">
                    <span>
                      {PLATFORM_FEE_PERCENT}% platform fee, taken after app store fees.
                    </span>
                    <Link
                      href={`/profile/${fullUser.username}`}
                      className="inline-flex items-center gap-1 font-semibold text-accent-600 hover:underline dark:text-accent-400"
                    >
                      View public profile
                      <ArrowUpRightIcon className="h-3 w-3" />
                    </Link>
                  </p>
                </section>

                <section>
                  <SettingsHeading
                    title="Creator profile"
                    description="What fans see before they subscribe."
                  />
                  <CreatorSettingsForm
                    initialPricePoint={pricePoint}
                    initialPitch={fullUser.creator?.pitch ?? ''}
                    initialCoverUrl={creatorCoverUrl(fullUser)}
                  />
                </section>

                <section id="payout-destination" className="scroll-mt-32">
                  <SettingsHeading
                    title="Payout destination"
                    description={`Paid monthly once your balance reaches ${peso(PAYOUT_MINIMUM_PHP)}.`}
                  />
                  <PayoutDestinationForm
                    initialMethod={fullUser.creator?.payoutMethod ?? 'gcash'}
                    initialAccountName={fullUser.creator?.payoutAccountName ?? ''}
                    initialAccountNumber={fullUser.creator?.payoutAccountNumber ?? ''}
                    initialBankName={fullUser.creator?.payoutBankName ?? null}
                    initiallyComplete={Boolean(destination?.isComplete)}
                  />
                </section>

                <section>
                  <SettingsHeading title="Danger zone" />
                  <div className="glass bleed-x flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between sm:rounded-3xl sm:p-5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-neutral-800">Disable creator mode</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-neutral-500">
                        Turns off your subscription profile. Subscriber-only posts stay locked to
                        fans, and you can re-enable it while your supporter plan is active.
                      </p>
                    </div>
                    <DisableCreatorButton />
                  </div>
                </section>
              </>
            }
          />
        </>
      ) : supporter ? (
        <>
          {/* Hero — personalised preview of the viewer's future creator profile */}
          <HeroCard>
            <div className="grid items-center gap-8 pb-4 sm:grid-cols-[1.15fr_1fr] sm:py-2">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/80 ring-1 ring-inset ring-white/20">
                  <StarIcon className="h-3 w-3" fill="currentColor" stroke="none" />
                  {tierName} supporter · Creator tools unlocked
                </span>
                <h1 className="mt-4 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
                  Handa ka nang maging Kitakits Creator
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-white/70 sm:text-base">
                  Kasama na sa {tierName} plan mo ang Creator tools. Isang click na lang para
                  gawing subscription ang profile mo at kumita mula sa mga taong sumusubaybay
                  na sa&rsquo;yo.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <a
                    href="#enable"
                    className="group inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-accent-900 shadow-md transition hover:bg-white/90 active:scale-[0.98]"
                  >
                    I-enable ang Creator Mode
                    <ChevronRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </a>
                  <a
                    href="#calculator"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/15"
                  >
                    Magkano kikitain ko?
                  </a>
                </div>
                <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-white/60">
                  {['Libre i-enable', 'Puwedeng i-off anytime', `${100 - PLATFORM_FEE_PERCENT}% sa’yo`].map(
                    (item) => (
                      <li key={item} className="flex items-center gap-1.5">
                        <CheckIcon className="h-3.5 w-3.5 text-emerald-300" />
                        {item}
                      </li>
                    ),
                  )}
                </ul>
              </div>
              <div>
                <CreatorProfileMock
                  price={CREATOR_PRICE_POINTS[1]}
                  name={fullUser.name || fullUser.username}
                  handle={fullUser.username}
                  tagline="Kitakits Creator"
                  avatarSrc={avatarUrl(fullUser)}
                  coverSrc={creatorCoverUrl(fullUser) ?? coverUrl(fullUser)}
                />
                <p className="mt-7 text-center text-[11px] text-white/50">
                  Preview ng creator profile mo
                </p>
              </div>
            </div>
          </HeroCard>

          <SectionNav items={SUPPORTER_SECTIONS} />

          {/* Plan status + perks */}
          <section id="plan" className="scroll-mt-32">
            <MarketingHeading eyebrow="Supporter plan mo" title={`${tierName} — salamat sa suporta!`} />
            <div className="glass bleed-x overflow-hidden rounded-3xl">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/5 px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-500/15 to-accent-500/5 text-accent-600 ring-1 ring-inset ring-accent-500/15 dark:text-accent-400">
                    <StarIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-neutral-800">{tierName} supporter</p>
                    <p className="text-xs text-neutral-500">{planStatus.detail}</p>
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${planStatus.className}`}
                >
                  {planStatus.label}
                </span>
              </div>
              <ul className="grid gap-2.5 px-5 py-4 sm:grid-cols-2">
                {supporterPerks.map(({ label, ok }) => (
                  <ChecklistRow key={label} ok={ok} label={label} />
                ))}
              </ul>
              {planStatus.warn && (
                <p className="mx-5 mb-4 rounded-2xl bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800 ring-1 ring-inset ring-amber-500/20 dark:text-amber-300">
                  Kailangan ng active na Suki o Alamat para gumana ang Creator Mode. Kapag
                  nag-lapse ang plan mo, mapo-pause ang creator tools hanggang mag-renew ka.
                </p>
              )}
              <div className="flex items-center justify-between gap-3 border-t border-black/5 px-5 py-3.5 text-sm">
                <span className="text-neutral-500">Billing via App Store / Google Play</span>
                <Link
                  href="/settings?tab=account"
                  className="inline-flex items-center gap-1 font-medium text-accent-600 hover:underline"
                >
                  I-manage
                  <ArrowUpRightIcon className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </section>

          {/* Audience — real stats that show the viewer already has fans */}
          <section id="audience" className="scroll-mt-32">
            <MarketingHeading eyebrow="Audience mo ngayon" title="May mga sumusubaybay na sa’yo">
              {audienceInsight}
            </MarketingHeading>
            <div className="bleed-x no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
              {[
                { icon: UsersIcon, label: 'Followers', value: supporterStats!.followers },
                { icon: EyeIcon, label: 'Profile views', value: supporterStats!.profileViews },
                { icon: ComposeIcon, label: 'Posts', value: supporterStats!.posts },
                { icon: HeartIcon, label: 'Likes + comments', value: supporterStats!.reactions },
              ].map(({ icon, label, value }) => (
                <KpiTile
                  key={label}
                  icon={icon}
                  label={label}
                  value={formatCount(value)}
                  className="w-36 shrink-0 snap-start sm:w-auto"
                />
              ))}
            </div>
          </section>

          <section id="calculator" className="scroll-mt-32">
            <MarketingHeading eyebrow="Earnings calculator" title="Magkano ang puwede mong kitain?">
              Naka-set na sa tantiyang subscribers base sa followers mo — i-adjust lang.
            </MarketingHeading>
            <EarningsCalculator
              feePercent={PLATFORM_FEE_PERCENT}
              initialSubs={projectedSubs}
              ctaHref="#enable"
              ctaLabel="I-enable ang Creator Mode"
            />
          </section>

          <section id="how" className="scroll-mt-32">
            <MarketingHeading eyebrow="Paano ito gumagana" title="Tatlong hakbang lang" />
            <Steps />
            <div className="glass bleed-x mt-3 rounded-3xl p-5">
              <p className="text-sm font-semibold text-neutral-800">Pagka-enable mo, ito ang susunod</p>
              <p className="mt-0.5 text-xs text-neutral-500">
                Gagabayan ka ng setup checklist sa Creator Hub — ito ang aasahan mo.
              </p>
              <ol className="mt-4 grid gap-3 sm:grid-cols-2">
                {AFTER_ENABLE.map(({ icon: Icon, title, body }) => (
                  <li key={title} className="flex gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent-500/15 to-accent-500/5 text-accent-600 ring-1 ring-inset ring-accent-500/15 dark:text-accent-400">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-medium text-neutral-800">{title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-neutral-500">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section id="enable" className="scroll-mt-32">
            <MarketingHeading eyebrow="I-enable" title="Buksan ang subscription profile mo">
              Piliin ang presyo at isulat kung ano ang makukuha ng subscribers. Puwede mong baguhin
              lahat ng ito mamaya.
            </MarketingHeading>
            <CreatorEnableForm />
          </section>

          <section id="faq" className="scroll-mt-32">
            <MarketingHeading eyebrow="Mga tanong" title="Bago ka mag-enable" />
            <Faq items={SUPPORTER_FAQS} />
          </section>

          <div className="h-14 sm:hidden" aria-hidden="true" />
          <StickySubscribeCta targetId="enable" label="I-enable ang Creator Mode" />
        </>
      ) : (
        <>
          {/* Hero — pitch + creator profile mock */}
          <HeroCard>
            <div className="grid items-center gap-8 pb-4 sm:grid-cols-[1.15fr_1fr] sm:py-2">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/80 ring-1 ring-inset ring-white/20">
                  <CreatorMark light className="h-3.5 w-3.5" />
                  Kitakits Creators
                </span>
                <h1 className="mt-4 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
                  Kumita sa kwento mo
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-white/70 sm:text-base">
                  Gawing subscription ang profile mo. Direkta ang suporta ng fans sa&rsquo;yo —
                  walang ads na kailangang i-please, walang algorithm na kalaban.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <a
                    href="#plans"
                    className="group inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-accent-900 shadow-md transition hover:bg-white/90 active:scale-[0.98]"
                  >
                    Mag-Suki para magsimula
                    <ChevronRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </a>
                  <a
                    href="#calculator"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/15"
                  >
                    Magkano kikitain ko?
                  </a>
                </div>
                <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-white/60">
                  {[
                    `${100 - PLATFORM_FEE_PERCENT}% sa’yo`,
                    'Cancel anytime',
                    'Payout via GCash, Maya, o bank',
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-1.5">
                      <CheckIcon className="h-3.5 w-3.5 text-emerald-300" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <CreatorProfileMock price={CREATOR_PRICE_POINTS[1]} />
            </div>
          </HeroCard>

          {/* Social proof — real platform aggregates, only shown past a floor */}
          {proofStats.length > 0 && (
            <div
              className={`grid gap-3 ${proofStats.length === 1 ? '' : proofStats.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}
            >
              {proofStats.map(({ value, label }) => (
                <div key={label} className="glass bleed-x rounded-2xl p-4 text-center">
                  <p className="text-xl font-extrabold tracking-tight tabular-nums text-neutral-900 sm:text-2xl">
                    {value}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium leading-snug text-neutral-500">
                    {label}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Value props */}
          <section>
            <MarketingHeading
              eyebrow="Bakit Kitakits Creators"
              title="Lahat ng kailangan mo para kumita"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              {VALUE_PROPS.map(({ icon: Icon, title, body }) => (
                <div
                  key={title}
                  className="glass bleed-x flex gap-3.5 rounded-2xl p-4 shadow-sm transition-transform duration-300 hover:-translate-y-0.5"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent-500/15 to-accent-500/5 text-accent-600 ring-1 ring-inset ring-accent-500/15 dark:text-accent-400">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-neutral-800">{title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-500">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Earnings calculator */}
          <section id="calculator" className="scroll-mt-24">
            <MarketingHeading
              eyebrow="Earnings calculator"
              title="Magkano ang puwede mong kitain?"
            />
            <EarningsCalculator feePercent={PLATFORM_FEE_PERCENT} />
          </section>

          <section>
            <MarketingHeading eyebrow="Paano ito gumagana" title="Tatlong hakbang lang">
              Pagkatapos mong mag-Suki o Alamat, i-enable lang ang Creator Mode dito.
            </MarketingHeading>
            <Steps />
          </section>

          {/* Plans — the actual purchase */}
          <section id="plans" className="scroll-mt-24">
            <MarketingHeading
              eyebrow="Unlock Creator tools"
              title="Isang subscription, buong creator toolkit"
            >
              Kasama ang Kitakits Creators sa Suki at Alamat — plus supporter badge at early
              access sa bagong features.
            </MarketingHeading>
            <PaywallSheet viewerId={user.id} />
          </section>

          <section>
            <MarketingHeading eyebrow="Mga tanong" title="Bago ka magsimula" />
            <Faq items={UPSELL_FAQS} />
          </section>

          {/* Closing CTA */}
          <HeroCard>
            <div className="flex flex-col items-start gap-4 py-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                  Simulan na ang kwento mong may kita
                </h2>
                <p className="mt-1 text-sm text-white/70">
                  Mula ₱49/buwan. I-cancel anytime sa App Store o Google Play.
                </p>
              </div>
              <a
                href="#plans"
                className="group inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-accent-900 shadow-md transition hover:bg-white/90 active:scale-[0.98]"
              >
                Pumili ng plan
                <ChevronRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </a>
            </div>
          </HeroCard>

          {/* Spacer so the sticky CTA never covers the last card on mobile */}
          <div className="h-14 sm:hidden" aria-hidden="true" />
          <StickySubscribeCta targetId="plans" label="Mag-Suki · mula ₱49/buwan" />
        </>
      )}
    </div>
  )
}
