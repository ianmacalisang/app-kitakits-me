import Link from 'next/link'

import {
  ActivityIcon,
  ArrowUpRightIcon,
  BookmarkIcon,
  CheckIcon,
  ChevronDownIcon,
  CommentIcon,
  CompassIcon,
  HeartIcon,
  HomeIcon,
  MailboxIcon,
  MedalIcon,
  MicIcon,
  MoonIcon,
  QrCodeIcon,
  QuoteIcon,
  ScanIcon,
  SearchIcon,
  StarIcon,
  TrophyIcon,
  UserIcon,
} from '@/components/icons'
import { ThemeDemo } from '@/components/PlatformDemos'
import type { PlatformNavItem } from '@/components/PlatformNav'

// One entry per /platform sub-page — drives the side nav and the
// previous/next pager. `icon` is a key the client nav resolves, since
// component references can't cross the server→client boundary.
export const SECTIONS: PlatformNavItem[] = [
  { href: '/platform', label: 'Overview', description: 'What the platform is', icon: 'home' },
  {
    href: '/platform/features',
    label: 'Features',
    description: 'Everything you can do',
    icon: 'sparkles',
  },
  {
    href: '/platform/hangouts',
    label: 'Hangouts',
    description: 'Live rooms for mutuals',
    icon: 'mic',
  },
  {
    href: '/platform/principles',
    label: 'Principles',
    description: 'What we left behind',
    icon: 'flag',
  },
  { href: '/platform/privacy', label: 'Privacy', description: 'Your controls', icon: 'lock' },
  {
    href: '/platform/pricing',
    label: 'Pricing',
    description: 'Free + supporter tiers',
    icon: 'wallet',
  },
  { href: '/platform/team', label: 'Team', description: 'The people behind it', icon: 'users' },
]

// Wireframe building blocks shared by the feature previews — the same
// shorthand the landing page uses: soft bars read as text, gradient
// discs read as avatars.
const Bar = ({ className }: { className: string }) => (
  <span className={`block h-1.5 rounded-full ${className}`} />
)
const Disc = ({ className }: { className: string }) => (
  <span className={`block shrink-0 rounded-full ${className}`} />
)
const MiniRow = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-center gap-1.5 rounded-lg border border-neutral-200/60 bg-white/70 px-2 py-1.5">
    {children}
  </div>
)

