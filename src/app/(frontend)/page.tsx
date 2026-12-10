import type { Metadata } from 'next'
import Link from 'next/link'

import { Avatar } from '@/components/Avatar'
import { CreatorMark } from '@/components/CreatorMark'
import { BlurImage } from '@/components/BlurImage'
import { BrandMark } from '@/components/Branding'
import { CategoryChip, CATEGORY_ICONS } from '@/components/CategoryChip'
import { HandleClaim } from '@/components/HandleClaim'
import {
  ActivityIcon,
  BookmarkIcon,
  BottleIcon,
  CardIcon,
  CheckIcon,
  ChevronRightIcon,
  CommentIcon,
  CompassIcon,
  HandIcon,
  HeartIcon,
  HomeIcon,
  LockIcon,
  MailboxIcon,
  MicIcon,
  MusicIcon,
  PlayIcon,
  QrCodeIcon,
  QuoteIcon,
  ScanIcon,
  SearchIcon,
  ShareIcon,
  SparklesIcon,
  UserIcon,
  XIcon,
} from '@/components/icons'
import {
  CategoryShowcase,
  CreatorsSection,
  HeroDevice,
  LandingFaq,
  LevelUpSection,
  InlineCta,
  SectionHeader,
} from '@/components/landing/LandingShowcase'
import { StickySignupBar } from '@/components/landing/StickySignupBar'
import { SpecialtyEmbeds } from '@/components/PostEmbeds'
import { InView } from '@/components/InView'
import { LandingUserSearch } from '@/components/LandingUserSearch'
import { LegalLink } from '@/components/LegalLink'
import { PrePaintTheme } from '@/components/PrePaintTheme'
import { PublicPageTheme } from '@/components/PublicPageTheme'
import { RelativeTime } from '@/components/RelativeTime'
import { EqBars } from '@/components/videoke/EqBars'
import { ProductionCredit } from '@/components/ProductionCredit'
import { getCurrentUser } from '@/lib/auth'
import { CATEGORY_TINTS, POST_CATEGORIES, postCategory } from '@/lib/categories'
import { toCdnUrl } from '@/lib/cdn'
import { formatCount } from '@/lib/format'
import { getLandingPosts } from '@/lib/posts'
import type { PostCardData } from '@/lib/serialize'
import { getSiteSettings } from '@/lib/settings'

type Feature = {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
  title: string
  description: string
  // Tiny wireframe mock of the feature's UI — decorative, rendered aria-hidden.
  preview: React.ReactNode
  // Featured cards span two columns with a taller preview — the headline
  // feature (feed) up top, testimonials closing the grid.
  featured?: boolean
  // Stagger offset for the scroll-in rise — parked until the grid's InView
  // wrapper enters the viewport.
  delay?: number
}

// Shared building blocks for the previews: soft neutral bars read as text,
// gradient discs read as avatars — the same wireframe shorthand the app's
// empty states and template previews use.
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

