// OSM amenity tags Photon ORs together for the Food trip place search.
export const FOOD_PLACE_TAGS = [
  'amenity:restaurant',
  'amenity:fast_food',
  'amenity:cafe',
  'amenity:food_court',
  'amenity:bar',
  'amenity:pub',
] as const

export const POST_CATEGORIES = [
  {
    value: 'kwento',
    label: 'Kwento',
    icon: 'book',
    tint: 'yellow',
    prompt: 'Share a kwento, {name}…',
  },
  {
    value: 'tanong',
    label: 'Tanong',
    icon: 'question',
    tint: 'sky',
    prompt: 'May tanong ka ba, {name}…',
    specialty: { kind: 'poll', label: 'Add a poll', hint: 'People vote on your tanong' },
  },
  {
    value: 'feels',
    label: 'Feels',
    icon: 'heart',
    tint: 'rose',
    prompt: 'Anong feels mo ngayon, {name}…',
    specialty: { kind: 'mood', label: 'Mood' },
  },
  {
    value: 'food',
    label: 'Food trip',
    icon: 'utensils',
    tint: 'orange',
    prompt: 'Saan tayo kakain, {name}…',
    specialty: {
      kind: 'place',
      label: 'Restaurant',
      placeholder: 'Saan? Search a restaurant…',
      tags: FOOD_PLACE_TAGS,
    },
  },
  {
    value: 'gala',
    label: 'Gala',
    icon: 'car',
    tint: 'emerald',
    prompt: 'Saan ang gala, {name}…',
    specialty: { kind: 'place', label: 'Place', placeholder: 'Saan? Search a place…' },
  },
  {
    value: 'music',
    label: 'Tugtugan',
    icon: 'music',
    tint: 'violet',
    prompt: 'Anong tumutugtog, {name}…',
    specialty: { kind: 'music', label: 'Song', hint: 'Search and attach a track' },
  },
  {
    value: 'memes',
    label: 'Memes',
    icon: 'laugh',
    tint: 'lime',
    prompt: 'May meme ka ba, {name}…',
    specialty: { kind: 'meme', label: 'Meme', hint: 'Search and attach one' },
  },
  {
    value: 'rant',
    label: 'Rant',
    icon: 'megaphone',
    tint: 'red',
    prompt: 'Let it out, {name}…',
    specialty: { kind: 'heat', label: 'Init ng ulo', hint: 'Gaano kainit?' },
  },
  {
    value: 'promotion',
    label: 'Promotion',
    icon: 'tag',
    tint: 'pink',
    prompt: 'May ipo-promote ka ba, {name}…',
    specialty: { kind: 'link', label: 'Link', placeholder: 'Shop / promo link…' },
  },
  {
    value: 'nsfw',
    label: 'NSFW',
    icon: 'eye-off',
    tint: 'fuchsia',
    prompt: 'Spill, {name}… (18+)',
    specialty: { kind: 'confirm', label: 'Adult content' },
  },
  {
    value: 'random',
    label: 'Random',
    icon: 'shuffle',
    tint: 'slate',
    prompt: "What's on your mind, {name}…",
  },
] as const

export type PostCategory = (typeof POST_CATEGORIES)[number]['value']

export type PostCategoryIcon = (typeof POST_CATEGORIES)[number]['icon']

export type CategoryTint = (typeof POST_CATEGORIES)[number]['tint']

// Full class strings must stay literal so Tailwind picks them up.
export const CATEGORY_TINTS: Record<
  CategoryTint,
  { chip: string; chipActive: string; icon: string; card: string; dot: string; banner: string }
