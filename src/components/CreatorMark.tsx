import { StarIcon } from './icons'

// Compact "Creator" mark rendered inline beside a user's name — shown only
// for active Suki/Alamat subscribers (Kitakits Creators). The FB-verified
// blue reads as an official/premium mark. `light` is for names that sit on
// cover-photo scrims. `className` sizes the outer disc; the icon inside
// scales to ~62% of it.
export function CreatorMark({
  light = false,
  className = 'h-4.5 w-4.5',
}: {
  light?: boolean
  className?: string
}) {
  return (
    <span
      role="img"
      aria-label="Kitakits Creator"
      title="Kitakits Creator"
      className={`inline-flex shrink-0 translate-y-[-0.06em] items-center justify-center rounded-full bg-blue-600 text-white align-middle shadow-sm shadow-blue-500/50 transition-transform hover:scale-110 ${
        light ? 'ring-1 ring-inset ring-white/60' : 'ring-1 ring-inset ring-blue-600/40'
      } ${className}`}
    >
      <StarIcon aria-hidden className="h-[62%] w-[62%]" fill="currentColor" stroke="none" />
    </span>
  )
}
