import Link from 'next/link'

import {
  ActivityIcon,
  ArrowUpRightIcon,
  BookmarkIcon,
  CommentIcon,
  CompassIcon,
  HeartIcon,
  HomeIcon,
  MailboxIcon,
  MedalIcon,
  MicIcon,
  MoonIcon,
  QuoteIcon,
  SearchIcon,
  TrophyIcon,
  UserIcon,
} from '@/components/icons'
import { ThemeDemo } from '@/components/PlatformDemos'
import type { PlatformNavItem } from '@/components/PlatformNav'

// One entry per /platform sub-page — drives the side nav in the layout.
export const SECTIONS: PlatformNavItem[] = [
  { href: '/platform', label: 'Overview', description: 'What the platform is' },
  { href: '/platform/features', label: 'Features', description: 'Everything you can do' },
  { href: '/platform/hangouts', label: 'Hangouts', description: 'Live rooms for mutuals' },
  { href: '/platform/principles', label: 'Principles', description: 'What we left behind' },
  { href: '/platform/privacy', label: 'Privacy', description: 'Your controls' },
  { href: '/platform/pricing', label: 'Pricing', description: 'Free + supporter tiers' },
  { href: '/platform/team', label: 'Team', description: 'The people behind it' },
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
            <HeartIcon filled className="h-2.5 w-2.5 text-accent-500" />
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
          <Disc className="h-1.5 w-1.5 bg-accent-500" />
        </MiniRow>
        <MiniRow>
          <Disc className="h-4 w-4 bg-gradient-to-br from-accent-400 to-accent-500" />
          <span className="min-w-0 flex-1">
            <Bar className="w-14 bg-neutral-300" />
            <Bar className="mt-1 w-16 bg-neutral-200" />
          </span>
          <Disc className="h-1.5 w-1.5 bg-accent-500" />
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
    description: 'Search at explore ng totoong posts at profiles — walang promoted, walang boosted.',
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
          <span className="ml-auto h-3 w-8 rounded-full bg-accent-500/15" />
        </MiniRow>
        <MiniRow>
          <Disc className="h-4 w-4 bg-gradient-to-br from-accent-400 to-accent-500" />
          <Bar className="w-12 bg-neutral-300" />
          <span className="ml-auto h-3 w-8 rounded-full bg-accent-500/15" />
        </MiniRow>
      </div>
    ),
  },
  {
    icon: ActivityIcon,
    title: 'Activities',
    description: 'Likes, comments, follows, at hangouts ng circle mo — journal ng tropa, hindi spam.',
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
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-accent-500/15">
            <CommentIcon className="h-2.5 w-2.5 text-accent-600" />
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
    description: 'Avatar, cover, bio, at links sa isang shareable na public page.',
    preview: (
      <div className="overflow-hidden rounded-lg border border-neutral-200/60 bg-white/70">
        <div className="h-9 bg-gradient-to-r from-accent-400/70 via-accent-400/60 to-accent-400/60" />
        <div className="px-2.5 pb-2.5">
          <Disc className="-mt-2.5 h-6 w-6 border-2 border-white bg-gradient-to-br from-accent-400 to-accent-600" />
          <Bar className="mt-1.5 w-16 bg-neutral-300" />
          <Bar className="mt-1 w-10 bg-neutral-200" />
          <div className="mt-2 flex gap-1">
            <span className="h-2.5 w-9 rounded-full bg-accent-500/15" />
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
    description: 'Friends writing on your profile, tulad ng dati — lalabas lang kapag in-approve mo.',
    preview: (
      <div className="flex flex-col gap-1.5">
        <div className="rounded-lg border border-neutral-200/60 bg-white/70 p-2">
          <QuoteIcon className="h-2.5 w-2.5 text-accent-400" />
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
          <span className="rounded-full bg-accent-500/15 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-accent-600">
            Approve
          </span>
        </div>
      </div>
    ),
  },
  {
    icon: TrophyIcon,
    title: 'Badges & streaks',
    description: 'Milestones at streaks na kino-celebrate ang community, hindi clout.',
    preview: (
      <div className="flex flex-col gap-1.5">
        <div className="flex gap-1.5">
          {[TrophyIcon, MedalIcon, HeartIcon, MicIcon].map((Icon, i) => (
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
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-orange-500/15 text-[8px] font-bold text-orange-600">
            7
          </span>
          <Bar className="w-20 bg-neutral-300" />
          <span className="ml-auto rounded-full bg-orange-500/15 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-orange-600">
            Streak
          </span>
        </MiniRow>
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
  'Privacy controls sa bawat post at message',
]

export function SectionHeading({
  title,
  children,
}: {
  title: string
  children?: React.ReactNode
}) {
  return (
    <div>
      <h2 className="text-lg font-bold tracking-tight text-neutral-900">{title}</h2>
      {children && <p className="mt-1.5 text-sm leading-relaxed text-neutral-500">{children}</p>}
    </div>
  )
}

export function SectionLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <p className="mt-4 text-sm">
      <Link
        href={href}
        className="inline-flex items-center gap-1 font-semibold text-accent-700 hover:underline"
      >
        {children}
        <ArrowUpRightIcon className="h-3.5 w-3.5" />
      </Link>
    </p>
  )
}
