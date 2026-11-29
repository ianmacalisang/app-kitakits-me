import { HeartIcon } from './icons'

// "An Ian Andrew Macalisang Production." — the footer credit line on
// every public page.
export function ProductionCredit({ className }: { className?: string }) {
  return (
    <p
      className={`flex items-center justify-center gap-1.5 text-[11px] text-neutral-400 ${className ?? ''}`}
    >
      <HeartIcon filled className="h-3 w-3 text-rose-500" aria-hidden="true" />
      An Ian Andrew Macalisang Production.
    </p>
  )
}
