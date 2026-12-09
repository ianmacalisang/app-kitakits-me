import Link from 'next/link'
import { redirect } from 'next/navigation'

import { AuthShell } from '@/components/AuthShell'
import { ResetPasswordForm } from '@/components/forms'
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
    <AuthShell
      title="Pumili ng bagong password"
      subtitle="Gumamit ng password na hindi mo pa nagagamit sa ibang site."
      aside={{
        eyebrow: 'Account recovery',
        title: 'Halos tapos na.',
        body: 'Pagka-save ng bagong password, pwede ka nang mag-log in ulit at bumalik sa feed mo.',
      }}
    >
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
            <Link href="/forgot-password" className="font-medium text-accent-700 hover:underline">
              Request a reset link
            </Link>
          </p>
        </div>
      )}
    </AuthShell>
  )
}
