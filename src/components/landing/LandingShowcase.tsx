import Link from 'next/link'

import { Avatar } from '@/components/Avatar'
import { BADGE_TIER_STYLES } from '@/components/BadgeShelf'
import { CategoryChip, CATEGORY_ICONS } from '@/components/CategoryChip'
import { CreatorMark } from '@/components/CreatorMark'
import {
  ActivityIcon,
  BookmarkIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CommentIcon,
  HeartIcon,
  HomeIcon,
  LockIcon,
  MedalIcon,
  PlayIcon,
  QuoteIcon,
  ShareIcon,
  SparklesIcon,
  StarIcon,
  TrendingUpIcon,
  TrophyIcon,
  UsersIcon,
  WalletIcon,
} from '@/components/icons'
import { InView } from '@/components/InView'
import { MoodEmbed, PlaceEmbed, RantEmbed } from '@/components/PostEmbeds'
import { VerdictView } from '@/components/VerdictBlock'
import { EqBars } from '@/components/videoke/EqBars'
import { CATEGORY_TINTS, POST_CATEGORIES, type PostCategory, postCategory } from '@/lib/categories'
import { PLATFORM_FEE_PERCENT } from '@/lib/creatorSubs'
import { POINT_VALUES } from '@/lib/gamification'
import { LEVELS } from '@/lib/levels'
import type { PollData } from '@/lib/serialize'
import { CREATOR_PRICE_POINTS } from '@/lib/subscription'

// Marketing sections for the landing page. Everything here is decorative —
// mock people, mock counts — but the category specialties render through
// the app's own embed components so the landing never drifts from what a
// post actually looks like in the feed.

export function SectionHeader({
  eyebrow,
  title,
  children,
  live = false,
}: {
  eyebrow: string
  title: React.ReactNode
  children?: React.ReactNode
  // Pulsing green dot before the eyebrow — for "happening now" sections.
  live?: boolean
}) {
  return (
    <div className="mx-auto max-w-xl text-center">
      <p className="inline-flex items-center gap-2 rounded-full border border-black/5 bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-neutral-600 shadow-sm backdrop-blur">
        {live && (
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
        )}
        {eyebrow}
      </p>
      <h2 className="mt-4 text-balance text-3xl font-extrabold leading-[1.08] tracking-tighter text-neutral-950 sm:text-[2.75rem]">
        {title}
      </h2>
      {children && (
        <p className="mt-4 text-balance text-sm leading-relaxed text-neutral-500 sm:text-base">
          {children}
        </p>
      )}
    </div>
  )
}

// Compact signup nudge closing a section — the ask right where interest
// peaks, instead of only at the top and bottom of the page.
export function InlineCta({ title, label, href }: { title: string; label: string; href: string }) {
  return (
    <div className="mx-auto mt-10 max-w-xl rounded-[1.75rem] bg-gradient-to-r from-rose-400/50 via-amber-300/50 to-sky-400/50 p-px shadow-lg shadow-neutral-900/5">
      <div className="flex flex-col items-center justify-between gap-3 rounded-[calc(1.75rem-1px)] bg-white/90 p-4 text-center backdrop-blur sm:flex-row sm:pl-6 sm:text-left">
        <p className="text-sm font-semibold text-neutral-800">{title}</p>
        <Link
          href={href}
          className="btn-primary group inline-flex shrink-0 items-center gap-1.5 rounded-full px-5 py-2.5 text-sm"
        >
          {label}
          <ChevronRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </div>
  )
}

// Floating notification-style chip. --float-rotate keeps a slight tilt
// while the float keyframes move it up and down.
export function FloatChip({
  className,
  rotate,
  delay,
  children,
}: {
  className: string
  rotate: string
  delay: string
  children: React.ReactNode
}) {
  return (
    <span
      className={`glass-pop absolute z-10 items-center gap-2 rounded-2xl px-3 py-2 text-xs font-medium text-neutral-600 shadow-lg motion-safe:animate-float-chip ${className}`}
      style={{ '--float-rotate': rotate, animationDelay: delay } as React.CSSProperties}
    >
      {children}
    </span>
  )
}

