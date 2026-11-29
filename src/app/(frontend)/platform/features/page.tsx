import type { Metadata } from 'next'
import Link from 'next/link'

import { ArrowUpRightIcon } from '@/components/icons'

import { FEATURES, SectionHeading, SectionLink } from '../shared'

export const metadata: Metadata = { title: 'Features' }

export default function PlatformFeaturesPage() {
  return (
    <>
      <SectionHeading title="Ano ang pwede mong gawin">
        Lahat ng gusto mo sa social media — posting, mail, search, profile, testimonials — minus
        ang algorithm, ads, at trackers.
      </SectionHeading>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {FEATURES.map(({ icon: Icon, title, description, href, linkLabel, preview }) => (
          <div
            key={title}
            className="glass group relative overflow-hidden rounded-2xl p-4 transition-all duration-200 hover:-translate-y-1 hover:border-accent-300/60 hover:shadow-xl hover:shadow-accent-600/10"
          >
            <span
              className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-accent-400/0 blur-2xl transition-colors duration-300 group-hover:bg-accent-400/20"
              aria-hidden="true"
            />
            <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-accent-500/10 text-accent-600 ring-1 ring-inset ring-accent-500/15">
              <Icon className="h-4 w-4" />
            </span>
            <h3 className="relative mt-2.5 text-sm font-semibold text-neutral-800">{title}</h3>
            <p className="relative mt-1 text-[13px] leading-relaxed text-neutral-500">
              {description}
            </p>
            <div
              className="relative mt-3 h-28 overflow-hidden rounded-xl border border-neutral-200/60 bg-white/50 p-2.5"
              aria-hidden="true"
            >
              {preview}
            </div>
            {href && (
              <p className="relative mt-2.5 text-xs">
                <Link
                  href={href}
                  className="inline-flex items-center gap-0.5 font-semibold text-accent-700 hover:underline"
                >
                  {linkLabel}
                  <ArrowUpRightIcon className="h-3 w-3" />
                </Link>
              </p>
            )}
          </div>
        ))}
      </div>
      <SectionLink href="/#features">Full feature tour on the landing page</SectionLink>
    </>
  )
}
