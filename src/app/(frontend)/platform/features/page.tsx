import type { Metadata } from 'next'
import Link from 'next/link'

import { CATEGORY_ICONS } from '@/components/CategoryChip'
import { ArrowUpRightIcon } from '@/components/icons'
import {
  CATEGORY_TINTS,
  POST_CATEGORIES,
  categorySpecialty,
  type PostSpecialty,
} from '@/lib/categories'
import { POINT_VALUES } from '@/lib/gamification'
import { LEVELS } from '@/lib/levels'

import { FEATURES, SectionHeading, SectionLink, SubHeading } from '../shared'

export const metadata: Metadata = { title: 'Features' }

// What each category's specialty adds to a post, in plain words.
const SPECIALTY_INFO: Record<PostSpecialty['kind'], string> = {
  poll: 'May poll — boboto ang tropa sa tanong mo',
  mood: 'Pumili ng mood — kilig, sad, grateful, at iba pa',
  place: 'I-tag ang lugar — may mapa at directions',
  music: 'Mag-attach ng kanta na may 30s preview',
  meme: 'Maghanap at mag-attach ng meme',
  heat: 'Init ng ulo meter + “May point ba?” na botohan',
  link: 'May dedicated na shop o promo link',
  confirm: '18+ — naka-blur, at may age check bago makita',
}

const EARNERS = [
  { label: 'Mag-post ng kwento', points: POINT_VALUES.post },
  { label: 'Makatanggap ng testimonial', points: POINT_VALUES['testimonial-received'] },
  { label: 'Manalo sa hangout game', points: POINT_VALUES['unggoy-win'] },
  { label: 'Ma-follow', points: POINT_VALUES['follow-received'] },
  { label: 'Mag-comment', points: POINT_VALUES.comment },
  { label: 'Ma-share ang kwento mo', points: POINT_VALUES['share-received'] },
]

export default function PlatformFeaturesPage() {
  return (
    <>
      <SectionHeading eyebrow="Features" title="Ano ang pwede mong gawin">
        Lahat ng gusto mo sa social media — posting, mail, search, profile, testimonials — minus ang
        algorithm, ads, at trackers.
      </SectionHeading>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {FEATURES.map(({ icon: Icon, title, description, href, linkLabel, preview }) => (
          <div
            key={title}
            className="glass group flex flex-col overflow-hidden rounded-[1.75rem] p-2 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-neutral-900/10"
          >
            <div
              className="relative h-32 overflow-hidden rounded-[1.25rem] border border-black/5 bg-gradient-to-b from-neutral-50 to-neutral-100/80 p-4"
              aria-hidden="true"
            >
              <span className="absolute inset-0 bg-[radial-gradient(rgba(0,0,0,0.07)_1px,transparent_1px)] bg-[size:14px_14px] [mask-image:linear-gradient(to_bottom,black,transparent)]" />
              <div className="relative mx-auto max-w-[15rem] transition-transform duration-300 group-hover:scale-[1.03]">
                {preview}
              </div>
            </div>
            <div className="flex flex-1 items-start gap-3 px-3 pb-3 pt-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neutral-900 text-white shadow-md shadow-neutral-900/20 transition-transform duration-300 group-hover:-rotate-6">
                <Icon className="h-4.5 w-4.5" />
              </span>
              <span className="min-w-0">
                <h3 className="text-[15px] font-bold tracking-tight text-neutral-900">{title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-neutral-500">{description}</p>
                {href && (
                  <Link
                    href={href}
                    className="mt-2 inline-flex items-center gap-0.5 text-xs font-semibold text-neutral-900 hover:underline"
                  >
                    {linkLabel}
                    <ArrowUpRightIcon className="h-3 w-3" />
                  </Link>
                )}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Category reference — generated from the same list the composer uses */}
      <SubHeading eyebrow="Mga klase ng kwento" title="Bawat category, may sariling feature" />
      <div className="glass mt-4 overflow-hidden rounded-3xl">
        <ul className="divide-y divide-black/5">
          {POST_CATEGORIES.map((c) => {
            const Icon = CATEGORY_ICONS[c.icon]
            const tints = CATEGORY_TINTS[c.tint]
            const specialty = categorySpecialty(c.value)
            return (
              <li key={c.value} className="flex items-center gap-3 px-4 py-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${tints.chip}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-neutral-900">{c.label}</span>
                  <span className="block text-xs leading-relaxed text-neutral-500">
                    {specialty
                      ? SPECIALTY_INFO[specialty.kind]
                      : 'Plain kwento — text, photos, o video'}
                  </span>
                </span>
                {specialty && (
                  <span
                    className={`hidden shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold sm:inline-flex ${tints.chip}`}
                  >
                    {specialty.label}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </div>

      {/* Levels — the progression ladder and how points are earned */}
      <SubHeading eyebrow="Levels at points" title="Umakyat mula Baguhan hanggang Alamat" />
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <ol className="glass rounded-3xl p-4">
          {LEVELS.map((lvl, i) => (
            <li key={lvl.level} className="flex items-center gap-3 py-1.5">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  i === LEVELS.length - 1
                    ? 'bg-amber-400 text-amber-950'
                    : 'bg-neutral-900 text-white'
                }`}
              >
                {lvl.level}
              </span>
              <span className="flex-1 text-sm font-semibold text-neutral-800">{lvl.name}</span>
              <span className="text-xs text-neutral-400">{lvl.min.toLocaleString()} pts</span>
            </li>
          ))}
        </ol>
        <div className="glass rounded-3xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-neutral-400">
            Point System
          </p>
          <ul className="mt-2 divide-y divide-black/5">
            {EARNERS.map((e) => (
              <li key={e.label} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-neutral-600">{e.label}</span>
                <span className="shrink-0 font-bold text-amber-600">+{e.points}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            Isang beses lang binibilang ang bawat action — hindi mapapadami ang points sa pag-like
            at pag-unlike.
          </p>
        </div>
      </div>

      <SectionLink href="/#features">Full feature tour on the landing page</SectionLink>
    </>
  )
}
