import type { Metadata } from 'next'

import { CheckIcon, SparklesIcon, XIcon } from '@/components/icons'
import { getSiteSettings } from '@/lib/settings'

import { PRINCIPLES, SectionHeading, SectionLink, YOU_GET } from '../shared'

export const metadata: Metadata = { title: 'Principles' }

export default async function PlatformPrinciplesPage() {
  const settings = await getSiteSettings()

  return (
    <>
      <SectionHeading title="Ang promise ng platform">
        Kinuha namin ang maganda sa social media at tinanggal ang nakakapagod.
      </SectionHeading>

      {/* The manifesto — what we left behind vs. what you get. */}
      <div className="relative mt-4 grid gap-3 md:grid-cols-2">
        <div className="glass rounded-3xl p-5">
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
              <li
                key={item}
                className="flex items-start gap-3 py-2.5 text-sm text-neutral-500"
              >
                <XIcon className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="glass rounded-3xl p-5 ring-2 ring-accent-500/25">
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
              <li
                key={item}
                className="flex items-start gap-3 py-2.5 text-sm text-neutral-700"
              >
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* "VS" badge straddling the two columns on desktop */}
        <span
          className="absolute left-1/2 top-1/2 z-10 hidden h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-neutral-800 text-[11px] font-bold text-white shadow-lg md:flex"
          aria-hidden="true"
        >
          VS
        </span>
      </div>

      <SectionLink href="/terms">Read the Terms of Service</SectionLink>
    </>
  )
}
