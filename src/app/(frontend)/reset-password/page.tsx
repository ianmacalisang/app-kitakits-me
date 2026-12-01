import Link from 'next/link'
import { redirect } from 'next/navigation'

import { BrandMark } from '@/components/Branding'
import { ResetPasswordForm } from '@/components/forms'
import { ProductionCredit } from '@/components/ProductionCredit'
import { getCurrentUser } from '@/lib/auth'

export const metadata = { title: 'Reset password' }

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const user = await getCurrentUser()
  if (user) redirect('/home')

  const { token } = await searchParams

  return (
    <main className="auth-screen flex min-h-dvh flex-col px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:py-8">
      <div className="flex flex-1 items-center justify-center">
        <div className="animate-page-in auth-card w-full max-w-sm">
          <div className="mx-auto mb-1.5 w-fit">
            <BrandMark size="lg" />
          </div>
          <h1 className="mt-4 text-center text-base font-semibold text-neutral-900">
            Choose a new password
          </h1>
          <div className="mt-4">
            {token ? (
              <ResetPasswordForm token={token} />
            ) : (
              <div className="flex flex-col gap-3">
                <p
                  role="alert"
                  className="rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-sm text-red-600"
                >
                  That reset link is invalid. Request a new one.
                </p>
                <p className="text-center text-sm text-neutral-500">
                  <Link
                    href="/forgot-password"
                    className="font-medium text-accent-700 hover:underline"
                  >
                    Request a reset link
                  </Link>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
      <ProductionCredit className="mt-8" />
    </main>
  )
}