> = {
  lime: {
    chip: 'border-lime-500/25 bg-lime-500/10 text-lime-700 hover:bg-lime-500/20 dark:text-lime-300',
    chipActive: 'border-transparent bg-lime-600 text-white shadow-md shadow-lime-600/30',
    icon: 'text-lime-600 dark:text-lime-400',
    card: 'border-lime-500/15! bg-[linear-gradient(rgb(132_204_22/0.07),rgb(132_204_22/0.07))]',
    dot: 'bg-lime-600',
    banner: 'from-lime-500 to-lime-700',
  },
  sky: {
    chip: 'border-sky-500/25 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300',
    chipActive: 'border-transparent bg-sky-600 text-white shadow-md shadow-sky-600/30',
    icon: 'text-sky-600 dark:text-sky-400',
    card: 'border-sky-500/15! bg-[linear-gradient(rgb(14_165_233/0.07),rgb(14_165_233/0.07))]',
    dot: 'bg-sky-600',
    banner: 'from-sky-500 to-sky-700',
  },
  rose: {
    chip: 'border-rose-500/25 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300',
    chipActive: 'border-transparent bg-rose-600 text-white shadow-md shadow-rose-600/30',
    icon: 'text-rose-600 dark:text-rose-400',
    card: 'border-rose-500/15! bg-[linear-gradient(rgb(244_63_94/0.07),rgb(244_63_94/0.07))]',
    dot: 'bg-rose-600',
    banner: 'from-rose-500 to-rose-700',
  },
  orange: {
    chip: 'border-orange-500/25 bg-orange-500/10 text-orange-700 hover:bg-orange-500/20 dark:text-orange-300',
    chipActive: 'border-transparent bg-orange-600 text-white shadow-md shadow-orange-600/30',
    icon: 'text-orange-600 dark:text-orange-400',
    card: 'border-orange-500/15! bg-[linear-gradient(rgb(249_115_22/0.07),rgb(249_115_22/0.07))]',
    dot: 'bg-orange-600',
    banner: 'from-orange-500 to-orange-700',
  },
  emerald: {
    chip: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300',
    chipActive: 'border-transparent bg-emerald-600 text-white shadow-md shadow-emerald-600/30',
    icon: 'text-emerald-600 dark:text-emerald-400',
    card: 'border-emerald-500/15! bg-[linear-gradient(rgb(16_185_129/0.07),rgb(16_185_129/0.07))]',
    dot: 'bg-emerald-600',
    banner: 'from-emerald-500 to-emerald-700',
  },
  violet: {
    chip: 'border-violet-500/25 bg-violet-500/10 text-violet-700 hover:bg-violet-500/20 dark:text-violet-300',
    chipActive: 'border-transparent bg-violet-600 text-white shadow-md shadow-violet-600/30',
    icon: 'text-violet-600 dark:text-violet-400',
    card: 'border-violet-500/15! bg-[linear-gradient(rgb(139_92_246/0.07),rgb(139_92_246/0.07))]',
    dot: 'bg-violet-600',
    banner: 'from-violet-500 to-violet-700',
  },
  yellow: {
    chip: 'border-yellow-500/25 bg-yellow-500/10 text-yellow-700 hover:bg-yellow-500/20 dark:text-yellow-300',
    chipActive: 'border-transparent bg-yellow-600 text-white shadow-md shadow-yellow-600/30',
    icon: 'text-yellow-600 dark:text-yellow-400',
    card: 'border-yellow-500/15! bg-[linear-gradient(rgb(234_179_8/0.07),rgb(234_179_8/0.07))]',
    dot: 'bg-yellow-600',
    banner: 'from-yellow-500 to-amber-600',
  },
  red: {
    chip: 'border-red-500/25 bg-red-500/10 text-red-700 hover:bg-red-500/20 dark:text-red-300',
    chipActive: 'border-transparent bg-red-600 text-white shadow-md shadow-red-600/30',
    icon: 'text-red-600 dark:text-red-400',
    card: 'border-red-500/15! bg-[linear-gradient(rgb(239_68_68/0.07),rgb(239_68_68/0.07))]',
    dot: 'bg-red-600',
    banner: 'from-red-500 to-red-700',
  },
  fuchsia: {
    chip: 'border-fuchsia-500/25 bg-fuchsia-500/10 text-fuchsia-700 hover:bg-fuchsia-500/20 dark:text-fuchsia-300',
    chipActive: 'border-transparent bg-fuchsia-600 text-white shadow-md shadow-fuchsia-600/30',
    icon: 'text-fuchsia-600 dark:text-fuchsia-400',
    card: 'border-fuchsia-500/15! bg-[linear-gradient(rgb(217_70_239/0.07),rgb(217_70_239/0.07))]',
    dot: 'bg-fuchsia-600',
    banner: 'from-fuchsia-500 to-fuchsia-700',
  },
  slate: {
    chip: 'border-slate-500/25 bg-slate-500/10 text-slate-700 hover:bg-slate-500/20 dark:text-slate-300',
    chipActive: 'border-transparent bg-slate-600 text-white shadow-md shadow-slate-600/30',
    icon: 'text-slate-600 dark:text-slate-400',
    card: 'border-slate-500/15! bg-[linear-gradient(rgb(100_116_139/0.07),rgb(100_116_139/0.07))]',
    dot: 'bg-slate-600',
    banner: 'from-slate-500 to-slate-700',
  },
  pink: {
    chip: 'border-pink-500/25 bg-pink-500/10 text-pink-700 hover:bg-pink-500/20 dark:text-pink-300',
    chipActive: 'border-transparent bg-pink-600 text-white shadow-md shadow-pink-600/30',
    icon: 'text-pink-600 dark:text-pink-400',
    card: 'border-pink-500/15! bg-[linear-gradient(rgb(236_72_153/0.07),rgb(236_72_153/0.07))]',
    dot: 'bg-pink-600',
    banner: 'from-pink-500 to-pink-700',
  },
}