export const FEATURES = [
  {
    icon: HomeIcon,
    title: 'Chronological feed',
    description:
      'Posts mula sa mga fina-follow mo, in order — walang nagdedecide kung ano ang makikita mo.',
    href: '/discover',
    linkLabel: 'Browse the feed',
    preview: (
      <div className="flex flex-col gap-1.5">
        <div className="rounded-lg border border-neutral-200/60 bg-white/70 p-2">
          <div className="flex items-center gap-1.5">
            <Disc className="h-4 w-4 bg-gradient-to-br from-accent-400 to-accent-500" />
            <Bar className="w-12 bg-neutral-300" />
            <Bar className="ml-auto w-5 bg-neutral-200" />
          </div>
          <div className="mt-1.5 flex flex-col gap-1">
            <Bar className="w-full bg-neutral-200" />
            <Bar className="w-2/3 bg-neutral-200" />
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-neutral-300">
            <HeartIcon filled className="h-2.5 w-2.5 text-rose-500" />
            <CommentIcon className="h-2.5 w-2.5" />
            <BookmarkIcon className="h-2.5 w-2.5" />
          </div>
        </div>
        <div className="rounded-lg border border-neutral-200/60 bg-white/70 p-2 opacity-60">
          <div className="flex items-center gap-1.5">
            <Disc className="h-4 w-4 bg-gradient-to-br from-accent-400 to-accent-500" />
            <Bar className="w-10 bg-neutral-300" />
          </div>
          <Bar className="mt-1.5 w-3/4 bg-neutral-200" />
        </div>
      </div>
    ),
  },
  {
    icon: MailboxIcon,
    title: 'Mail, hindi DMs',
    description: 'Rich na messages na may attachments — hindi chat app, pero pwede din.',
    preview: (
      <div className="flex flex-col gap-1.5">
        <MiniRow>
          <Disc className="h-4 w-4 bg-gradient-to-br from-accent-400 to-accent-500" />
          <span className="min-w-0 flex-1">
            <Bar className="w-12 bg-neutral-300" />
            <Bar className="mt-1 w-20 bg-neutral-200" />
          </span>
          <Disc className="h-1.5 w-1.5 bg-sky-500" />
        </MiniRow>
        <MiniRow>
          <Disc className="h-4 w-4 bg-gradient-to-br from-accent-400 to-accent-500" />
          <span className="min-w-0 flex-1">
            <Bar className="w-14 bg-neutral-300" />
            <Bar className="mt-1 w-16 bg-neutral-200" />
          </span>
          <Disc className="h-1.5 w-1.5 bg-sky-500" />
        </MiniRow>
        <MiniRow>
          <Disc className="h-4 w-4 bg-neutral-300" />
          <span className="min-w-0 flex-1">
            <Bar className="w-10 bg-neutral-300" />
            <Bar className="mt-1 w-24 bg-neutral-200" />
          </span>
        </MiniRow>
      </div>
    ),
  },
  {
    icon: CompassIcon,
    title: 'Discover',
    description:
      'Search at explore ng totoong posts at profiles — walang promoted, walang boosted.',
    href: '/discover',
    linkLabel: 'Explore Discover',
    preview: (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5 rounded-full border border-neutral-200/60 bg-white/70 px-2.5 py-1.5">
          <SearchIcon className="h-2.5 w-2.5 shrink-0 text-neutral-400" />
          <Bar className="w-16 bg-neutral-200" />
        </div>
        <MiniRow>
          <Disc className="h-4 w-4 bg-gradient-to-br from-accent-400 to-accent-500" />
          <Bar className="w-16 bg-neutral-300" />
          <span className="ml-auto h-3 w-8 rounded-full bg-neutral-900/10" />
        </MiniRow>
        <MiniRow>
          <Disc className="h-4 w-4 bg-gradient-to-br from-accent-400 to-accent-500" />
          <Bar className="w-12 bg-neutral-300" />
          <span className="ml-auto h-3 w-8 rounded-full bg-neutral-900/10" />
        </MiniRow>
      </div>
    ),
  },
  {
    icon: ActivityIcon,
    title: 'Activities',
    description:
      'Likes, comments, follows, at hangouts ng circle mo — journal ng tropa, hindi spam.',
    preview: (
      <div className="flex flex-col gap-1.5">
        <MiniRow>
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-rose-500/15">
            <HeartIcon filled className="h-2.5 w-2.5 text-rose-500" />
          </span>
          <span className="min-w-0 flex-1">
            <Bar className="w-16 bg-neutral-300" />
            <Bar className="mt-1 w-24 bg-neutral-200" />
          </span>
        </MiniRow>
        <MiniRow>
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-sky-500/15">
            <CommentIcon className="h-2.5 w-2.5 text-sky-600" />
          </span>
          <span className="min-w-0 flex-1">
            <Bar className="w-14 bg-neutral-300" />
            <Bar className="mt-1 w-20 bg-neutral-200" />
          </span>
        </MiniRow>
        <MiniRow>
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-emerald-500/15">
            <MicIcon className="h-2.5 w-2.5 text-emerald-600" />
          </span>
          <span className="min-w-0 flex-1">
            <Bar className="w-20 bg-neutral-300" />
            <Bar className="mt-1 w-12 bg-neutral-200" />
          </span>
        </MiniRow>
      </div>
    ),
  },
  {
    icon: UserIcon,
    title: 'Your @handle page',
    description:
      'Avatar, cover, bio, links — plus layouts, accent colors, at fonts para sa public page mo.',
    preview: (
      <div className="overflow-hidden rounded-lg border border-neutral-200/60 bg-white/70">
        <div className="h-9 bg-gradient-to-r from-rose-300/70 via-amber-200/70 to-sky-300/70" />
        <div className="px-2.5 pb-2.5">
          <Disc className="-mt-2.5 h-6 w-6 border-2 border-white bg-gradient-to-br from-accent-400 to-accent-600" />
          <Bar className="mt-1.5 w-16 bg-neutral-300" />
          <Bar className="mt-1 w-10 bg-neutral-200" />
          <div className="mt-2 flex gap-1">
            <span className="h-2.5 w-9 rounded-full bg-neutral-900/10" />
            <span className="h-2.5 w-12 rounded-full bg-neutral-200" />
            <span className="h-2.5 w-8 rounded-full bg-neutral-200" />
          </div>
        </div>
      </div>
    ),
  },
  {
    icon: QuoteIcon,
    title: 'Testimonials',
    description:
      'Friends writing on your profile, tulad ng dati — lalabas lang kapag in-approve mo.',
    preview: (
      <div className="flex flex-col gap-1.5">
        <div className="rounded-lg border border-neutral-200/60 bg-white/70 p-2">
          <QuoteIcon className="h-2.5 w-2.5 text-neutral-400" />
          <div className="mt-1 flex flex-col gap-1">
            <Bar className="w-full bg-neutral-200" />
            <Bar className="w-3/4 bg-neutral-200" />
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Disc className="h-3 w-3 bg-gradient-to-br from-accent-400 to-accent-500" />
            <Bar className="w-10 bg-neutral-300" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-dashed border-neutral-300/70 bg-white/50 px-2 py-1.5">
          <Bar className="w-16 bg-neutral-200" />
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-emerald-700">
            Approve
          </span>
        </div>
      </div>
    ),
  },
  {
    icon: TrophyIcon,
    title: 'Levels & badges',
    description:
      'Points sa bawat kwento, comment, at panalo sa hangouts — umakyat mula Baguhan hanggang Alamat.',
    preview: (
      <div className="flex flex-col gap-1.5">
        <div className="flex gap-1.5">
          {[TrophyIcon, MedalIcon, HeartIcon, StarIcon].map((Icon, i) => (
            <span
              key={i}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600"
            >
              <Icon className="h-3 w-3" />
            </span>
          ))}
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-dashed border-neutral-300 text-neutral-300">
            +
          </span>
        </div>
        <MiniRow>
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-amber-400 text-[8px] font-bold text-amber-950">
            3
          </span>
          <span className="min-w-0 flex-1">
            <span className="block h-1.5 overflow-hidden rounded-full bg-neutral-200">
              <span className="block h-full w-3/5 rounded-full bg-amber-400" />
            </span>
          </span>
          <span className="ml-auto rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-amber-700">
            Aktibo
          </span>
        </MiniRow>
      </div>
    ),
  },
  {
    icon: QrCodeIcon,
    title: 'Kitakits IRL',
    description: 'Nagkakilala sa personal? I-scan ang QR ng isa’t isa — connected na agad.',
    preview: (
      <div className="flex h-full items-center justify-center gap-3">
        <span className="grid grid-cols-5 gap-0.5 rounded-lg border border-neutral-200/60 bg-white p-1.5 shadow-sm">
          {Array.from({ length: 25 }, (_, i) => (
            <span
              key={i}
              className={`h-2.5 w-2.5 rounded-[2px] ${
                [0, 4, 7, 11, 13, 17, 18, 20, 22, 24].includes(i)
                  ? 'bg-neutral-800'
                  : 'bg-neutral-200'
              }`}
            />
          ))}
        </span>
        <span className="flex flex-col items-start gap-1.5">
          <span className="flex items-center gap-1 rounded-full bg-neutral-900/10 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-neutral-700">
            <ScanIcon className="h-2.5 w-2.5" />
            Scan
          </span>
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-emerald-700">
            <CheckIcon className="h-2.5 w-2.5" />
            Connected
          </span>
        </span>
      </div>
    ),
  },
  {
    icon: MoonIcon,
    title: 'Light & dark',
    description: 'Buong app susunod sa theme mo — magaan sa mata, gabi man o araw.',
    preview: <ThemeDemo />,
  },
]