const FEATURES: Feature[] = [
  {
    icon: HomeIcon,
    featured: true,
    title: 'Feed na may respeto sa’yo',
    description:
      'Chronological posts mula sa mga fina-follow mo talaga. Walang nagdedecide kung ano ang dapat mong makita — ikaw lang.',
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
    description:
      'Rich, thoughtful na messages na may attachments — hindi ito chat app pero pwede din.',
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
    title: 'Sureball friends',
    description:
      'Mag-search at mag-explore ng totoong posts at profiles sa community — walang promoted, walang boosted.',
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
    title: 'Activities ng circle mo',
    description:
      'Likes, comments, follows, at hangouts ng mga fina-follow mo — isang journal ng tropa, hindi notification spam.',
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
          <span className="h-2.5 w-10 shrink-0 rounded-full bg-emerald-500/15" />
        </MiniRow>
      </div>
    ),
  },
  {
    icon: UserIcon,
    title: 'Profile na sa’yo talaga',
    description:
      'Avatar, cover, bio, links, at isang shareable na @handle page na pwede mong i-public.',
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
    icon: LockIcon,
    title: 'Privacy na ikaw ang bahala',
    description:
      'Mag-private, post to followers only, at piliin kung sino ang pwedeng mag-mail sa’yo.',
    preview: (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between rounded-lg border border-neutral-200/60 bg-white/70 px-2.5 py-2">
          <span>
            <Bar className="w-16 bg-neutral-300" />
            <Bar className="mt-1 w-20 bg-neutral-200" />
          </span>
          {/* Toggle on */}
          <span className="flex h-3.5 w-6 items-center rounded-full bg-accent-500 px-0.5">
            <Disc className="ml-auto h-2.5 w-2.5 bg-white" />
          </span>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-neutral-200/60 bg-white/70 px-2.5 py-2">
          <span>
            <Bar className="w-14 bg-neutral-300" />
            <Bar className="mt-1 w-16 bg-neutral-200" />
          </span>
          {/* Toggle off */}
          <span className="flex h-3.5 w-6 items-center rounded-full bg-neutral-300 px-0.5">
            <Disc className="h-2.5 w-2.5 bg-white" />
          </span>
        </div>
      </div>
    ),
  },
  {
    icon: QrCodeIcon,
    title: 'Kitakits IRL',
    description:
      'Nagkakilala sa personal? I-scan ang QR ng isa’t isa — connected na kayo agad, walang hanapan ng username.',
    preview: (
      <div className="flex h-full items-center justify-center gap-3">
        {/* QR tile — a 5×5 module grid with the three finder corners */}
        <span className="grid grid-cols-5 gap-0.5 rounded-lg border border-neutral-200/60 bg-white p-1.5 shadow-sm">
          {Array.from({ length: 25 }, (_, i) => (
            <span
              key={i}
              className={`h-2.5 w-2.5 rounded-[2px] ${
                [0, 4, 20].includes(i) || [7, 11, 13, 17, 18, 22, 24].includes(i)
                  ? 'bg-neutral-800'
                  : 'bg-neutral-200'
              }`}
            />
          ))}
        </span>
        <span className="flex flex-col items-start gap-1.5">
          <span className="flex items-center gap-1 rounded-full bg-accent-500/15 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-accent-600">
            <ScanIcon className="h-2.5 w-2.5" />
            Scan
          </span>
          <span className="flex items-center gap-1.5">
            <Disc className="h-4 w-4 bg-gradient-to-br from-accent-400 to-accent-500" />
            <Bar className="w-12 bg-neutral-300" />
          </span>
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-emerald-600">
            <CheckIcon className="h-2.5 w-2.5" />
            Connected
          </span>
        </span>
      </div>
    ),
  },
  {
    icon: QuoteIcon,
    featured: true,
    title: 'Bumalik na ang testimonials',
    description:
      'Magsusulat ang friends sa profile mo tulad ng dati — walang lalabas hangga’t hindi mo ina-approve.',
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
        {/* Pending testimonial — waits on the recipient's approval */}
        <div className="flex items-center justify-between rounded-lg border border-dashed border-neutral-300/70 bg-white/50 px-2 py-1.5">
          <Bar className="w-16 bg-neutral-200" />
          <span className="rounded-full bg-accent-500/15 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-accent-600">
            Approve
          </span>
        </div>
      </div>
    ),
  },
]

// The Hangouts spotlight — one card per mini-app, echoing the in-app
// HangoutsApps covers (same palettes and motifs, scaled down) but rebuilt
// as presentational tiles: no links, and the "inside" presence chips are
// decorative mocks like every other preview on this page.
const HANGOUT_APPS: {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
  title: string
  tag: string
  tagClass: string
  blurb: string
  cover: string
  decor: React.ReactNode
}[] = [
  {
    icon: MicIcon,
    title: 'Videoke',
    tag: 'Sing together',
    tagClass: 'bg-rose-500/10 text-rose-600',
    blurb:
      'Mag-queue ng kanta mula sa YouTube at kantahan nang live — parang karaoke night na hindi nauubos.',
    cover: 'from-fuchsia-500 via-rose-600 to-purple-950',
    decor: (
      <>
        <MusicIcon aria-hidden className="absolute left-5 top-4 h-4 w-4 -rotate-12 text-white/35" />
        <MusicIcon
          aria-hidden
          className="absolute right-8 top-5 h-3.5 w-3.5 rotate-12 text-white/25"
        />
        <MusicIcon
          aria-hidden
          className="absolute bottom-4 left-11 h-3 w-3 -rotate-6 text-white/20"
        />
        <EqBars className="absolute bottom-3 right-4 h-4 text-white/70" />
      </>
    ),
  },
  {
    icon: CardIcon,
    title: 'Unggoy-Unggoy',
    tag: 'Card game',
    tagClass: 'bg-emerald-500/10 text-emerald-600',
    blurb: 'Deal a round of Unggoy-Ungguyan — pasa-pasa ng baraha hanggang may maunggoy.',
    cover: 'from-emerald-500 via-teal-700 to-emerald-950',
    decor: (
      <>
        <span aria-hidden className="absolute left-4 top-3 text-lg font-black text-white/20">
          ♠
        </span>
        <span
          aria-hidden
          className="absolute right-7 top-4 rotate-12 text-xl font-black text-white/15"
        >
          ♥
        </span>
        <span
          aria-hidden
          className="absolute bottom-4 left-9 -rotate-6 text-base font-black text-white/15"
        >
          ♦
        </span>
        <span
          aria-hidden
          className="absolute bottom-3 right-14 rotate-6 text-sm font-black text-white/20"
        >
          ♣
        </span>
        {/* A fanned pair of cards lying on the felt, bottom-right corner */}
        <span
          aria-hidden
          className="absolute -bottom-4 right-4 h-12 w-8 rotate-12 rounded-md bg-white/10 ring-1 ring-white/25"
        />
        <span
          aria-hidden
          className="absolute -bottom-3.5 right-9 h-12 w-8 -rotate-6 rounded-md bg-white/5 ring-1 ring-white/15"
        />
      </>
    ),
  },
  {
    icon: HandIcon,
    title: 'Never Have I Ever',
    tag: 'Party game',
    tagClass: 'bg-amber-500/10 text-amber-600',
    blurb: 'Confess or keep your fingers up — last one standing wins the round.',
    cover: 'from-amber-400 via-orange-600 to-rose-950',
    decor: (
      <>
        <span aria-hidden className="absolute left-5 top-3 text-lg font-black text-white/25">
          ?
        </span>
        <span
          aria-hidden
          className="absolute right-8 top-4 rotate-12 text-base font-black text-white/20"
        >
          ?
        </span>
        {/* Five fingers up — the row fades out left to right */}
        <span aria-hidden className="absolute bottom-3 right-5 flex gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-white/50" />
          <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
          <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
          <span className="h-1.5 w-1.5 rounded-full bg-white/20" />
          <span className="h-1.5 w-1.5 rounded-full bg-white/10" />
        </span>
      </>
    ),
  },
  {
    icon: BottleIcon,
    title: 'Spin the Bottle',
    tag: 'Party game',
    tagClass: 'bg-cyan-500/10 text-cyan-600',
    blurb: 'Ikutan ng bote — truth or dare, walang ligtas sa circle.',
    cover: 'from-cyan-400 via-sky-600 to-indigo-950',
    decor: (
      <>
        <span
          aria-hidden
          className="absolute -right-5 -top-5 h-16 w-16 rounded-full border-2 border-dashed border-white/20"
        />
        <BottleIcon
          aria-hidden
          className="absolute right-7 top-4 h-4 w-4 rotate-[30deg] text-white/30"
        />
        <BottleIcon
          aria-hidden
          className="absolute bottom-3 left-9 h-3.5 w-3.5 -rotate-45 text-white/20"
        />
      </>
    ),
  },
]

