import { redirect } from 'next/navigation'

import { BrandMark } from '@/components/Branding'
import { LoginForm } from '@/components/forms'
import { ProductionCredit } from '@/components/ProductionCredit'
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
    <main className="auth-screen flex min-h-dvh flex-col px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:py-8">
      <div className="flex flex-1 items-center justify-center">
        <div className="animate-page-in auth-card w-full max-w-sm">
          <div className="mx-auto mb-1.5 w-fit">
            <BrandMark size="md" />
          </div>
          <h1 className="mt-2 text-center text-base font-semibold text-neutral-900">
            Log in to your account.
          </h1>
          <div className="mt-4">
            <LoginForm next={safeNext ?? undefined} />
          </div>
        </div>
      </div>
      <ProductionCredit className="mt-8" />
    </main>
  )
}
