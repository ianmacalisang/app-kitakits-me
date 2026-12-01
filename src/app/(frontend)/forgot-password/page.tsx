import { redirect } from 'next/navigation'

import { BrandMark } from '@/components/Branding'
import { ForgotPasswordForm } from '@/components/forms'
import { ProductionCredit } from '@/components/ProductionCredit'
import { getCurrentUser } from '@/lib/auth'

export const metadata = { title: 'Forgot password' }

export default async function ForgotPasswordPage() {
  const user = await getCurrentUser()
  if (user) redirect('/home')

  return (
    <main className="auth-screen flex min-h-dvh flex-col px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:py-8">
      <div className="flex flex-1 items-center justify-center">
        <div className="animate-page-in auth-card w-full max-w-sm">
          <div className="mx-auto mb-1.5 w-fit">
            <BrandMark size="lg" />
          </div>
          <h1 className="mt-4 text-center text-base font-semibold text-neutral-900">
            Reset your password
          </h1>
          <p className="mt-1 text-center text-xs text-neutral-500">
            Enter your account email and we&apos;ll send you a reset link.
          </p>
          <div className="mt-4">
            <ForgotPasswordForm />
          </div>
        </div>
      </div>
      <ProductionCredit className="mt-8" />
    </main>
  )
}
