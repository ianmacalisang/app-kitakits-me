import { redirect } from 'next/navigation'

import { BrandMark } from '@/components/Branding'
import { RegisterForm } from '@/components/forms'
import { ProductionCredit } from '@/components/ProductionCredit'
import { getCurrentUser } from '@/lib/auth'
import { safeConnectPath } from '@/lib/connect-path'
import { getSiteSettings } from '@/lib/settings'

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

  const settings = await getSiteSettings()

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="animate-page-in w-full max-w-sm">
        <div className="mx-auto mb-2 w-fit">
          <BrandMark size="lg" />
        </div>
        <p className="mt-0.5 text-center text-xs text-neutral-400">{settings.heroTagline}</p>
        <div className="glass mt-4 rounded-3xl p-5 sm:p-6">
          <h2 className="mb-4 text-center text-sm font-semibold text-neutral-700">
            {settings.registerPrompt}
          </h2>
          <RegisterForm next={safeNext ?? undefined} initialUsername={initialUsername} />
        </div>
        <ProductionCredit className="mt-6" />
      </div>
    </main>
  )
}
