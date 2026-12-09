import { redirect } from 'next/navigation'

import { AuthShell } from '@/components/AuthShell'
import { ForgotPasswordForm } from '@/components/forms'
import { getCurrentUser } from '@/lib/auth'

export const metadata = { title: 'Forgot password' }

export default async function ForgotPasswordPage() {
  const user = await getCurrentUser()
  if (user) redirect('/home')

  return (
    <AuthShell
      title="Nakalimutan ang password?"
      subtitle="Ilagay ang email ng account mo at papadalhan ka namin ng reset link."
      aside={{
        eyebrow: 'Account recovery',
        title: 'Walang problema — balik ka agad.',
        body: 'Mag-e-expire ang reset link pagkalipas ng isang oras, kaya i-check agad ang inbox mo (at ang spam folder).',
      }}
    >
      <ForgotPasswordForm />
    </AuthShell>
  )
}
