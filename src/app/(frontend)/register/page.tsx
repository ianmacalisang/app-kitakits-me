import { redirect } from 'next/navigation'

import { AuthShell } from '@/components/AuthShell'
import { RegisterForm } from '@/components/forms'
import { getCurrentUser } from '@/lib/auth'
import { safeConnectPath } from '@/lib/connect-path'

export const metadata = { title: 'Register' }

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; username?: string }>
}) {
  const { next, username } = await searchParams
  const safeNext = safeConnectPath(next)
  // Landing "claim your handle" deep-links here with a prefilled username.
  const initialUsername = username && /^[a-zA-Z0-9_]{3,30}$/.test(username) ? username : undefined

  const user = await getCurrentUser()
  if (user) redirect(safeNext ?? '/home')

  return (
    <AuthShell
      hideSubtitleOnMobile
      title={initialUsername ? `Claim mo na si @${initialUsername}` : 'Gumawa ng account'}
      subtitle="Libre forever · Walang ads · Isang minuto lang"
      aside={{
        eyebrow: 'Sumali sa tropa',
        title: (
          <>
            Ang corner mo sa internet,{' '}
            <span className="bg-gradient-to-r from-rose-400 via-amber-300 to-sky-400 bg-clip-text text-transparent">
              nagsisimula sa @
            </span>
          </>
        ),
        body: 'Social media na para sa’yo ulit — walang algorithm, walang persona. Ikaw at ang kwento mo lang.',
      }}
    >
      <RegisterForm next={safeNext ?? undefined} initialUsername={initialUsername} />
    </AuthShell>
  )
}
