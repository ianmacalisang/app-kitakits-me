import type { Metadata } from 'next'

import { Avatar } from '@/components/Avatar'
import { ExternalLink } from '@/components/ExternalLink'
import { ArrowUpRightIcon } from '@/components/icons'
import { getSiteSettings } from '@/lib/settings'
import { getTeamMembers } from '@/lib/team'

import { SectionHeading } from '../shared'

export const metadata: Metadata = { title: 'Team' }

export default async function PlatformTeamPage() {
  const [settings, team] = await Promise.all([getSiteSettings(), getTeamMembers()])

  return (
    <>
      <SectionHeading eyebrow="Team" title="Ang team">
        Ang mga tao sa likod ng {settings.appName} — maliit na team na gumagawa ng social media na
        gusto rin naming gamitin.
      </SectionHeading>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {team.map((member) => (
          <div
            key={member.id}
            className="glass group relative overflow-hidden rounded-[1.75rem] px-5 pb-5 pt-10 text-center transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-neutral-900/10"
          >
            {/* Banner in the category hues behind the avatar */}
            <span
              className="absolute inset-x-2 top-2 h-20 rounded-[1.25rem] bg-gradient-to-r from-rose-300/50 via-amber-200/50 to-sky-300/50"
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
                <span className="inline-flex items-center rounded-full bg-neutral-900 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-widest text-white">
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
                    <ExternalLink
                      href={link.url}
                      className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-black/5 px-2.5 py-1 text-[11px] font-semibold text-neutral-600 transition-colors hover:border-black/20 hover:bg-white hover:text-neutral-900"
                    >
                      {link.label}
                      <ArrowUpRightIcon className="h-3 w-3" />
                    </ExternalLink>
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
