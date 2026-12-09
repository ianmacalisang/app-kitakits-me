import { redirect } from 'next/navigation'

import { AuthShell } from '@/components/AuthShell'
import { LoginForm } from '@/components/forms'
import { getCurrentUser } from '@/lib/auth'
import { safeConnectPath } from '@/lib/connect-path'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Log in' }

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await searchParams
  const safeNext = safeConnectPath(next)

  const user = await getCurrentUser()
  if (user) redirect(safeNext ?? '/home')

  return (
    <AuthShell
      hideSubtitleOnMobile
      title="Welcome back!"
      subtitle="Log in para makita ang mga bagong kwento ng tropa mo."
      aside={{
        eyebrow: 'Maligayang pagbabalik',
        title: 'May bagong kwento ang tropa mo.',
        body: 'Chronological ang feed mo — kaya kung ano ang huling na-post, iyon ang una mong makikita.',
      }}
    >
      <LoginForm next={safeNext ?? undefined} />
    </AuthShell>
  )
}