// A post card shell in the in-app PostCard layout — author row, category
// chip, body, specialty slot, engagement rail. Static: no buttons.
function MockPost({
  name,
  handle,
  time,
  category,
  content,
  likes,
  comments,
  liked = false,
  children,
}: {
  name: string
  handle: string
  time: string
  category: PostCategory
  content?: string
  likes: number
  comments: number
  liked?: boolean
  children?: React.ReactNode
}) {
  const tint = CATEGORY_TINTS[postCategory(category)?.tint ?? 'slate'].card
  return (
    <article className={`glass rounded-3xl p-4 text-left ${tint}`}>
      <div className="flex items-center gap-2.5">
        <Avatar name={name} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold leading-tight text-neutral-800">
            {name}
          </span>
          <span className="block truncate text-xs leading-tight text-neutral-500">
            @{handle} · {time}
          </span>
        </span>
        <CategoryChip category={category} className="shrink-0" />
      </div>
      {content && <p className="mt-3 text-sm leading-relaxed text-neutral-700">{content}</p>}
      {children}
      <div className="mt-3 flex items-center gap-4 border-t border-black/5 pt-3 text-xs font-medium text-neutral-400">
        <span className={`flex items-center gap-1.5 ${liked ? 'text-rose-500' : ''}`}>
          <HeartIcon filled={liked} className="h-4 w-4" />
          {likes}
        </span>
        <span className="flex items-center gap-1.5">
          <CommentIcon className="h-4 w-4" />
          {comments}
        </span>
        <span className="flex items-center gap-1.5">
          <ShareIcon className="h-4 w-4" />
        </span>
        <BookmarkIcon className="ml-auto h-4 w-4" />
      </div>
    </article>
  )
}

// Static poll bars in the PollBlock layout — the real block votes through a
// server action, which a landing visitor can't do.
function MockPoll({
  options,
  tint = 'sky',
  mine,
}: {
  options: { text: string; pct: number }[]
  tint?: 'sky' | 'red'
  mine?: number
}) {
  const tints = CATEGORY_TINTS[tint]
  return (
    <div className="mt-3 flex flex-col gap-1.5">
      {options.map((option, i) => (
        <span
          key={option.text}
          className={`relative overflow-hidden rounded-xl border px-3 py-2 text-sm ${
            i === mine ? tints.chip : 'border-black/8 bg-white/50'
          }`}
        >
          <span
            aria-hidden
            className={`absolute inset-y-0 left-0 ${
              i === mine
                ? tint === 'red'
                  ? 'bg-red-500/15'
                  : 'bg-sky-500/15'
                : 'bg-neutral-500/12'
            }`}
            style={{ width: `${option.pct}%` }}
          />
          <span className="relative flex items-center justify-between gap-2">
            <span className="min-w-0 truncate font-medium">{option.text}</span>
            <span className="flex shrink-0 items-center gap-1.5 text-xs text-neutral-500">
              {i === mine && <CheckIcon className={`h-3.5 w-3.5 ${tints.icon}`} />}
              {option.pct}%
            </span>
          </span>
        </span>
      ))}
    </div>
  )
}

// Static stand-in for TrackEmbed (which fetches artist info and a signed
// preview URL) — same violet scrim, cover tile, and EqBars.
function MockTrack() {
  return (
    <div className="relative mt-2 overflow-hidden rounded-2xl border border-violet-500/15">
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-br from-violet-950/90 via-fuchsia-900/80 to-black/80"
      />
      <div className="relative flex items-center gap-3 p-3">
        <span className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-fuchsia-400 via-violet-500 to-indigo-700 shadow-xl ring-1 ring-white/25">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white ring-1 ring-white/50">
            <PlayIcon className="h-4 w-4 translate-x-px" />
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-white">Kanta ng tropa</span>
          <span className="mt-1 block truncate text-xs text-white/70">
            OPM all night · 30s preview
          </span>
        </span>
        <EqBars className="h-4 shrink-0 text-violet-300" />
      </div>
    </div>
  )
}

