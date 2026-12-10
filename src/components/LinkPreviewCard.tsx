'use client'

import { getEmbed } from '@/lib/embed'
import type { LinkPreviewData } from '@/lib/links'

import { BlurImage } from './BlurImage'
import { ExternalLink } from './ExternalLink'
import { SpotifyEmbed } from './SpotifyEmbed'
import { XIcon } from './icons'

// Link attachment under a post — whitelisted providers get an iframe embed,
// everything else renders the scraped OG card. `onDismiss` is only passed by
// the composer/edit forms, where the card previews what will be attached.
export function LinkPreviewCard({
  link,
  onDismiss,
  className = '',
  bleed = false,
  compact = false,
}: {
  link: LinkPreviewData
  onDismiss?: () => void
  className?: string
  // Cancels the PostCard's p-4 so the card runs edge-to-edge. Off inside
  // embedded shared posts and the composer, which keep their inset frame.
  bleed?: boolean
  // Slim one-row card — thumbnail, site + title, "Learn More" CTA. Used
  // when the preview rides under attached media (e.g. Promotion posts);
  // whitelisted iframe embeds ignore it since they can't go one-row.
  compact?: boolean
}) {
  const embed = getEmbed(link.url)

  const dismissButton = onDismiss && (
    <button
      type="button"
      onClick={onDismiss}
      aria-label="Remove link preview"
      className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition-transform hover:scale-105 active:scale-95"
    >
      <XIcon className="h-3.5 w-3.5" />
    </button>
  )

  if (embed) {
    return (
      <div className={`relative ${bleed ? '-mx-4 w-[calc(100%+2rem)]' : ''} ${className}`}>
        {dismissButton}
        {embed.provider === 'Spotify' ? (
          <SpotifyEmbed
            embedUrl={embed.embedUrl}
            color={link.embedColor}
            frameClass={embed.frameClass}
            title={`${embed.provider} embed`}
          />
        ) : (
          <iframe
            src={embed.embedUrl}
            title={`${embed.provider} embed`}
            loading="lazy"
            allowFullScreen
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
            referrerPolicy="no-referrer-when-downgrade"
            style={embed.background ? { background: embed.background } : undefined}
            className={`block w-full border-0 ${embed.background ? '' : 'bg-black/5'} ${embed.frameClass} ${
              bleed ? '' : 'rounded-2xl shadow-sm ring-1 ring-black/5'
            }`}
          />
        )}
      </div>
    )
  }

  let host = link.url
  try {
    host = new URL(link.url).hostname.replace(/^www\./, '')
  } catch {
    // keep the raw url as the label
  }

  if (compact) {
    return (
      <div className={`relative ${className}`}>
        {dismissButton}
        <ExternalLink
          href={link.url}
          className="flex items-center gap-3 overflow-hidden rounded-2xl border border-black/5 bg-white/70 p-2.5 transition-colors hover:bg-white"
        >
          {link.image && (
            <BlurImage
              src={link.image}
              alt=""
              referrerPolicy="no-referrer"
              className="h-16 w-16 shrink-0 rounded-xl object-cover"
            />
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[10px] uppercase tracking-wide text-neutral-500">
              {link.siteName || host}
            </span>
            <span className="block truncate text-sm font-semibold leading-tight">
              {link.title || host}
            </span>
            {link.description && (
              <span className="mt-0.5 line-clamp-2 wrap-break-word text-xs leading-snug text-neutral-600">
                {link.description}
              </span>
            )}
          </span>
          <span className="btn-primary shrink-0 rounded-full px-3 py-1.5 text-xs">
            Learn More
          </span>
        </ExternalLink>
      </div>
    )
  }

  return (
    <div className={`relative ${bleed ? '-mx-4 w-[calc(100%+2rem)]' : ''} ${className}`}>
      {dismissButton}
      <ExternalLink
        href={link.url}
        className={`block overflow-hidden bg-white/70 transition-colors hover:bg-white ${
          bleed ? 'border-y border-black/5' : 'rounded-2xl border border-black/5'
        }`}
      >
        {link.image && (
          <BlurImage
            src={link.image}
            alt=""
            referrerPolicy="no-referrer"
            className="max-h-64 w-full object-cover"
          />
        )}
        <div className={bleed ? 'px-4 py-3' : 'p-3'}>
          <p className="wrap-break-word text-xs uppercase tracking-wide text-neutral-500">
            {link.siteName || host}
          </p>
          <p className="mt-0.5 line-clamp-2 wrap-break-word text-sm font-semibold">
            {link.title || host}
          </p>
          {link.description && (
            <p className="mt-0.5 line-clamp-2 wrap-break-word text-xs leading-snug text-neutral-600">
              {link.description}
            </p>
          )}
        </div>
      </ExternalLink>
    </div>
  )
}