export const HANGOUTS = [
  {
    title: 'Videoke',
    tag: 'Sing together',
    tagClass: 'bg-rose-500/10 text-rose-600',
    description:
      'Mag-queue ng kanta mula sa YouTube at kantahan nang live — karaoke night na hindi nauubos.',
    cover: 'from-fuchsia-500 via-rose-600 to-purple-950',
  },
  {
    title: 'Unggoy-Unggoy',
    tag: 'Card game',
    tagClass: 'bg-emerald-500/10 text-emerald-600',
    description: 'Pasa-pasa ng baraha hanggang may maunggoy — classic na card game ng tropa.',
    cover: 'from-emerald-500 via-teal-700 to-emerald-950',
  },
  {
    title: 'Never Have I Ever',
    tag: 'Party game',
    tagClass: 'bg-amber-500/10 text-amber-600',
    description: 'Confess or keep your fingers up — last one standing wins the round.',
    cover: 'from-amber-400 via-orange-600 to-rose-950',
  },
  {
    title: 'Spin the Bottle',
    tag: 'Party game',
    tagClass: 'bg-cyan-500/10 text-cyan-600',
    description: 'Ikutan ng bote — truth or dare, walang ligtas sa circle.',
    cover: 'from-cyan-400 via-sky-600 to-indigo-950',
  },
]

