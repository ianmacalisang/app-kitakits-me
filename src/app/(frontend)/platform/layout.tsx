import Link from 'next/link'

import { LegalLink } from '@/components/LegalLink'

import { BrandMark } from '@/components/Branding'
import { PlatformNav } from '@/components/PlatformNav'
import { PrePaintTheme } from '@/components/PrePaintTheme'
import { PublicPageTheme } from '@/components/PublicPageTheme'
import { getCurrentUser } from '@/lib/auth'
import { getSiteSettings } from '@/lib/settings'

import { SECTIONS } from './shared'
import { ProductionCredit } from '@/components/ProductionCredit'

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const [user, settings] = await Promise.all([getCurrentUser(), getSiteSettings()])
  const app = settings.appName

  return (
    <main className="animate-page-in">
      {/* Public pages are always light — same treatment as the landing
          and Discover pages. */}
      <PrePaintTheme dark={false} />
      <PublicPageTheme theme="light" visitorTheme={user?.theme ?? 'light'} />

      <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" aria-label={app} className="flex w-fit items-center gap-2.5">
            <BrandMark size="sm" />
          </Link>
          {user ? (
            <Link href="/home" className="btn-primary rounded-full px-4 py-2 text-xs font-semibold">
              Balik sa feed
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="glass rounded-full px-4 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:text-neutral-900"
              >
                Log in
              </Link>
              <Link
                href="/register"
                className="btn-primary rounded-full px-4 py-2 text-xs font-semibold"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>

        {/* Page header */}
        <div className="mt-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-accent-600">
            About the platform
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-neutral-900 sm:text-4xl">
            {app} — social media na para sa&apos;yo ulit
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-500 sm:text-base">
            {settings.heroTagline}. These pages cover what {app} is, what you can do here, the
            principles behind it, and who builds it.
          </p>
        </div>

        <div className="mt-8 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
          {/* Side navigation — sticky on lg+, a horizontal rail on mobile */}
          <aside className="mb-8 border-b border-black/5 pb-4 lg:sticky lg:top-8 lg:mb-0 lg:self-start lg:border-b-0 lg:pb-0">
            <PlatformNav items={SECTIONS} />
          </aside>

          <article className="min-w-0">{children}</article>
        </div>

        <p className="mt-10 text-center text-xs text-neutral-400">
          <LegalLink href="/privacy" className="font-medium text-neutral-500 hover:text-neutral-900">
            Privacy
          </LegalLink>
          {' · '}
          <LegalLink href="/terms" className="font-medium text-neutral-500 hover:text-neutral-900">
            Terms
          </LegalLink>
          {' · '}
          <Link href="/" className="font-medium text-neutral-500 hover:text-neutral-900">
            Back to home
          </Link>
        </p>
        <ProductionCredit className="mt-4" />
      </div>
    </main>
  )
}