export const isPostCategory = (value: unknown): value is PostCategory =>
  typeof value === 'string' && POST_CATEGORIES.some((c) => c.value === value)

// The categories whose specialty is a geo-tagged place — on posts with
// media their check-in rides inside the media container instead of the
// directions map.
export const isPlaceCategory = (value: string | null | undefined) =>
  value === 'gala' || value === 'food'

export const postCategory = (value: string | null | undefined) =>
  POST_CATEGORIES.find((c) => c.value === value)

export const postCategoryLabel = (value: string | null | undefined) => postCategory(value)?.label

// The specialty input a category unlocks in the composer — poll options for
// Tanong, a mood for Feels, a geo-tagged place for Food trip/Gala, and a
// dedicated link for Tugtugan/Promotion.
export type PostSpecialty = {
  kind: 'poll' | 'mood' | 'place' | 'link' | 'meme' | 'music' | 'heat' | 'confirm'
  label: string
  placeholder?: string
  hint?: string
  // Place only — OSM tags passed to Photon as `osm_tag` filters (OR'd).
  tags?: readonly string[]
}

export const categorySpecialty = (value: string | null | undefined) =>
  (postCategory(value) as { specialty?: PostSpecialty } | undefined)?.specialty

// Moods offered on Feels posts — stored as the value, rendered as the label;
// each carries an icon name resolved through MOOD_ICONS.
export const POST_MOODS = [
  { value: 'happy', label: 'Happy', icon: 'smile' },
  { value: 'kilig', label: 'Kilig', icon: 'sparkles' },
  { value: 'sad', label: 'Sad', icon: 'frown' },
  { value: 'excited', label: 'Excited', icon: 'zap' },
  { value: 'stressed', label: 'Stressed', icon: 'cloud-lightning' },
  { value: 'tired', label: 'Tired', icon: 'moon' },
  { value: 'anxious', label: 'Anxious', icon: 'worried' },
  { value: 'grateful', label: 'Grateful', icon: 'heart' },
] as const

export type PostMood = (typeof POST_MOODS)[number]['value']

export type PostMoodIcon = (typeof POST_MOODS)[number]['icon']

export const postMoodIcon = (value: string | null | undefined): PostMoodIcon | undefined =>
  POST_MOODS.find((m) => m.value === value)?.icon

export const isPostMood = (value: unknown): value is PostMood =>
  typeof value === 'string' && POST_MOODS.some((m) => m.value === value)

export const postMoodLabel = (value: string | null | undefined) =>
  POST_MOODS.find((m) => m.value === value)?.label

// Heat levels offered on Rant posts — the "Init ng ulo" specialty. The array
// index + 1 is the intensity level rendered as filled flames on the card.
export const POST_HEAT_LEVELS = [
  { value: 'irked', label: 'Medyo inis' },
  { value: 'annoyed', label: 'Naiinis na' },
  { value: 'heated', label: 'Mainit ang ulo' },
  { value: 'fuming', label: 'Sobrang galit' },
  { value: 'blazing', label: 'Nagliliyab na' },
] as const

export type PostHeat = (typeof POST_HEAT_LEVELS)[number]['value']

export const isPostHeat = (value: unknown): value is PostHeat =>
  typeof value === 'string' && POST_HEAT_LEVELS.some((h) => h.value === value)

export const postHeatLevel = (value: string | null | undefined): number => {
  const index = POST_HEAT_LEVELS.findIndex((h) => h.value === value)
  return index === -1 ? 0 : index + 1
}

export const postHeatLabel = (value: string | null | undefined) =>
  POST_HEAT_LEVELS.find((h) => h.value === value)?.label

// The opt-in "May point ba?" verdict on Rant posts — stored as fixed poll
// options so the whole Tanong voting pipeline (poll-votes, votePoll, feed
// hydration) works unchanged. Keys are stable: votes point at them.
export const VERDICT_OPTIONS = [
  { key: 'point', text: 'May point' },
  { key: 'oa', text: 'OA lang' },
] as const
