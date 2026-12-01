import { redirect } from 'next/navigation'

import { BrandMark } from '@/components/Branding'
import { RegisterForm } from '@/components/forms'
import { ProductionCredit } from '@/components/ProductionCredit'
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
    <main className="auth-screen flex min-h-dvh flex-col px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:py-8">
      <div className="flex flex-1 items-center justify-center">
        <div className="animate-page-in auth-card w-full max-w-sm">
          <div className="mx-auto mb-1.5 w-fit">
            <BrandMark size="lg" />
          </div>
          <h1 className="mt-4 text-center text-base font-semibold text-neutral-900">
            Create your account
          </h1>
          <div className="mt-4">
            <RegisterForm next={safeNext ?? undefined} initialUsername={initialUsername} />
          </div>
        </div>
      </div>
      <ProductionCredit className="mt-8" />
    </main>
  )
}
