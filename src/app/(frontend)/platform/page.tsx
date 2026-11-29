import type { Metadata } from 'next'

import { CategoryChip } from '@/components/CategoryChip'
import { CheckIcon, ImageIcon } from '@/components/icons'
import { DemoLikeButton } from '@/components/PlatformDemos'
import { getSiteSettings } from '@/lib/settings'

import { SectionHeading, SectionLink } from './shared'

export const metadata: Metadata = { title: 'About' }

export default async function PlatformOverviewPage() {
  const settings = await getSiteSettings()
  const app = settings.appName

  return (
    <>
      <SectionHeading title="Ano ang platform na ito?">
        {app} is social media the way it used to feel — chronological, personal, at walang
        nagddecide kung ano ang dapat mong makita.
      </SectionHeading>
      <div className="mt-4 space-y-3 text-sm leading-relaxed text-neutral-600">
        <p>
          Kinuha namin ang maganda sa lumang internet — profiles, testimonials, tambayan — at
          tinanggal ang nakakapagod. Ikaw at ang kwento mo lang; walang persona na kailangang
          i-build, walang audience na kailangang i-perform-an.
        </p>
        <p>
          Posts are called <em className="font-medium not-italic text-neutral-800">kwento</em> —
          Tagalog for &ldquo;story&rdquo; — kasi iyon talaga sila: mga kwento ng tropa, hindi
          content na ginawa para sa algorithm.
        </p>
      </div>

      {/* Mock kwento card — the like button actually works, same rail as
          the real post card. */}
      <article className="glass mt-5 rounded-3xl p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent-400 to-accent-600 text-sm font-bold text-white ring-1 ring-accent-900/10">
            C
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold leading-tight text-neutral-800">
              Crisostomo Ibarra
            </span>
            <span className="block truncate text-xs leading-tight text-neutral-500">
              @crisostomoibarra · 2h
            </span>
          </span>
          <CategoryChip category="kwento" />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-neutral-700">
          Walang algorithm dito, walang arte — kwento lang. Parang internet dati. Tambay tayo!
        </p>
        <div className="relative mt-3 flex h-28 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-accent-400/50 via-accent-300/40 to-accent-300/40 text-accent-700/50">
          <ImageIcon className="h-6 w-6" />
        </div>
        <DemoLikeButton />
      </article>
      <p className="mt-2 text-center text-xs text-neutral-400">
        Subukan mo — pwede mong i-like ang kwento.
      </p>

      <ul className="mt-5 flex flex-wrap gap-2">
        {['Libre forever', 'Walang ads', 'Walang trackers', 'Chronological feed'].map((chip) => (
          <li
            key={chip}
            className="inline-flex items-center gap-1.5 rounded-full bg-accent-500/10 px-3 py-1.5 text-xs font-semibold text-accent-700 ring-1 ring-inset ring-accent-500/20"
          >
            <CheckIcon className="h-3 w-3" />
            {chip}
          </li>
        ))}
      </ul>
      <SectionLink href="/discover">Explore the community</SectionLink>
    </>
  )
}
