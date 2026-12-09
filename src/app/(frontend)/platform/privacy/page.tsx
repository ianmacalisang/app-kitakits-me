import type { Metadata } from 'next'

import {
  EyeIcon,
  LockIcon,
  QuoteIcon,
  SearchIcon,
  TrashIcon,
  UserIcon,
  UsersIcon,
  CommentIcon,
} from '@/components/icons'
import { PrivacyToggles, VisibilityDemo } from '@/components/PlatformDemos'

import { CheckList, Faq, SectionHeading, SectionLink, SubHeading } from '../shared'

export const metadata: Metadata = { title: 'Privacy' }

// Every control a member has, with its real options and default — mirrors
// the Users collection fields and the composer's visibility picker.
const CONTROLS = [
  {
    icon: UsersIcon,
    name: 'Post visibility',
    where: 'Kada post',
    options: 'Public · Followers · Mutuals · Subscribers (creators) — may sariling default ka rin',
    fallback: 'Public',
  },
  {
    icon: LockIcon,
    name: 'Private account',
    where: 'Settings',
    options: 'On · Off',
    fallback: 'Off',
  },
  {
    icon: SearchIcon,
    name: 'Lumabas sa search at suggestions',
    where: 'Settings',
    options: 'On · Off',
    fallback: 'On',
  },
  {
    icon: UserIcon,
    name: 'Public @handle page',
    where: 'Settings',
    options: 'On · Off',
    fallback: 'Off',
  },
  {
    icon: CommentIcon,
    name: 'Sino ang pwedeng mag-comment',
    where: 'Settings',
    options: 'Everyone · Followers · Off',
    fallback: 'Everyone',
  },
  {
    icon: QuoteIcon,
    name: 'Sino ang pwedeng mag-testimonial',
    where: 'Settings',
    options: 'Everyone · Followers · Off',
    fallback: 'Everyone',
  },
  {
    icon: EyeIcon,
    name: '“Who viewed your profile”',
    where: 'Settings',
    options: 'On · Off — opt-in, both ways',
    fallback: 'Off',
  },
  {
    icon: TrashIcon,
    name: 'Delete account',
    where: 'Settings',
    options: 'Permanent — kasama ang posts mo',
    fallback: '—',
  },
]

const FAQS = [
  {
    q: 'Makikita ba ng mga hindi naka-login ang posts ko?',
    a: 'Public posts lang. Ang Followers, Mutuals, at Subscribers posts ay para lang sa mga naka-login na pasok sa audience na pinili mo.',
  },
  {
    q: 'Paano gumagana ang “Who viewed your profile”?',
    a: 'Opt-in at patas: kapag naka-on, makikita mo kung sino ang tumingin sa profile mo — at mare-record din ang mga pagtingin mo sa iba na naka-on din. Off ito by default.',
  },
  {
    q: 'Lalabas ba agad ang testimonial na isinulat sa akin?',
    a: 'Hindi — dadaan muna sa approval mo. Ikaw ang magdedesisyon kung ipapakita ito sa profile mo.',
  },
  {
    q: 'Binebenta ba ninyo ang data ko?',
    a: 'Hindi. Walang ads at walang trackers sa app, kaya walang dahilan para ibenta ang data mo.',
  },
]

export default function PlatformPrivacyPage() {
  return (
    <>
      <SectionHeading eyebrow="Privacy" title="Ikaw ang bahala sa privacy mo">
        Every post has a visibility level, at bawat account may controls kung sino ang nakakakita,
        nakaka-comment, at nakakahanap sa’yo.
      </SectionHeading>

      {/* Working demos — the picker and toggles behave like the real controls */}
      <div className="mt-6 grid gap-3 md:grid-cols-2">
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-neutral-400">
            Sino ang makakakita — kada post
          </p>
          <VisibilityDemo />
        </div>
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-neutral-400">
            Account controls
          </p>
          <PrivacyToggles />
        </div>
      </div>
      <p className="mt-2 text-xs text-neutral-400">
        Subukan mo — working demos ng tunay na controls sa app.
      </p>

      <SubHeading eyebrow="Lahat ng controls" title="Ano ang pwede mong i-set" />
      <div className="glass mt-4 overflow-hidden rounded-3xl">
        <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_5.5rem] gap-3 border-b border-black/5 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-widest text-neutral-400 sm:grid">
          <span>Setting</span>
          <span>Options</span>
          <span>Default</span>
        </div>
        <ul className="divide-y divide-black/5">
          {CONTROLS.map(({ icon: Icon, name, where, options, fallback }) => (
            <li
              key={name}
              className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_5.5rem] sm:items-center sm:gap-3"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-black/5 text-neutral-600">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-neutral-900">{name}</span>
                  <span className="block text-[11px] text-neutral-400">{where}</span>
                </span>
              </span>
              <span className="pl-11 text-xs text-neutral-600 sm:pl-0">{options}</span>
              <span className="pl-11 text-xs sm:pl-0">
                <span className="mr-1.5 text-neutral-400 sm:hidden">Default:</span>
                <span className="rounded-full bg-black/5 px-2 py-0.5 font-semibold text-neutral-700">
                  {fallback}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <SubHeading eyebrow="Ang pangako namin" />
      <CheckList
        className="mt-3 sm:grid-cols-2"
        items={[
          'Walang ads at walang third-party trackers',
          'Hindi namin binebenta ang data mo',
          'Testimonials dadaan muna sa approval mo',
          'Pwede mong i-report ang posts na lumalabag sa rules',
          'Pwede mong i-delete ang posts at comments mo anytime',
          'Pwede mong burahin ang buong account mo',
        ]}
      />

      <SubHeading eyebrow="Mga tanong" title="Privacy FAQ" />
      <Faq items={FAQS} />

      <SectionLink href="/privacy">Basahin ang buong Privacy Policy</SectionLink>
    </>
  )
}