// The hero product shot — a phone-proportioned frame holding the Home
// tabs pill and two specialty posts, faded out at the bottom like a feed
// that keeps going.
export function HeroDevice() {
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <span aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <span className="absolute -left-6 top-8 h-56 w-56 rounded-full bg-rose-400/30 blur-3xl" />
        <span className="absolute -right-2 top-40 h-60 w-60 rounded-full bg-sky-400/30 blur-3xl sm:-right-8" />
        <span className="absolute bottom-6 left-1/4 h-52 w-52 rounded-full bg-amber-300/30 blur-3xl" />
      </span>
      <FloatChip className="-left-16 top-16 hidden lg:flex" rotate="-3deg" delay="0.6s">
        <HeartIcon filled className="h-3.5 w-3.5 text-rose-500" />
        Nag-like si Maria ng kwento mo
      </FloatChip>
      <FloatChip className="-right-14 top-44 hidden lg:flex" rotate="2.5deg" delay="1.5s">
        <SparklesIcon className="h-3.5 w-3.5 text-amber-500" />+{POINT_VALUES.post} pts · Bagong
        kwento
      </FloatChip>
      <FloatChip className="-left-14 bottom-28 hidden lg:flex" rotate="2deg" delay="2.4s">
        <QuoteIcon className="h-3.5 w-3.5 text-accent-600" />
        May testimonial ka kay Ana
      </FloatChip>
      <FloatChip className="-right-10 bottom-14 hidden lg:flex" rotate="-2deg" delay="3.2s">
        <UsersIcon className="h-3.5 w-3.5 text-emerald-600" />3 mutuals online
      </FloatChip>

      <div
        className="rounded-[2.75rem] bg-neutral-900 p-2.5 shadow-2xl shadow-neutral-900/30 ring-1 ring-black/20 motion-safe:animate-float-soft"
        aria-hidden="true"
      >
        <div className="relative h-[34rem] overflow-hidden rounded-[2.25rem] bg-gradient-to-b from-white to-neutral-50 px-3 pt-3">
          {/* Fade the feed into the screen (not the bezel) — the feed keeps going */}
          <span className="absolute inset-x-0 bottom-0 z-10 h-24 bg-gradient-to-t from-neutral-50 to-transparent" />
          <div className="mx-auto mb-3 h-5 w-24 rounded-full bg-neutral-900" />
          <div className="glass mx-auto mb-3 flex w-fit gap-1 rounded-full p-1 text-[11px] font-semibold">
            <span className="flex items-center gap-1 rounded-full bg-accent-600 px-3 py-1 text-white shadow-sm">
              <HomeIcon className="h-3 w-3" />
              Feed
            </span>
            <span className="flex items-center gap-1 px-3 py-1 text-neutral-500">
              <ActivityIcon className="h-3 w-3" />
              Activities
            </span>
            <span className="flex items-center gap-1 px-3 py-1 text-neutral-500">
              <BookmarkIcon className="h-3 w-3" />
              Saved
            </span>
          </div>
          <div className="flex flex-col gap-3">
            <MockPost
              name="Maria Clara"
              handle="mariaclara"
              time="5m"
              category="feels"
              likes={24}
              comments={6}
              liked
            >
              <MoodEmbed
                mood="kilig"
                content="Nag-reply siya sa kwento ko after three days. Tatlong araw. Pero sige, kilig pa rin."
              />
            </MockPost>
            <MockPost
              name="Jose Rizal"
              handle="pepe"
              time="1h"
              category="food"
              content="Tara, pares tayo mamaya? Libre ko na yung sabaw."
              likes={12}
              comments={9}
            >
              <PlaceEmbed
                place={{
                  name: 'Pares ni Kuya Jun',
                  label: 'Cubao, Quezon City',
                  type: 'fast_food',
                }}
                tint="orange"
                category="food"
              />
            </MockPost>
          </div>
        </div>
      </div>
    </div>
  )
}

// One tile per category specialty, rendered with the real embeds.
// Static stand-in verdict for the rant tile — the real fixed two-option
// poll, pre-voted, rendered through VerdictView so it can't drift.
const RANT_VERDICT: PollData = {
  options: [
    { key: 'point', text: 'May point', votes: 33 },
    { key: 'oa', text: 'OA lang', votes: 9 },
  ],
  totalVotes: 42,
  myVote: 'point',
}

