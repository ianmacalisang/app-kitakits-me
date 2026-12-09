import type { Metadata } from 'next'
import Link from 'next/link'

import { CheckIcon, ChevronRightIcon, SparklesIcon, XIcon } from '@/components/icons'
import { PLATFORM_FEE_PERCENT } from '@/lib/creatorSubs'
import { getSiteSettings } from '@/lib/settings'

import { PRINCIPLES, SectionHeading, SectionLink, SubHeading, YOU_GET } from '../shared'

export const metadata: Metadata = { title: 'Principles' }

// The ideas behind the product decisions — short, concrete, checkable.
const BELIEFS = [
  {
    title: 'Ikaw ang may hawak ng feed',
    body: 'Ang makikita mo ay ang mga fina-follow mo, ayon sa oras. Walang “For You” na nagtatago ng kwento ng kaibigan mo.',
  },
  {
    title: 'Kaibigan, hindi audience',
    body: 'Mutuals ang nasa gitna — hangouts, testimonials, at visibility settings ay ginawa para sa totoong circle mo.',
  },
  {
    title: 'Hindi namin binebenta ang oras mo',
    body: 'Walang ads kaya hindi namin kailangang pahabain ang oras mo sa app. Supporters at creators ang nagpapaandar dito.',
  },
]

export default async function PlatformPrinciplesPage() {
  const settings = await getSiteSettings()

  return (
    <>
      <SectionHeading eyebrow="Principles" title="Ang promise ng platform">
        Kinuha namin ang maganda sa social media at tinanggal ang nakakapagod.
      </SectionHeading>

      {/* The manifesto — what we left behind vs. what you get */}
      <div className="relative mt-6 grid gap-3 md:grid-cols-2">
        <div className="glass rounded-[1.75rem] p-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-neutral-500/10 text-neutral-400">
              <XIcon className="h-4 w-4" />
            </span>
            <h3 className="text-xs font-semibold uppercase tracking-widest text-neutral-400">
              Ang mga iniwan natin
            </h3>
          </div>
          <ul className="mt-3 divide-y divide-black/5">
            {PRINCIPLES.map((item) => (
              <li key={item} className="flex items-start gap-3 py-2.5 text-sm text-neutral-500">
                <XIcon className="mt-0.5 h-4 w-4 shrink-0 text-neutral-300" />
                <span className="line-through decoration-neutral-300">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative overflow-hidden rounded-[1.75rem] bg-neutral-950 p-5 text-white shadow-xl shadow-neutral-950/20">
          <span
            aria-hidden
            className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-sky-500/30 blur-3xl"
          />
          <span
            aria-hidden
            className="absolute -bottom-12 -left-10 h-40 w-40 rounded-full bg-rose-500/25 blur-3xl"
          />
          <div className="relative flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white">
              <SparklesIcon className="h-4 w-4" />
            </span>
            <h3 className="text-xs font-semibold uppercase tracking-widest text-white/70">
              Ang makukuha mo sa {settings.appName}
            </h3>
          </div>
          <ul className="relative mt-3 divide-y divide-white/10">
            {YOU_GET.map((item) => (
              <li key={item} className="flex items-start gap-3 py-2.5 text-sm text-white/90">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* "VS" badge straddling the two columns on desktop */}
        <span
          className="absolute left-1/2 top-1/2 z-10 hidden h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[11px] font-bold text-neutral-900 shadow-lg ring-1 ring-black/5 md:flex"
          aria-hidden="true"
        >
          VS
        </span>
      </div>

      <SubHeading eyebrow="Ang pinaniniwalaan namin" title="Tatlong prinsipyo sa likod ng app" />
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {BELIEFS.map((belief, i) => (
          <div key={belief.title} className="glass rounded-[1.75rem] p-5">
            <span className="text-3xl font-extrabold tracking-tighter text-neutral-200">
              0{i + 1}
            </span>
            <p className="mt-2 text-sm font-bold tracking-tight text-neutral-900">{belief.title}</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-neutral-500">{belief.body}</p>
          </div>
        ))}
      </div>

      {/* How the lights stay on — the honest answer to "walang ads?" */}
      <SubHeading eyebrow="Paano kami kumikita" />
      <div className="glass mt-3 flex flex-col gap-4 rounded-[1.75rem] p-5 sm:flex-row sm:items-center">
        <p className="flex-1 text-sm leading-relaxed text-neutral-600">
          Sa dalawang paraan lang: optional na <strong className="text-neutral-900">Suki</strong> at{' '}
          <strong className="text-neutral-900">Alamat</strong> supporter subscriptions, at{' '}
          {PLATFORM_FEE_PERCENT}% na fee sa creator subscriptions. Walang ads, walang data deals.
        </p>
        <Link
          href="/platform/pricing"
          className="btn-primary inline-flex shrink-0 items-center gap-1 self-start rounded-full px-5 py-2.5 text-sm sm:self-auto"
        >
          Tingnan ang pricing
          <ChevronRightIcon className="h-4 w-4" />
        </Link>
      </div>

      <SectionLink href="/terms">Read the Terms of Service</SectionLink>
    </>
  )
}
