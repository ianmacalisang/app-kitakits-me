import type { Metadata } from 'next'

import { MicIcon } from '@/components/icons'
import { KnockDemo } from '@/components/PlatformDemos'
import { getCurrentUser } from '@/lib/auth'

import { CheckList, Faq, HANGOUTS, SectionHeading, SectionLink, Steps, SubHeading } from '../shared'

export const metadata: Metadata = { title: 'Hangouts' }

const HOW_IT_WORKS = [
  {
    title: 'Mag-host o maghanap',
    description: 'Magbukas ng room, o tingnan kung sino sa mutuals mo ang live.',
  },
  {
    title: 'Mag-knock',
    description: 'I-tap ang Knock sa room ng mutual mo para humingi ng pasok.',
  },
  {
    title: 'Papasukin ng host',
    description: 'Ang host ang pumipili kung sino ang sasali — walang auto-join.',
  },
  { title: 'Tambay na', description: 'Kantahan, laro, at kwentuhan — naka-mic ang lahat.' },
]

const FAQS = [
  {
    q: 'Sino ang pwedeng pumasok sa hangout ko?',
    a: 'Mutuals lang — mga taong fina-follow mo at nagfo-follow din sa’yo. Kailangan pa rin nilang mag-knock, at ikaw ang magpapasok.',
  },
  {
    q: 'May video ba?',
    a: 'Wala — voice lang ang hangouts. Live ang usapan, parang magkakatabi lang kayo, walang camera na kailangan.',
  },
  {
    q: 'Kailangan bang naka-mic ako?',
    a: 'Hindi. Ikaw ang bahala kung kailan bubuksan ang mic mo habang nasa room.',
  },
  {
    q: 'May points ba ang mga laro?',
    a: 'Oo — ang panalo sa Unggoy-Unggoy at Never Have I Ever ay may points para sa level mo.',
  },
]

export default async function PlatformHangoutsPage() {
  const user = await getCurrentUser()

  return (
    <>
      <SectionHeading eyebrow="Hangouts" title="Hangouts — ang tambayan">
        Live rooms para sa mutuals mo, lahat naka-mic — parang magkakatabi lang kayo. Apat na laro
        at activities, isang tap lang ang pasok.
      </SectionHeading>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {HANGOUTS.map(({ title, tag, tagClass, description, cover }) => (
          <div
            key={title}
            className="glass group overflow-hidden rounded-[1.75rem] p-2 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-neutral-900/10"
          >
            {/* Cover — the room's in-app gradient, shrunk to a card banner */}
            <div
              className={`relative h-28 overflow-hidden rounded-[1.25rem] bg-gradient-to-br ${cover}`}
            >
              <span
                aria-hidden
                className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.07)_1px,transparent_1px)] bg-[size:18px_18px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]"
              />
              <span
                aria-hidden
                className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/40 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110"
              >
                <MicIcon className="h-5 w-5" />
              </span>
            </div>
            <div className="px-3 pb-3 pt-4">
              <span className="flex items-center gap-2">
                <span className="truncate text-[15px] font-bold tracking-tight text-neutral-900">
                  {title}
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${tagClass}`}
                >
                  {tag}
                </span>
              </span>
              <p className="mt-1.5 text-[13px] leading-relaxed text-neutral-500">{description}</p>
            </div>
          </div>
        ))}
      </div>

      <SubHeading eyebrow="Paano pumasok" title="Knock, hintayin si host, tambay" />
      <Steps steps={HOW_IT_WORKS} />
      <div className="mt-4">
        <KnockDemo />
      </div>
      <p className="mt-2 text-xs text-neutral-400">
        Subukan mo — i-knock ang room at hintayin ang host.
      </p>

      <SubHeading eyebrow="Ligtas na tambayan" />
      <CheckList
        className="mt-3"
        items={[
          'Mutuals lang ang nakakapasok — walang random na tao',
          'Knock ka lang — host ang pumipili kung sino sasali',
          'Voice lang, walang camera — live ang usapan',
        ]}
      />

      <SubHeading eyebrow="Mga tanong" title="Hangouts FAQ" />
      <Faq items={FAQS} />

      <SectionLink href={user ? '/explore?tab=hangouts' : '/register'}>
        {user ? 'Tambay na sa Hangouts' : 'Join to enter a hangout'}
      </SectionLink>
    </>
  )
}