const SPECIALTY_TILES: {
  category: PostCategory
  title: string
  blurb: string
  preview: React.ReactNode
}[] = [
  {
    category: 'feels',
    title: 'Ilabas ang feels',
    blurb: 'Pumili ng mood — kilig, sad, grateful — at sasabay ang buong card.',
    preview: (
      <MoodEmbed
        mood="grateful"
        content="Salamat sa tropa na sumama sa akin kagabi. Kayo talaga."
      />
    ),
  },
  {
    category: 'rant',
    title: 'Rant na may thermometer',
    blurb: 'Sabihin kung gaano kainit ang ulo mo — tapos hayaan ang tropa mag-hatol.',
    preview: (
      <RantEmbed
        heat="heated"
        content="Dalawang oras sa EDSA para sa 30-minutong byahe. Araw-araw na lang ganito."
        verdict={<VerdictView poll={RANT_VERDICT} onVote={() => {}} />}
      />
    ),
  },
  {
    category: 'tanong',
    title: 'Tanong na may botohan',
    blurb: 'Lagyan ng poll ang tanong mo at makikita mo agad ang sagot ng circle mo.',
    preview: (
      <MockPoll
        mine={1}
        options={[
          { text: 'Tapsilog', pct: 34 },
          { text: 'Lugaw at tokwa’t baboy', pct: 51 },
          { text: 'Kape lang, busog na', pct: 15 },
        ]}
      />
    ),
  },
  {
    category: 'food',
    title: 'Food trip na may address',
    blurb: 'I-tag ang kainan para alam ng tropa kung saan susunod.',
    preview: (
      <PlaceEmbed
        place={{ name: 'Lugawan sa Kanto', label: 'Marikina City', type: 'restaurant' }}
        tint="orange"
        category="food"
      />
    ),
  },
  {
    category: 'gala',
    title: 'Gala na may pin',
    blurb: 'Mag-check in sa pinuntahan mo — may mapa at directions pa.',
    preview: (
      <PlaceEmbed
        place={{ name: 'Mt. Pulag', label: 'Kabayan, Benguet', type: 'peak' }}
        tint="emerald"
        category="gala"
      />
    ),
  },
  {
    category: 'music',
    title: 'Tugtugan sa feed',
    blurb: 'Mag-attach ng kanta at may 30-second preview na pwedeng i-play.',
    preview: <MockTrack />,
  },
]

