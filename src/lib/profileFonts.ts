import localFont from 'next/font/local'

import type { ProfileFont } from './profileDesign'

// Optional public-profile fonts — self-hosted under ./fonts so dev/build
// never depends on fetching Google Fonts. 'default' inherits the app's
// Poppins, so it needs no override. Stacks append generic fallbacks;
// browsers only fetch a font file once rendered text actually resolves to
// it, so unused options cost nothing.
const playfair = localFont({
  src: './fonts/playfair-display.woff2',
  weight: '400 900',
  display: 'swap',
})
const nunito = localFont({
  src: './fonts/nunito.woff2',
  weight: '200 1000',
  display: 'swap',
})
const spaceGrotesk = localFont({
  src: './fonts/space-grotesk.woff2',
  weight: '300 700',
  display: 'swap',
})
const jetbrainsMono = localFont({
  src: './fonts/jetbrains-mono.woff2',
  weight: '100 800',
  display: 'swap',
})
const caveat = localFont({
  src: './fonts/caveat.woff2',
  weight: '400 700',
  display: 'swap',
})

export const PROFILE_FONT_FAMILIES: Record<ProfileFont, string | undefined> = {
  default: undefined,
  serif: `${playfair.style.fontFamily}, Georgia, serif`,
  rounded: `${nunito.style.fontFamily}, ui-rounded, system-ui, sans-serif`,
  modern: `${spaceGrotesk.style.fontFamily}, system-ui, sans-serif`,
  mono: `${jetbrainsMono.style.fontFamily}, ui-monospace, monospace`,
  handwritten: `${caveat.style.fontFamily}, cursive`,
}
