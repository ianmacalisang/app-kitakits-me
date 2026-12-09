import Link from 'next/link'

import { BrandMark } from './Branding'
import { ChevronLeftIcon, LockIcon, MicIcon, SparklesIcon } from './icons'
import { ProductionCredit } from './ProductionCredit'

const BENEFITS = [
  {
    icon: SparklesIcon,
    title: 'Chronological feed',
    body: 'Kwento ng mga fina-follow mo, ayon sa oras — walang algorithm.',
  },
  {
    icon: MicIcon,
    title: 'Hangouts para sa tropa',
    body: 'Videoke, card games, at party games — mutuals lang.',
  },
  {
    icon: LockIcon,
    title: 'Ikaw ang bahala',
    body: 'Privacy kada post. Walang ads, walang trackers.',
  },
]

// Shared frame for login / register / forgot / reset password. Phones get
// the native-sheet look (form straight on the dark aurora, see the
// .auth-screen rules in globals.css); tablets a floating light card; and
// desktops a split screen — brand panel left, form on a light pane right.
export function AuthShell({
  title,
  subtitle,
  hideSubtitleOnMobile = false,
  aside,
  children,
}: {
  title: string
  subtitle?: React.ReactNode
  // Phones only (below the 40rem auth breakpoint) — keeps the native sheet tight.
  hideSubtitleOnMobile?: boolean
  // Brand-panel headline on desktop — the pitch differs for login vs register.
  aside: { eyebrow: string; title: React.ReactNode; body: string }
  children: React.ReactNode
}) {
  return (
    <main className="auth-screen min-h-dvh lg:grid lg:grid-cols-2">
      {/* Brand panel — desktop only */}
      <aside className="relative hidden overflow-hidden p-12 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col xl:p-16">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <span className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-rose-500/25 blur-3xl" />
          <span className="absolute -right-16 top-1/3 h-80 w-80 rounded-full bg-sky-500/20 blur-3xl" />
          <span className="absolute -bottom-32 left-1/4 h-96 w-96 rounded-full bg-amber-400/20 blur-3xl" />
          <span className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:radial-gradient(ellipse_at_30%_40%,black_10%,transparent_70%)]" />
        </div>

        <Link href="/" aria-label="Home" className="relative w-fit">
          <BrandMark size="md" />
        </Link>

        <div className="relative my-auto max-w-md py-8">
          <p className="inline-flex rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-white/80 backdrop-blur">
            {aside.eyebrow}
          </p>
          <p className="mt-5 text-balance text-4xl font-extrabold leading-[1.05] tracking-tighter xl:text-5xl">
            {aside.title}
          </p>
          <p className="mt-4 text-[15px] leading-relaxed text-white/65">{aside.body}</p>

          <ul className="mt-8 flex flex-col gap-4">
            {BENEFITS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-inset ring-white/15">
                  <Icon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="block text-sm text-white/55">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/40">
          Libre forever · Walang ads · Walang trackers
        </p>
      </aside>

      {/* Form pane */}
      <div className="auth-pane flex min-h-dvh flex-col px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:py-8 lg:px-12">
        <Link
          href="/"
          className="auth-home-link inline-flex w-fit items-center gap-1 rounded-full py-1.5 pr-3 text-sm font-medium transition-colors"
        >
          <ChevronLeftIcon className="h-4 w-4" />
          Home
        </Link>

        <div className="flex flex-1 items-center justify-center py-8">
          <div className="animate-page-in auth-card w-full max-w-sm">
            <div className="mx-auto mb-1.5 w-fit lg:hidden">
              <BrandMark size="lg" />
            </div>
            <h1 className="mt-4 text-center text-2xl font-extrabold tracking-tight text-neutral-900 lg:mt-0 lg:text-left lg:text-3xl lg:tracking-tighter">
              {title}
            </h1>
            {subtitle && (
              <p
                className={`mt-1.5 text-balance text-center text-sm leading-relaxed text-neutral-500 lg:text-left ${
                  hideSubtitleOnMobile ? 'max-sm:hidden' : ''
                }`}
              >
                {subtitle}
              </p>
            )}
            <div className="mt-6">{children}</div>
          </div>
        </div>

        <ProductionCredit />
      </div>
    </main>
  )
}