export function CategoryShowcase({ children }: { children?: React.ReactNode }) {
  const others = POST_CATEGORIES.filter(
    (c) => c.value !== 'nsfw' && !SPECIALTY_TILES.some((t) => t.category === c.value),
  )
  return (
    <section id="kwento" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-16 sm:pb-24">
      <SectionHeader eyebrow="Mga klase ng kwento" title="Bawat kwento, may sariling card">
        Hindi lang text box. Pumili ng category at may special na feature ang post mo — mood, poll,
        mapa, kanta, at iba pa.
      </SectionHeader>
      <InView className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {SPECIALTY_TILES.map(({ category, title, blurb, preview }, i) => {
          const entry = postCategory(category)!
          const Icon = CATEGORY_ICONS[entry.icon]
          const tints = CATEGORY_TINTS[entry.tint]
          return (
            <div
              key={category}
              className={`glass flex flex-col rounded-[1.75rem] p-5 transition-all duration-300 motion-safe:animate-post-rise hover:-translate-y-1 hover:shadow-2xl hover:shadow-neutral-900/10 ${tints.card}`}
              style={{ animationDelay: `${i * 0.06}s` }}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-2xl border ${tints.chip}`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0">
                  <span
                    className={`block text-[10px] font-bold uppercase tracking-widest ${tints.icon}`}
                  >
                    {entry.label}
                  </span>
                  <span className="block text-sm font-semibold text-neutral-800">{title}</span>
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-neutral-500">{blurb}</p>
              <div className="pointer-events-none mt-auto pt-2" aria-hidden="true">
                {preview}
              </div>
            </div>
          )
        })}
      </InView>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5 text-xs text-neutral-500">
        <span className="mr-1 font-medium">At marami pa:</span>
        {others.map((c) => (
          <CategoryChip key={c.value} category={c.value} />
        ))}
      </div>
      {children}
    </section>
  )
}

// Example badges for the level-up section — illustrative names in the
// badge chip style, not the seeded badge catalogue.
const SAMPLE_BADGES = [
  { name: 'Unang Kwento', tier: 'bronze', icon: SparklesIcon },
  { name: 'Tropa Magnet', tier: 'silver', icon: UsersIcon },
  { name: 'Testimonial Royalty', tier: 'gold', icon: QuoteIcon },
  { name: 'Unggoy Champ', tier: 'gold', icon: TrophyIcon },
] as const

const EARNERS: { label: string; points: number }[] = [
  { label: 'Mag-post ng kwento', points: POINT_VALUES.post },
  { label: 'Makatanggap ng testimonial', points: POINT_VALUES['testimonial-received'] },
  { label: 'Manalo sa Unggoy-Unggoy', points: POINT_VALUES['unggoy-win'] },
  { label: 'Ma-follow ng bagong tropa', points: POINT_VALUES['follow-received'] },
  { label: 'Mag-comment', points: POINT_VALUES.comment },
]

export function LevelUpSection({ children }: { children?: React.ReactNode }) {
  // The mock member sits partway through the third rung.
  const current = 2
  return (
    <section id="levels" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-16 sm:pb-24">
      <SectionHeader eyebrow="Levels at badges" title="Mag-level up sa pagiging tropa">
        Bawat kwento, comment, at panalo sa hangouts ay may points. Hindi para sa clout — para lang
        masaya.
      </SectionHeader>
      <InView className="mt-10 grid grid-cols-1 gap-3 md:grid-cols-5">
        <div className="glass rounded-3xl p-5 motion-safe:animate-post-rise md:col-span-3 sm:p-6">
          <div className="flex items-center gap-3">
            <Avatar name="Andres B." size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-neutral-800">Andres B.</p>
              <p className="text-xs text-neutral-500">
                Level {LEVELS[current].level} · {LEVELS[current].name}
              </p>
            </div>
            <span className="flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 text-xs font-bold text-amber-700">
              <StarIcon className="h-3.5 w-3.5" fill="currentColor" stroke="none" />
              {LEVELS[current].min + 240} pts
            </span>
          </div>
          <ol className="mt-5 flex flex-col gap-2">
            {LEVELS.map((lvl, i) => {
              const done = i < current
              const active = i === current
              return (
                <li key={lvl.level} className="flex items-center gap-3">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      done
                        ? 'bg-accent-600 text-white'
                        : active
                          ? 'bg-amber-400 text-amber-950 ring-4 ring-amber-400/20'
                          : 'bg-black/5 text-neutral-400'
                    }`}
                  >
                    {done ? <CheckIcon className="h-3.5 w-3.5" /> : lvl.level}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2 text-sm">
                      <span
                        className={`font-semibold ${active || done ? 'text-neutral-800' : 'text-neutral-400'}`}
                      >
                        {lvl.name}
                      </span>
                      <span className="text-xs text-neutral-400">
                        {lvl.min.toLocaleString()} pts
                      </span>
                    </span>
                    {active && (
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-black/5">
                        <span className="block h-full w-3/5 rounded-full bg-gradient-to-r from-amber-400 to-amber-500" />
                      </span>
                    )}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>
        <div className="flex flex-col gap-3 md:col-span-2">
          <div
            className="glass rounded-3xl p-5 motion-safe:animate-post-rise"
            style={{ animationDelay: '0.08s' }}
          >
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-neutral-500">
              <TrendingUpIcon className="h-4 w-4 text-accent-600" />
              Point System
            </h3>
            <ul className="mt-3 divide-y divide-black/5">
              {EARNERS.map((e) => (
                <li key={e.label} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-neutral-600">{e.label}</span>
                  <span className="shrink-0 font-bold text-amber-600">+{e.points}</span>
                </li>
              ))}
            </ul>
          </div>
          <div
            className="glass rounded-3xl p-5 motion-safe:animate-post-rise"
            style={{ animationDelay: '0.16s' }}
          >
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-neutral-500">
              <MedalIcon className="h-4 w-4 text-accent-600" />
              Mga badge sa profile
            </h3>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SAMPLE_BADGES.map(({ name, tier, icon: Icon }) => (
                <span
                  key={name}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${BADGE_TIER_STYLES[tier].solid}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </InView>
      {children}
    </section>
  )
}

export function CreatorsSection({ href, signedIn }: { href: string; signedIn: boolean }) {
  const perks = [
    `Ikaw ang pipili ng presyo — ${CREATOR_PRICE_POINTS.map((p) => `₱${p}`).join(', ')} kada buwan`,
    'Subscriber-only na kwento para sa pinaka-loyal mong fans',
    `${100 - PLATFORM_FEE_PERCENT}% ng kita, sa’yo — ${PLATFORM_FEE_PERCENT}% lang ang platform fee`,
    'Creator Hub na may analytics, subscribers, at payouts',
  ]
  return (
    <section id="creators" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-16 sm:pb-24">
      <InView className="glass grid items-center gap-8 overflow-hidden rounded-[2rem] p-6 motion-safe:animate-post-rise sm:p-10 md:grid-cols-2">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-blue-600">
            <CreatorMark className="h-4 w-4" />
            Kitakits Creators
          </p>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl">
            Kumita sa kwento mo, walang algorithm na kalaban
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-neutral-500">
            Direkta ang suporta ng fans sa’yo. Walang ads na kailangang i-please, walang reach na
            biglang nawawala.
          </p>
          <ul className="mt-5 flex flex-col gap-2.5">
            {perks.map((perk) => (
              <li key={perk} className="flex items-start gap-2.5 text-sm text-neutral-700">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                {perk}
              </li>
            ))}
          </ul>
          <Link
            href={href}
            className="btn-primary group mt-6 inline-flex items-center gap-1.5 rounded-full px-6 py-3 text-sm"
          >
            {signedIn ? 'Buksan ang Creator Hub' : 'Maging creator'}
            <ChevronRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        {/* Creator profile mock — cover, subscribe pill, a locked post */}
        <div className="relative" aria-hidden="true">
          <div className="overflow-hidden rounded-3xl border border-black/5 bg-white/80 shadow-xl">
            <div className="h-20 bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600" />
            <div className="px-4 pb-4">
              <div className="-mt-6 flex items-end justify-between">
                <span className="rounded-full ring-4 ring-white">
                  <Avatar name="Gabriela S." size="md" />
                </span>
                <span className="flex items-center gap-1 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-blue-600/30">
                  <StarIcon className="h-3.5 w-3.5" fill="currentColor" stroke="none" />
                  Subscribe · ₱{CREATOR_PRICE_POINTS[1]}/mo
                </span>
              </div>
              <p className="mt-2 flex items-center gap-1 text-sm font-semibold text-neutral-800">
                Gabriela S. <CreatorMark className="h-4 w-4" />
              </p>
              <p className="text-xs text-neutral-500">@gabsilang · Travel vlogger</p>
              <div className="relative mt-3 overflow-hidden rounded-2xl border border-black/5 bg-neutral-50 p-3">
                <div className="flex flex-col gap-1.5 blur-[3px]">
                  <span className="h-2 w-full rounded-full bg-neutral-300" />
                  <span className="h-2 w-4/5 rounded-full bg-neutral-300" />
                  <span className="mt-1 h-16 rounded-xl bg-gradient-to-br from-emerald-300 to-sky-400" />
                </div>
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white/40 text-center">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-900 text-white shadow-lg">
                    <LockIcon className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-semibold text-neutral-800">
                    Para sa subscribers
                  </span>
                </span>
              </div>
            </div>
          </div>
          <span className="glass-pop absolute -bottom-4 -left-3 flex items-center gap-2 rounded-2xl px-3 py-2 text-xs font-semibold text-neutral-700 shadow-lg motion-safe:animate-float-chip sm:-left-6">
            <WalletIcon className="h-4 w-4 text-emerald-600" />
            +₱{CREATOR_PRICE_POINTS[1]} · Bagong subscriber
          </span>
        </div>
      </InView>
    </section>
  )
}

const FAQS: { q: string; a: string }[] = [
  {
    q: 'Libre ba talaga?',
    a: 'Oo — libre ang pag-sign up, pag-post, mail, at hangouts. Walang ads. Optional lang ang Suki at Alamat kung gusto mong suportahan ang platform o i-unlock ang Creators program.',
  },
  {
    q: 'Paano kayo kumikita kung walang ads?',
    a: 'Sa optional na supporter subscriptions at sa maliit na fee sa creator subscriptions. Hindi namin binebenta ang data mo at wala kaming trackers.',
  },
  {
    q: 'Sino ang makakakita ng mga post ko?',
    a: 'Ikaw ang bahala sa bawat post — public, followers lang, mutuals lang, o subscribers lang kung creator ka. Pwede mo ring gawing private ang buong account mo.',
  },
  {
    q: 'Bakit walang algorithm?',
    a: 'Chronological ang feed: makikita mo ang posts ng mga fina-follow mo ayon sa oras ng pag-post. Walang pinapalakas, walang tinatago.',
  },
  {
    q: 'Sino ang pwedeng sumali sa hangouts ko?',
    a: 'Mutuals lang — yung mga nagfo-follow sa isa’t isa. Mag-knock sila at ikaw na host ang magpapasok.',
  },
]

export function LandingFaq() {
  return (
    <section id="faq" className="mx-auto max-w-2xl scroll-mt-24 px-4 pb-16 sm:pb-24">
      <SectionHeader eyebrow="May tanong?" title="Mga madalas itanong" />
      <div className="mt-8 flex flex-col gap-2">
        {FAQS.map(({ q, a }) => (
          <details
            key={q}
            className="glass group rounded-2xl px-5 py-4 transition-shadow open:shadow-lg [&_summary::-webkit-details-marker]:hidden"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-neutral-800">
              {q}
              <ChevronDownIcon className="h-4 w-4 shrink-0 text-neutral-400 transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-neutral-500">{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