// How hangout rooms work — the footnote row under the app cards.
const HANGOUT_NOTES = [
  'Mutuals lang ang nakakapasok — walang random na tao',
  'Knock ka lang — host ang pumipili kung sino sasali',
  'Naka-mic habang naglalaro — parang magkakatabi lang kayo',
]

// The manifesto, split into the "before" and "after" columns.
const LEFT_BEHIND = [
  'Algorithmic feeds na nagdedecide kung ano ang makikita mo',
  'Metrics na ginagawang audience ang mga kaibigan mo',
  'Persona na kailangan mong i-build at i-perform',
  'Ads at trackers sa pagitan ng bawat post',
]

const YOU_GET = [
  'Chronological feed ng mga taong fina-follow mo talaga',
  'Totoong mail at totoong conversations, hindi engagement bait',
  'Profile na sa’yo — public lang kung gusto mo',
  'Testimonials mula sa tropa — lalabas lang kapag in-approve mo',
  'Privacy controls sa bawat post at message',
]

const STEPS: { title: string; description: string }[] = [
  {
    title: 'Gumawa ng account',
    description: 'Pumili ng name at handle — isang minuto lang, kasama ka na.',
  },
  {
    title: 'Gawing sa’yo',
    description: 'Lagyan ng avatar, cover photo, at bio. Mag-set na rin ng theme habang andyan ka.',
  },
  {
    title: 'Tambay na',
    description: 'Mag-post, i-follow ang tropa, at hayaang dumaan ang mga kwento.',
  },
]

// Category rail under the live posts strip — a curated, landing-safe subset
// (no nsfw/rant/promotion) that deep-links into Discover filters.
const LANDING_CATEGORIES = ['kwento', 'tanong', 'feels', 'food', 'gala', 'music', 'memes']

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings()
  return {
    title: { absolute: settings.metaTitle },
    description: settings.metaDescription,
    alternates: { canonical: '/' },
    openGraph: {
      type: 'website',
      title: settings.metaTitle,
      description: settings.metaDescription,
      ...(settings.ogImageUrl ? { images: [{ url: settings.ogImageUrl }] } : {}),
    },
  }
}

