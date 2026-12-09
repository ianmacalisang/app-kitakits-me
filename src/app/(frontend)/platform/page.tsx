import type { Metadata } from 'next'
import Link from 'next/link'

import { Avatar } from '@/components/Avatar'
import { CategoryChip } from '@/components/CategoryChip'
import { ArrowUpRightIcon } from '@/components/icons'
import { DemoLikeButton } from '@/components/PlatformDemos'
import { MoodEmbed } from '@/components/PostEmbeds'
import { CATEGORY_TINTS } from '@/lib/categories'
import { PLATFORM_FEE_PERCENT } from '@/lib/creatorSubs'
import { getSiteSettings } from '@/lib/settings'

import { FactGrid, SECTIONS, SectionHeading, SectionLink, Steps, SubHeading } from './shared'

export const metadata: Metadata = { title: 'About' }

const GETTING_STARTED = [
  {
    title: 'Gumawa ng account',
    description: 'Pumili ng name at @handle — libre at isang minuto lang.',
  },
  {
    title: 'Ayusin ang profile',
    description: 'Avatar, cover, bio, at links. Ikaw ang pipili kung public ang @handle page mo.',
  },
  {
    title: 'I-follow ang tropa',
    description: 'Hanapin sila sa Discover o i-scan ang QR nila kapag magkasama kayo.',
  },
  {
    title: 'Mag-kwento at tumambay',
    description: 'Mag-post, mag-mail, at sumali sa hangouts kasama ang mutuals mo.',
  },
]

export default async function PlatformOverviewPage() {
  const settings = await getSiteSettings()
  const app = settings.appName

  const facts = [
    { label: 'Presyo', value: '₱0', note: 'Libre ang buong core app — forever.' },
    { label: 'Feed', value: 'Chronological', note: 'Ayon sa oras, hindi ayon sa algorithm.' },
    { label: 'Ads at trackers', value: 'Wala', note: 'Hindi namin binebenta ang data mo.' },
    { label: 'Hangouts', value: 'Mutuals lang', note: 'Live rooms na may knock-to-enter.' },
    { label: 'Privacy', value: 'Kada post', note: 'Public, followers, o mutuals lang.' },
    {
      label: 'Creators',
      value: `${100 - PLATFORM_FEE_PERCENT}% sa’yo`,
      note: `${PLATFORM_FEE_PERCENT}% lang ang platform fee sa subscriptions.`,
    },
  ]

  return (
    <>
      <SectionHeading eyebrow="Overview" title="Ano ang platform na ito?">
        {app} is social media the way it used to feel — chronological, personal, at walang
        nagdedecide kung ano ang dapat mong makita.
      </SectionHeading>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-3 text-sm leading-relaxed text-neutral-600 sm:text-[15px]">
          <p>
            Kinuha namin ang maganda sa lumang internet — profiles, testimonials, tambayan — at
            tinanggal ang nakakapagod. Ikaw at ang kwento mo lang; walang persona na kailangang
            i-build, walang audience na kailangang i-perform-an.
          </p>
          <p>
            Posts are called <em className="font-semibold not-italic text-neutral-900">kwento</em> —
            Tagalog for &ldquo;story&rdquo; — kasi iyon talaga sila: mga kwento ng tropa, hindi
            content na ginawa para sa algorithm. Bawat kwento may category, at ang ilan may sariling
            feature — mood, poll, mapa, o kanta.
          </p>
        </div>

        {/* Mock kwento — the like button actually works, same rail as the real card */}
        <div>
          <article className={`glass rounded-3xl p-4 ${CATEGORY_TINTS.rose.card}`}>
            <div className="flex items-center gap-2.5">
              <Avatar name="Crisostomo Ibarra" size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold leading-tight text-neutral-800">
                  Crisostomo Ibarra
                </span>
                <span className="block truncate text-xs leading-tight text-neutral-500">
                  @crisostomoibarra · 2h
                </span>
              </span>
              <CategoryChip category="feels" />
            </div>
            <MoodEmbed
              mood="grateful"
              content="Walang algorithm dito, walang arte — kwento lang. Parang internet dati. Tambay tayo!"
            />
            <DemoLikeButton />
          </article>
          <p className="mt-2 text-center text-xs text-neutral-400">
            Subukan mo — pwede mong i-like ang kwento.
          </p>
        </div>
      </div>

      <SubHeading eyebrow="Sa isang tingin" title={`Ang ${app} in six facts`} />
      <FactGrid facts={facts} />

      <SubHeading eyebrow="Paano magsimula" title="Apat na hakbang lang" />
      <Steps steps={GETTING_STARTED} />

      {/* Directory — every other page in the guide, as cards */}
      <SubHeading eyebrow="Sa gabay na ito" title="Saan mo gustong magsimula?" />
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {SECTIONS.slice(1).map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="glass group flex items-center justify-between gap-3 rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:shadow-lg"
          >
            <span className="min-w-0">
              <span className="block text-sm font-bold text-neutral-900">{section.label}</span>
              <span className="block truncate text-xs text-neutral-500">{section.description}</span>
            </span>
            <ArrowUpRightIcon className="h-4 w-4 shrink-0 text-neutral-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>

      <SectionLink href="/discover">Explore the community</SectionLink>
    </>
  )
}