export const PRINCIPLES = [
  'Walang algorithmic feed na nagdedecide kung ano ang makikita mo',
  'Walang ads, walang trackers, walang engagement bait',
  'Walang promoted o boosted posts — chronological lang',
  'Hindi namin binebenta ang data mo',
]

export const YOU_GET = [
  'Chronological feed ng mga taong fina-follow mo talaga',
  'Totoong mail at totoong conversations, hindi engagement bait',
  'Profile na sa’yo — public lang kung gusto mo',
  'Testimonials mula sa tropa — lalabas lang kapag in-approve mo',
  'Privacy controls sa bawat post at sa buong account',
]

// Page title block — pill eyebrow, heavy title, muted lede.
export function SectionHeading({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string
  title: string
  children?: React.ReactNode
}) {
  return (
    <div>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2
        className={`text-balance text-2xl font-extrabold leading-tight tracking-tighter text-neutral-950 sm:text-3xl ${
          eyebrow ? 'mt-3' : ''
        }`}
      >
        {title}
      </h2>
      {children && (
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-500 sm:text-[15px]">
          {children}
        </p>
      )}
    </div>
  )
}

// Small uppercase pill used above titles and sub-sections.
export function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-black/5 bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-neutral-600 shadow-sm backdrop-blur">
      {children}
    </p>
  )
}

// Sub-section title inside a page — the eyebrow plus an optional title.
export function SubHeading({ eyebrow, title }: { eyebrow: string; title?: string }) {
  return (
    <div className="mt-12">
      <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400">{eyebrow}</p>
      {title && <h3 className="mt-1 text-lg font-bold tracking-tight text-neutral-900">{title}</h3>}
    </div>
  )
}

export function CheckList({ items, className = '' }: { items: string[]; className?: string }) {
  return (
    <ul className={`grid gap-2 text-sm text-neutral-600 ${className}`}>
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700">
            <CheckIcon className="h-2.5 w-2.5" />
          </span>
          {item}
        </li>
      ))}
    </ul>
  )
}

// "At a glance" grid — a short value plus a one-line explanation.
export function FactGrid({ facts }: { facts: { label: string; value: string; note: string }[] }) {
  return (
    <dl className="mt-4 grid grid-cols-2 gap-2 xl:grid-cols-3">
      {facts.map((fact) => (
        <div key={fact.label} className="glass rounded-2xl p-3.5 sm:p-4">
          <dt className="text-[11px] font-semibold uppercase tracking-widest text-neutral-400">
            {fact.label}
          </dt>
          <dd className="mt-1 text-lg font-extrabold leading-tight tracking-tight text-neutral-950 sm:text-xl">
            {fact.value}
          </dd>
          <dd className="mt-0.5 text-xs leading-relaxed text-neutral-500">{fact.note}</dd>
        </div>
      ))}
    </dl>
  )
}

// Numbered how-to steps joined by a hairline.
export function Steps({ steps }: { steps: { title: string; description: string }[] }) {
  return (
    <ol className="mt-4 grid grid-cols-2 gap-2 xl:grid-cols-4">
      {steps.map((step, i) => (
        <li key={step.title} className="glass relative rounded-2xl p-4">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-900 text-xs font-bold text-white shadow-md shadow-neutral-900/20">
            {i + 1}
          </span>
          <p className="mt-3 text-sm font-bold tracking-tight text-neutral-900">{step.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-neutral-500">{step.description}</p>
        </li>
      ))}
    </ol>
  )
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="mt-4 flex flex-col gap-2">
      {items.map(({ q, a }) => (
        <details
          key={q}
          className="glass group rounded-2xl px-4 py-3.5 transition-shadow open:shadow-lg [&_summary::-webkit-details-marker]:hidden"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-neutral-800">
            {q}
            <ChevronDownIcon className="h-4 w-4 shrink-0 text-neutral-400 transition-transform group-open:rotate-180" />
          </summary>
          <p className="mt-2 text-sm leading-relaxed text-neutral-500">{a}</p>
        </details>
      ))}
    </div>
  )
}

export function SectionLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <p className="mt-8">
      <Link
        href={href}
        className="group inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/80 px-4 py-2 text-sm font-semibold text-neutral-800 shadow-sm backdrop-blur transition-all hover:border-black/20 hover:shadow-md"
      >
        {children}
        <ArrowUpRightIcon className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </Link>
    </p>
  )
}