function FeatureCard({ icon: Icon, title, description, preview, featured, delay = 0 }: Feature) {
  return (
    <div
      className={`glass group relative flex flex-col overflow-hidden rounded-[1.75rem] p-2 transition-all duration-300 motion-safe:animate-post-rise hover:-translate-y-1 hover:shadow-2xl hover:shadow-neutral-900/10 ${
        featured ? 'sm:col-span-2' : ''
      }`}
      style={{ animationDelay: `${delay}s` }}
    >
      {/* Preview canvas — a soft dotted surface the wireframe mock floats on */}
      <div
        className={`relative overflow-hidden rounded-[1.25rem] border border-black/5 bg-gradient-to-b from-neutral-50 to-neutral-100/80 p-4 ${
          featured ? 'h-44' : 'h-36'
        }`}
        aria-hidden="true"
      >
        <span className="absolute inset-0 bg-[radial-gradient(rgba(0,0,0,0.07)_1px,transparent_1px)] bg-[size:14px_14px] [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        <div
          className={`relative mx-auto transition-transform duration-300 group-hover:scale-[1.03] ${
            featured ? 'max-w-sm' : 'max-w-[15rem]'
          }`}
        >
          {preview}
        </div>
      </div>
      <div className="flex items-start gap-3 px-3 pb-3 pt-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neutral-900 text-white shadow-md shadow-neutral-900/20 transition-transform duration-300 group-hover:-rotate-6">
          <Icon className="h-4.5 w-4.5" />
        </span>
        <span className="min-w-0">
          <h3 className="text-[15px] font-bold tracking-tight text-neutral-900">{title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-neutral-500">{description}</p>
        </span>
      </div>
    </div>
  )
}

// Presentational card for the landing marquee — real post content rendered
// in the landing's own glass-card language (matching FeatureCard and the
// decorative feed mock) rather than the in-app DiscoverPostCard. The whole
// marquee rail is pointer-events-none, so engagement renders as static
// counts instead of the working button rail used inside the app.
function MarqueePostCard({ post }: { post: PostCardData }) {
  const entry = postCategory(post.category)
  const tint = entry ? CATEGORY_TINTS[entry.tint].card : ''
  const image = post.images[0]
  const hasSpecialty = !!(
    post.mood ||
    post.heat ||
    post.place ||
    post.meme ||
    post.track ||
    post.poll
  )
  return (
    <article
      className={`glass flex h-72 w-64 shrink-0 select-none flex-col overflow-hidden rounded-3xl p-4 sm:w-72 ${tint}`}
    >
      <div className="flex items-center gap-2.5">
        <Avatar src={post.authorAvatarUrl} name={post.authorName} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold leading-tight text-neutral-800">
            {post.authorName} {post.authorIsCreator && <CreatorMark />}
          </span>
          <span className="block truncate text-xs leading-tight text-neutral-500">
            @{post.authorUsername} · <RelativeTime iso={post.createdAt} />
          </span>
        </span>
        {post.category && <CategoryChip category={post.category} className="ml-auto shrink-0" />}
      </div>
      {image ? (
        <>
          {post.content && !post.mood && !post.heat && (
            <p className="mt-3 line-clamp-2 text-sm leading-snug text-neutral-700">
              {post.content}
            </p>
          )}
          <div className="relative mt-3 min-h-0 flex-1 overflow-hidden rounded-2xl">
            <BlurImage
              src={toCdnUrl(image.url)}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
          </div>
          <SpecialtyEmbeds post={post} compact />
        </>
      ) : post.video ? (
        <>
          {post.content && !post.mood && !post.heat && (
            <p className="mt-3 line-clamp-2 text-sm leading-snug text-neutral-700">
              {post.content}
            </p>
          )}
          <div className="relative mt-3 min-h-0 flex-1 overflow-hidden rounded-2xl bg-gradient-to-br from-neutral-800 to-neutral-900">
            {post.video.thumbnailUrl && (
              <BlurImage
                src={post.video.thumbnailUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
            <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white ring-1 ring-white/30 backdrop-blur-sm">
                <PlayIcon className="ml-0.5 h-4 w-4" />
              </span>
            </span>
          </div>
          <SpecialtyEmbeds post={post} compact />
        </>
      ) : (
        <>
          {post.content && !post.mood && !post.heat && (
            <p
              className={`mt-3 whitespace-pre-wrap text-sm leading-relaxed text-neutral-700 ${
                hasSpecialty ? 'line-clamp-3' : 'line-clamp-6'
              }`}
            >
              {post.content}
            </p>
          )}
          <SpecialtyEmbeds post={post} compact />
        </>
      )}
      <div className="mt-auto flex items-center gap-4 border-t border-black/5 pt-3 text-xs font-medium text-neutral-400">
        <span className={`flex items-center gap-1.5 ${post.likeCount > 0 ? 'text-rose-500' : ''}`}>
          <HeartIcon filled={post.likeCount > 0} className="h-4 w-4" />
          {formatCount(post.likeCount)}
        </span>
        <span className="flex items-center gap-1.5">
          <CommentIcon className="h-4 w-4" />
          {formatCount(post.commentCount)}
        </span>
        <span className="flex items-center gap-1.5">
          <ShareIcon className="h-4 w-4" />
          {formatCount(post.shareCount)}
        </span>
        {post.likers.length > 0 && (
          <span className="ml-auto flex -space-x-1.5">
            {post.likers.slice(0, 3).map((liker) => (
              <Avatar key={liker.username} src={liker.avatarUrl} name={liker.name} size="xs" />
            ))}
          </span>
        )}
      </div>
    </article>
  )
}

export default async function LandingPage() {
  const user = await getCurrentUser()
  const [settings, landingPosts] = await Promise.all([
    getSiteSettings(),
    // 10 cards ≈ 3200px per marquee half — covers ultrawide viewports before
    // the -50% loop point so the seam never shows.
    getLandingPosts(user, 10),
  ])

  // Signed-in visitors keep the landing page — every signup CTA routes them
  // back into the feed, where engagement actually happens.
  const primaryHref = user ? '/home' : '/register'

  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: settings.appName,
    description: settings.metaDescription,
    ...(appUrl ? { url: appUrl } : {}),
  }

  return (
    <main className="animate-page-in">
      {/* Landing is always light — the script removes the visitor's dark
          class pre-paint on first load; the component covers client-side
          navigation and restores their theme on exit. */}
      <PrePaintTheme dark={false} />
      <PublicPageTheme theme="light" visitorTheme={user?.theme ?? 'light'} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Header — a sticky glass pill like the in-app top bar: brand left,
          CTAs right. */}
      <header className="sticky top-0 z-40 mx-auto w-full max-w-3xl px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="glass flex items-center justify-between gap-3 rounded-full py-1.5 pl-2 pr-1.5">
          <Link href="/" aria-label={settings.appName} className="flex w-fit items-center gap-2.5">
            <BrandMark size="sm" />
          </Link>
          {user ? (
            <Link href="/home" className="btn-primary rounded-full px-4 py-2 text-xs font-semibold">
              Balik sa feed
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-full px-4 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:bg-black/5 hover:text-neutral-900"
              >
                Log in
              </Link>
              <Link
                href="/register"
                className="btn-primary rounded-full px-4 py-2 text-xs font-semibold"
              >
                Sumali — libre
              </Link>
            </div>
          )}
        </div>
      </header>

      {/* Hero */}
      {/* Two columns on desktop — the phone mock on the left, the pitch and
          claim box on the right. Mobile stacks pitch first, phone below. */}
      <section className="relative mx-auto grid w-full max-w-3xl grid-cols-1 items-center gap-10 px-4 pb-16 pt-8 sm:pt-10 lg:max-w-6xl lg:grid-cols-2 lg:gap-10 lg:pt-12">
        {/* Backdrop — faint grid + soft accent glow, masked so it dissolves
            into the page. Painted first so content stacks above it. */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <span className="absolute inset-0 bg-[linear-gradient(to_right,rgba(0,0,0,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(0,0,0,0.045)_1px,transparent_1px)] bg-[size:26px_26px] [mask-image:radial-gradient(ellipse_60%_55%_at_50%_28%,black_20%,transparent_75%)]" />
          <span className="absolute left-1/2 top-20 h-52 w-[34rem] -translate-x-1/2 rounded-full bg-accent-400/15 blur-3xl" />
        </div>

        <div className="relative flex flex-col items-center text-center lg:order-last lg:items-start lg:text-left">
          <p className="inline-flex items-center gap-2 rounded-full border border-black/5 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-neutral-700 shadow-sm backdrop-blur">
            {settings.appName} — {settings.heroTagline}
          </p>
          {/* bg-clip-text lives on text-only spans — WebKit masks ALL
            descendants of a clipped element to the text glyphs, which
            clipped the underline SVG away on mobile. The svg now sits as a
            sibling of the clipped text inside the unclipped wrapper. */}
          <h1 className="mt-5 max-w-xl text-balance text-[2.5rem] font-extrabold leading-[1.02] tracking-tighter text-neutral-950 sm:text-6xl lg:text-5xl xl:text-6xl">
            Bumalik na ang social media na{' '}
            <span className="relative whitespace-nowrap">
              <span className="bg-gradient-to-r from-rose-500 via-amber-500 to-sky-500 bg-clip-text text-transparent">
                para sa&apos;yo
              </span>
              <svg
                className="absolute -bottom-1.5 left-0 w-full origin-left text-amber-400/60 motion-safe:animate-underline-draw"
                viewBox="0 0 120 8"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M2 6C30 2 60 2 118 5"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            !
          </h1>
          <p className="mt-3 max-w-md text-balance text-base leading-relaxed text-neutral-600 sm:text-lg">
            Walang algorithms. Walang persona. Ikaw at ang{' '}
            <span className="font-semibold text-neutral-900">kwento</span> mo lang.
          </p>
          <p className="mt-1 text-xs italic text-neutral-400">
            kwento — Tagalog for &ldquo;story&rdquo;
          </p>

          {user ? (
            <Link
              href="/home"
              className="btn-primary group mt-6 flex items-center gap-1.5 rounded-full px-7 py-3.5 text-sm"
            >
              Balik sa feed
              <ChevronRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ) : (
            /* The claim box is the primary CTA — typing a handle is a smaller
             first step than "create an account", and it carries straight
             into /register prefilled. The sticky mobile bar watches this id. */
            <div id="hero-claim" className="mt-6 w-full">
              <p className="mb-2 text-sm font-semibold text-neutral-700">
                Claim mo na ang @handle mo:
              </p>
              <HandleClaim className="lg:mx-0 lg:[&>p]:text-left" />
              <p className="mt-4 text-xs text-neutral-500">
                May account ka na?{' '}
                <Link href="/login" className="font-semibold text-neutral-800 hover:underline">
                  Log in
                </Link>
              </p>
            </div>
          )}
        </div>

        <div className="relative w-full lg:order-first">
          <HeroDevice />
        </div>
      </section>

      {/* The promise — what we left behind vs. what you get */}
      <section className="mx-auto max-w-3xl px-4 pb-16 sm:pb-24">
        <SectionHeader eyebrow="Ang promise" title="Tapos na ang feed fatigue. Balik sa kwento.">
          Kinuha namin ang maganda sa social media at tinanggal ang nakakapagod.
        </SectionHeader>

        <InView className="relative mt-8 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="glass rounded-3xl p-5 motion-safe:animate-post-rise sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-neutral-500/10 text-neutral-400">
                <XIcon className="h-4 w-4" />
              </span>
              <h3 className="text-xs font-semibold uppercase tracking-widest text-neutral-400">
                Ang mga iniwan natin
              </h3>
            </div>
            <ul className="mt-3 divide-y divide-black/5">
              {LEFT_BEHIND.map((item) => (
                <li key={item} className="flex items-start gap-3 py-2.5 text-sm text-neutral-500">
                  <XIcon className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div
            className="glass rounded-3xl p-5 ring-2 ring-accent-500/25 motion-safe:animate-post-rise sm:p-6"
            style={{ animationDelay: '0.12s' }}
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-500/15 text-accent-600">
                <SparklesIcon className="h-4 w-4" />
              </span>
              <h3 className="text-xs font-semibold uppercase tracking-widest text-accent-600">
                Ang makukuha mo sa {settings.appName}
              </h3>
            </div>
            <ul className="mt-3 divide-y divide-black/5">
              {YOU_GET.map((item) => (
                <li key={item} className="flex items-start gap-3 py-2.5 text-sm text-neutral-700">
                  <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* "VS" badge straddling the two columns on desktop */}
          <span
            className="absolute left-1/2 top-1/2 z-10 hidden h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-neutral-800 text-[11px] font-bold text-white shadow-lg md:flex dark:bg-white dark:text-neutral-900"
            aria-hidden="true"
          >
            VS
          </span>
        </InView>
      </section>

      <CategoryShowcase>
        {!user && (
          <InlineCta
            title="Gusto mong subukan ang mga card na 'to?"
            label="Gumawa ng unang kwento"
            href="/register"
          />
        )}
      </CategoryShowcase>

      {/* Live community strip — real public posts flowing past on a marquee,
          rendered as non-interactive showcase cards. With nothing public to
          show yet it collapses to the friend search and a Discover link —
          the hero device already carries the decorative feed. */}
      <section id="community" className="mx-auto w-full max-w-3xl scroll-mt-24 px-4 pb-16 sm:pb-24">
        <SectionHeader live eyebrow="Live mula sa community" title="Sariwang kwento, ngayon lang">
          Totoong posts mula sa mga members — chronological, walang nagdidiktang algorithm.
        </SectionHeader>
        <div className="mx-auto mt-6 max-w-md">
          <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-widest text-neutral-400">
            Hanapin ang tropa mo
          </p>
          <LandingUserSearch />
        </div>
        {landingPosts.length > 0 ? (
          <>
            {/* Category rail — deep links into Discover filters */}
            <nav
              aria-label="Post categories"
              className="mt-6 flex flex-wrap items-center justify-center gap-1.5"
            >
              <Link
                href="/discover"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/10 bg-black/5 px-3 py-1.5 text-xs font-semibold text-neutral-600 transition-colors hover:bg-black/10"
              >
                All
              </Link>
              {POST_CATEGORIES.filter((c) => LANDING_CATEGORIES.includes(c.value)).map((c) => {
                const Icon = CATEGORY_ICONS[c.icon]
                return (
                  <Link
                    key={c.value}
                    href={`/discover?category=${c.value}`}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${CATEGORY_TINTS[c.tint].chip}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {c.label}
                  </Link>
                )
              })}
            </nav>

            {/* Marquee — the list is rendered twice so the -50% loop lands
              seamlessly. Pauses on hover; reduced-motion users get a plain
              scrollable rail with the duplicate half removed. The rail is
              pointer-events-none — these are showcase cards, not the app's
              interactive post cards. */}
            <InView className="group relative mt-8">
              {/* Nested masks — the outer one fades the cards' bottom edge into
                the page, the inner one fades the left/right edges. Nesting
                avoids mask-composite; masking the rail itself dissolves the
                actual pixels instead of overlaying a solid color band that
                can mismatch the background. */}
              <div className="[mask-image:linear-gradient(to_bottom,black_55%,black_72%,transparent)]">
                <div className="no-scrollbar overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)] motion-safe:overflow-hidden">
                  <div className="pointer-events-none flex w-max motion-safe:animate-marquee group-hover:[animation-play-state:paused]">
                    {[0, 1].map((half) => (
                      // pr-4 on each half makes the halves exactly equal width —
                      // the loop point lands on a card boundary, not mid-gap.
                      <div
                        key={half}
                        aria-hidden={half === 1 || undefined}
                        inert={half === 1 || undefined}
                        className={`flex gap-4 pr-4 ${half === 1 ? 'motion-reduce:hidden' : ''}`}
                      >
                        {landingPosts.map((post) => (
                          <MarqueePostCard key={post.id} post={post} />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </InView>
          </>
        ) : null}
        <div className="mt-6 text-center">
          <Link
            href="/discover"
            className="btn-primary group inline-flex items-center gap-1.5 rounded-full px-7 py-3.5 text-sm"
          >
            Tingnan lahat sa Discover
            <ChevronRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-16 sm:pb-24">
        <SectionHeader eyebrow="Nasa isang lugar na lahat" title="Sarili mong corner ng internet">
          Lahat ng gusto mo sa social media — posting, mail, search, profile, testimonials — minus
          ang algorithm, ads, at trackers.
        </SectionHeader>
        {/* Two columns — the featured tiles span both; the narrower
            max-w-3xl container (matching Discover) leaves no room for a
            third column. */}
        <InView className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FEATURES.map((feature, i) => (
            <FeatureCard key={feature.title} {...feature} delay={i * 0.06} />
          ))}
        </InView>
        <p className="mt-8 text-center text-sm">
          <Link
            href={primaryHref}
            className="inline-flex items-center gap-1 font-semibold text-accent-700 hover:underline"
          >
            {user ? 'Balik sa feed' : 'Gumawa ka na ng account para makita mo lahat'}
            <ChevronRightIcon className="h-3.5 w-3.5" />
          </Link>
        </p>
      </section>

      {/* Hangouts spotlight — the live rooms get a full section, with one
          presentational tile per mini-app. The "inside" chips are decorative
          mocks; real presence only exists in-app for signed-in users. */}
      <section id="hangouts" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-16 sm:pb-24">
        <SectionHeader live eyebrow="Tambayan" title="Hangouts na para lang sa tropa">
          Mag-host ng live room para sa mutuals mo — videoke, card games, at party games na naka-mic
          ang lahat. Walang random na papasok; knock ka lang at si host na ang bahala.
        </SectionHeader>

        <InView className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {HANGOUT_APPS.map(({ icon: Icon, title, tag, tagClass, blurb, cover, decor }, i) => (
            <div
              key={title}
              className="glass overflow-hidden rounded-3xl transition-all duration-200 motion-safe:animate-post-rise hover:-translate-y-1 hover:shadow-xl hover:shadow-accent-600/10"
              style={{ animationDelay: `${i * 0.08}s` }}
            >
              {/* Cover — the app's in-app gradient + motif, shrunk to a
                    card banner. Decorative mock presence chip on top. */}
              <div className={`relative h-24 overflow-hidden bg-gradient-to-br ${cover}`}>
                <span
                  aria-hidden
                  className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.07)_1px,transparent_1px)] bg-[size:20px_20px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]"
                />
                <span
                  aria-hidden
                  className="absolute -top-8 left-1/2 h-16 w-32 -translate-x-1/2 rounded-full bg-white/20 blur-2xl"
                />
                {decor}
                <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/40 backdrop-blur-sm">
                  <Icon className="h-5 w-5" />
                </span>
                <span
                  aria-hidden
                  className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white backdrop-blur-sm"
                >
                  <span className="h-1 w-1 animate-pulse rounded-full bg-emerald-300" />
                  {3 + i * 2} inside
                </span>
              </div>
              <div className="p-4">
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
                <p className="mt-1.5 text-[13px] leading-snug text-neutral-500">{blurb}</p>
              </div>
            </div>
          ))}
        </InView>

        <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-neutral-500">
          {HANGOUT_NOTES.map((note) => (
            <li key={note} className="inline-flex items-center gap-1.5">
              <CheckIcon className="h-3 w-3 text-accent-600" />
              {note}
            </li>
          ))}
        </ul>

        <div className="mt-6 text-center">
          <Link
            href={user ? '/explore?tab=hangouts' : primaryHref}
            className="btn-primary group inline-flex items-center gap-1.5 rounded-full px-7 py-3.5 text-sm"
          >
            {user ? 'Tambay na sa Hangouts' : 'Gumawa ka na ng account para makasali'}
            <ChevronRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </section>

      <LevelUpSection>
        {!user && (
          <InlineCta
            title="Lahat nagsisimula sa Baguhan. Ikaw na ang susunod na Alamat."
            label="Simulan ang Level 1"
            href="/register"
          />
        )}
      </LevelUpSection>

      <CreatorsSection href={user ? '/creator-hub' : primaryHref} signedIn={!!user} />

      {/* How it works */}
      <section id="how-it-works" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-16 sm:pb-24">
        <SectionHeader eyebrow="Mabilisang simula lang" title="Tatlong steps, tapos ka na" />
        <InView>
          <ol className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                className="glass overflow-hidden rounded-3xl motion-safe:animate-post-rise"
                style={{ animationDelay: `${i * 0.1}s` }}
              >
                {/* Progress strip — fills a third further on each step */}
                <div className="h-1 bg-accent-500/10" aria-hidden="true">
                  <div
                    className="h-full bg-gradient-to-r from-accent-400 to-accent-500"
                    style={{ width: `${((i + 1) / STEPS.length) * 100}%` }}
                  />
                </div>
                <div className="p-5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-accent-500 to-accent-600 text-sm font-bold text-white shadow-md shadow-accent-600/30 ring-4 ring-accent-500/15">
                    {i + 1}
                  </span>
                  <h3 className="mt-3 text-sm font-semibold text-neutral-800">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-neutral-500">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </InView>
      </section>

      <LandingFaq />

      {/* Closing CTA — solid gradient card so the ask stands out from the
          glass. Signed-out visitors get the claim box right here (the
          sticky mobile bar hides while this is on screen); signed-in ones
          see the handle they already own. */}
      <section id="join" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-neutral-950 px-6 py-12 text-center shadow-2xl shadow-neutral-950/30 ring-1 ring-white/10 sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <span className="absolute -left-16 -top-24 h-64 w-64 rounded-full bg-rose-500/35 blur-3xl" />
            <span className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-sky-500/30 blur-3xl" />
            <span className="absolute -bottom-28 left-1/2 h-64 w-[28rem] -translate-x-1/2 rounded-full bg-amber-400/25 blur-3xl" />
          </div>
          <span
            className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:26px_26px] [mask-image:radial-gradient(ellipse_at_center,black_10%,transparent_70%)]"
            aria-hidden="true"
          />
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
              Ang corner mo sa internet, nagsisimula sa @
            </p>
            <h2 className="mt-3 text-balance text-4xl font-extrabold tracking-tighter text-white sm:text-6xl">
              Tara, tambay na!
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/80">
              Walang algorithms. Walang persona. Ikaw at ang kwento mo lang — kuhanin mo na ang
              magandang handle sa {settings.appName} bago ka maunahan.
            </p>
            {user ? (
              <>
                <div className="mx-auto mt-7 flex w-fit items-center gap-1.5 rounded-full bg-white py-2.5 pl-5 pr-2.5 text-sm shadow-lg">
                  <span className="font-semibold text-neutral-400">@</span>
                  <span className="font-semibold text-neutral-800">{user.username}</span>
                  <span className="ml-1.5 flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                    <CheckIcon className="h-3 w-3" />
                    Sa&apos;yo na
                  </span>
                </div>
                <Link
                  href="/home"
                  className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-white px-8 py-3.5 text-sm font-bold text-accent-700 shadow-lg transition-all hover:scale-[1.03] hover:shadow-xl active:scale-[0.98]"
                >
                  Balik sa feed
                  <ChevronRightIcon className="h-4 w-4" />
                </Link>
              </>
            ) : (
              <>
                <HandleClaim tone="dark" className="mt-7" />
                <p className="mt-6 text-xs text-white/70">
                  May account ka na?{' '}
                  <Link
                    href="/login"
                    className="font-semibold text-white underline-offset-2 hover:underline"
                  >
                    Log in
                  </Link>
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {!user && <StickySignupBar heroId="hero-claim" closingId="join" />}

      {/* Footer — legal links above the centered brand mark */}
      <footer className="mx-auto w-full max-w-3xl px-4 pb-10">
        <div className="flex flex-col items-center gap-4 border-t border-black/10 pt-8">
          <nav
            aria-label="Footer"
            className="flex items-center gap-5 text-xs font-medium text-neutral-500"
          >
            <Link href="/platform" className="transition-colors hover:text-neutral-900">
              Platform
            </Link>
            <LegalLink href="/privacy" className="transition-colors hover:text-neutral-900">
              Privacy
            </LegalLink>
            <LegalLink href="/terms" className="transition-colors hover:text-neutral-900">
              Terms
            </LegalLink>
          </nav>
          <Link href="/" aria-label={settings.appName}>
            <BrandMark size="sm" />
          </Link>
          <ProductionCredit />
        </div>
      </footer>
    </main>
  )
}
