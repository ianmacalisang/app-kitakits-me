import Link from 'next/link'

import { LegalLink } from '@/components/LegalLink'

import { BrandMark } from '@/components/Branding'
import { ChevronRightIcon } from '@/components/icons'
import { PlatformNav, PlatformPager } from '@/components/PlatformNav'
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

      {/* Sticky glass header — the same pill as the landing page */}
      <header className="sticky top-0 z-40 mx-auto w-full max-w-5xl px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="glass flex items-center justify-between gap-3 rounded-full py-1.5 pl-2 pr-1.5">
          <Link href="/" aria-label={app} className="flex w-fit items-center gap-2.5">
            <BrandMark size="sm" />
          </Link>
          {user ? (
            <Link href="/home" className="btn-primary rounded-full px-4 py-2 text-xs font-semibold">
              Balik sa feed
            </Link>
          ) : (
            <div className="flex items-center gap-1">
              <Link
                href="/login"
                className="rounded-full px-4 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:bg-black/5 hover:text-neutral-900"
              >
                Log in
              </Link>
              <Link
                href="/register"
                className="btn-primary rounded-full px-4 py-2 text-xs font-semibold"
              >
                Sumali — libre
              </Link>
            </div>
          )}
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl px-4 pb-16">
        {/* Page header — backdrop grid and category-hue glows like the landing hero */}
        <div className="relative pb-2 pt-12 sm:pt-16">
          <div
            className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
            aria-hidden="true"
          >
            <span className="absolute inset-0 bg-[linear-gradient(to_right,rgba(0,0,0,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(0,0,0,0.04)_1px,transparent_1px)] bg-[size:26px_26px] [mask-image:radial-gradient(ellipse_70%_80%_at_20%_40%,black_10%,transparent_70%)]" />
            <span className="absolute -left-10 top-6 h-40 w-40 rounded-full bg-rose-300/25 blur-3xl" />
            <span className="absolute left-1/3 top-16 h-40 w-56 rounded-full bg-sky-300/25 blur-3xl" />
          </div>
          <p className="inline-flex items-center gap-2 rounded-full border border-black/5 bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-neutral-600 shadow-sm backdrop-blur">
            About the platform
          </p>
          <h1 className="mt-4 max-w-3xl text-balance text-4xl font-extrabold leading-[1.05] tracking-tighter text-neutral-950 sm:text-5xl">
            {app} — social media na{' '}
            <span className="bg-gradient-to-r from-rose-500 via-amber-500 to-sky-500 bg-clip-text text-transparent">
              para sa&apos;yo ulit
            </span>
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-neutral-500 sm:text-base">
            {settings.heroTagline.replace(/[.!?]+$/, '')}. Ito ang gabay sa {app} — kung ano ito,
            ano ang pwede mong gawin, paano namin pinoprotektahan ang privacy mo, magkano, at sino
            ang gumagawa.
          </p>
        </div>

        <div className="mt-8 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
          {/* Side navigation — sticky on lg+, a horizontal rail on mobile */}
          <aside className="mb-8 lg:sticky lg:top-24 lg:mb-0 lg:self-start">
            <PlatformNav items={SECTIONS} />
          </aside>

          <article className="min-w-0">
            {children}
            <PlatformPager items={SECTIONS} />
          </article>
        </div>

        {/* Closing CTA — dark ink card with the landing page's glows */}
        <section className="relative mt-16 overflow-hidden rounded-[2rem] bg-neutral-950 px-6 py-10 text-center shadow-2xl shadow-neutral-950/30 ring-1 ring-white/10 sm:px-12 sm:py-12">
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <span className="absolute -left-16 -top-24 h-64 w-64 rounded-full bg-rose-500/35 blur-3xl" />
            <span className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-sky-500/30 blur-3xl" />
            <span className="absolute -bottom-28 left-1/2 h-64 w-[28rem] -translate-x-1/2 rounded-full bg-amber-400/25 blur-3xl" />
          </div>
          <div className="relative">
            <h2 className="text-balance text-3xl font-extrabold tracking-tighter text-white sm:text-4xl">
              {user ? 'Salamat sa pagtambay!' : 'Handa ka na? Tara, tambay na!'}
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/75">
              {user
                ? 'Balik sa feed — may mga bagong kwento ang tropa mo.'
                : `Libre forever, walang ads, isang minuto lang ang sign-up. Claim mo na ang @handle mo sa ${app}.`}
            </p>
            <Link
              href={user ? '/home' : '/register'}
              className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-white px-7 py-3.5 text-sm font-bold text-neutral-900 shadow-lg transition-all hover:scale-[1.03] hover:shadow-xl active:scale-[0.98]"
            >
              {user ? 'Balik sa feed' : 'Gumawa ng account'}
              <ChevronRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <footer className="mt-10 flex flex-col items-center gap-4 border-t border-black/10 pt-8">
          <nav
            aria-label="Footer"
            className="flex items-center gap-5 text-xs font-medium text-neutral-500"
          >
            <Link href="/" className="transition-colors hover:text-neutral-900">
              Home
            </Link>
            <Link href="/discover" className="transition-colors hover:text-neutral-900">
              Discover
            </Link>
            <LegalLink href="/privacy" className="transition-colors hover:text-neutral-900">
              Privacy
            </LegalLink>
            <LegalLink href="/terms" className="transition-colors hover:text-neutral-900">
              Terms
            </LegalLink>
          </nav>
          <ProductionCredit />
        </footer>
      </div>
    </main>
  )
}
