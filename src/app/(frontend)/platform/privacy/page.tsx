import type { Metadata } from 'next'

import { CheckIcon } from '@/components/icons'
import { PrivacyToggles, VisibilityDemo } from '@/components/PlatformDemos'

import { SectionHeading, SectionLink } from '../shared'

export const metadata: Metadata = { title: 'Privacy' }

export default function PlatformPrivacyPage() {
  return (
    <>
      <SectionHeading title="Ikaw ang bahala sa privacy mo">
        Every post has a visibility level, at ikaw ang pumipili kung sino ang nakakakita.
      </SectionHeading>

      {/* Working demos — the picker and toggles behave like the real
          controls inside the app. */}
      <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-accent-600">
        Sino ang makakakita — kada post
      </p>
      <div className="mt-3">
        <VisibilityDemo />
      </div>

      <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-accent-600">
        Account controls
      </p>
      <div className="mt-3">
        <PrivacyToggles />
      </div>
      <p className="mt-2 text-xs text-neutral-400">
        Subukan mo — working demos ng tunay na controls sa app.
      </p>

      <ul className="mt-5 space-y-1.5 text-sm text-neutral-600">
        {[
          'Public, followers, o mutuals lang — kada post',
          'Private profiles at kontrolado kung sino ang pwedeng mag-mail',
          'Testimonials go through your approval bago lumabas',
          'Block anyone you don’t want to interact with',
          'Delete your posts, comments, at mail anytime',
        ].map((item) => (
          <li key={item} className="flex items-start gap-2.5">
            <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" />
            {item}
          </li>
        ))}
      </ul>
      <SectionLink href="/privacy">Basahin ang buong Privacy Policy</SectionLink>
    </>
  )
}
