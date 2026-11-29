import type { Metadata } from 'next'

import { Avatar } from '@/components/Avatar'
import { ArrowUpRightIcon } from '@/components/icons'
import { getSiteSettings } from '@/lib/settings'
import { getTeamMembers } from '@/lib/team'

import { SectionHeading } from '../shared'

export const metadata: Metadata = { title: 'Team' }

export default async function PlatformTeamPage() {
  const [settings, team] = await Promise.all([getSiteSettings(), getTeamMembers()])

  return (
    <>
      <SectionHeading title="Ang team">Ang mga tao sa likod ng {settings.appName}.</SectionHeading>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {team.map((member) => (
          <div
            key={member.id}
            className="glass group relative overflow-hidden rounded-3xl px-5 pb-5 pt-8 text-center transition-all duration-200 hover:-translate-y-1 hover:border-accent-300/60 hover:shadow-xl hover:shadow-accent-600/10"
          >
            {/* Soft accent wash behind the avatar + the FeatureCard-style
                glow that fades in on hover. */}
            <span
              className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-accent-400/15 to-transparent"
              aria-hidden="true"
            />
            <span
              className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-accent-400/0 blur-2xl transition-colors duration-300 group-hover:bg-accent-400/20"
              aria-hidden="true"
            />

            <span className="relative mx-auto block w-fit rounded-full bg-white p-1 shadow-md ring-1 ring-black/5">
              <Avatar src={member.photoUrl} name={member.name} size="xl" />
            </span>
            <p className="relative mt-4 truncate text-base font-bold tracking-tight text-neutral-900">
              {member.name}
            </p>
            {member.role && (
              <p className="relative mt-2">
                <span className="inline-flex items-center rounded-full bg-accent-500/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-widest text-accent-700 ring-1 ring-inset ring-accent-500/20">
                  {member.role}
                </span>
              </p>
            )}
            {member.bio && (
              <p className="relative mt-3 text-sm leading-relaxed text-neutral-600">{member.bio}</p>
            )}
            {member.links.length > 0 && (
              <ul className="relative mt-4 flex flex-wrap justify-center gap-1.5 border-t border-black/5 pt-4">
                {member.links.map((link) => (
                  <li key={link.url}>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-black/5 px-2.5 py-1 text-[11px] font-semibold text-neutral-600 transition-colors hover:border-accent-500/30 hover:bg-accent-500/10 hover:text-accent-700"
                    >
                      {link.label}
                      <ArrowUpRightIcon className="h-3 w-3" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </>
  )
}
