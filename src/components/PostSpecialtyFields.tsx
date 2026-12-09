'use client'

import type { CSSProperties } from 'react'

import {
  CATEGORY_TINTS,
  POST_HEAT_LEVELS,
  POST_MOODS,
  categorySpecialty,
  postCategory,
  postHeatLabel,
  postHeatLevel,
  type PostCategory,
  type PostHeat,
  type PostMood,
} from '@/lib/categories'
import type { MemeData, PlaceData, TrackData } from '@/lib/serialize'

import { CATEGORY_ICONS, MOOD_ICONS } from './CategoryChip'
import { FlameIcon, LinkIcon, PlusIcon, ScaleIcon, XIcon } from './icons'
import { MemePicker } from './MemePicker'
import { MusicPicker } from './MusicPicker'
import { PlacePicker } from './PlacePicker'

const MAX_POLL_OPTIONS = 4
const POLL_OPTION_MAX = 80

// The per-category extra fields the composer/edit forms collect — all are
// optional, and the parent just swaps `category` to switch widgets.
export interface SpecialtyValues {
  mood: PostMood | null
  heat: PostHeat | null
  // Rant opt-in — when on, the server attaches the fixed May point/OA lang
  // verdict poll to the post.
  verdict: boolean
  place: PlaceData | null
  meme: MemeData | null
  track: TrackData | null
  pollOptions: string[]
  link: string
  // NSFW acknowledgment — posting stays disabled until the author confirms.
  nsfwConfirm: boolean
}

export const emptySpecialty = (): SpecialtyValues => ({
  mood: null,
  heat: null,
  verdict: false,
  place: null,
  meme: null,
  track: null,
  pollOptions: [],
  link: '',
  nsfwConfirm: false,
})

export function PostSpecialtyFields({
  category,
  values,
  onChangeAction,
  pollLocked = false,
  popupSearch = false,
}: {
  category: PostCategory | null
  values: SpecialtyValues
  onChangeAction: (patch: Partial<SpecialtyValues>) => void
  // True once a poll has votes — options render read-only since changing them
  // would orphan the ballots (the server rejects the edit anyway).
  pollLocked?: boolean
  // Moves the song/meme/place searches into popup sheets so the form stays
  // compact — the composer opts in; the edit form keeps them inline.
  popupSearch?: boolean
}) {
  const spec = categorySpecialty(category)
  const entry = postCategory(category)
  if (!spec || !entry) return null

  const tints = CATEGORY_TINTS[entry.tint]

  if (spec.kind === 'mood') {
    return (
      <div className="mt-3">
        <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-400">
          {spec.label}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {POST_MOODS.map((m) => {
            const active = values.mood === m.value
            const MoodIcon = MOOD_ICONS[m.icon]
            return (
              <button
                key={m.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeAction({ mood: active ? null : m.value })}
                className={`flex items-center gap-1 rounded-full border px-3 py-2 text-xs font-medium transition-all active:scale-95 sm:py-1.5 ${
                  active ? tints.chipActive : tints.chip
                }`}
              >
                <MoodIcon className="h-3 w-3" />
                {m.label}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  if (spec.kind === 'heat') {
    const level = postHeatLevel(values.heat)
    return (
      <div className="mt-3">
        <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-400">
          {spec.label}
          {spec.hint && <span className="normal-case tracking-normal"> — {spec.hint}</span>}
        </p>
        <div
          className={`mt-1.5 flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${tints.card}`}
        >
          <FlameIcon
            filled={level > 0}
            className={`h-4 w-4 shrink-0 transition-colors ${
              level > 0 ? 'text-red-500' : 'text-neutral-300'
            }`}
          />
          <input
            type="range"
            min={0}
            max={5}
            step={1}
            value={level}
            onChange={(e) => {
              const next = Number(e.target.value)
              onChangeAction({
                heat: next === 0 ? null : POST_HEAT_LEVELS[next - 1].value,
              })
            }}
            aria-label="Init ng ulo"
            className="heat-slider min-w-0 flex-1"
            style={{ '--heat-pct': `${level * 20}%` } as CSSProperties}
          />
          <span
            className={`w-8 shrink-0 text-right text-xs font-semibold ${
              level > 0 ? 'text-red-600' : 'text-neutral-400'
            }`}
          >
            {level > 0 ? `${level}/5` : '—'}
          </span>
        </div>
        <p className="mt-1 text-xs text-neutral-400">
          {level > 0
            ? (postHeatLabel(values.heat) ?? '')
            : 'Slide the line to set how init this rant is'}
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={values.verdict}
          disabled={pollLocked}
          onClick={() => onChangeAction({ verdict: !values.verdict })}
          className={`mt-2.5 flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all active:scale-[0.99] disabled:opacity-70 ${
            values.verdict ? 'border-red-500/25 bg-red-500/[0.06]' : 'border-black/10 bg-white/60'
          }`}
        >
          <ScaleIcon
            className={`h-4 w-4 shrink-0 ${values.verdict ? 'text-red-500' : 'text-neutral-400'}`}
          />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold">May point ba ako?</span>
            <span className="block text-[11px] text-neutral-400">
              {pollLocked
                ? "The verdict can't change once people have voted."
                : 'People vote May point or OA lang on your rant'}
            </span>
          </span>
          <span
            aria-hidden
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
              values.verdict ? 'bg-red-500' : 'bg-neutral-300'
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                values.verdict ? 'left-[18px]' : 'left-0.5'
              }`}
            />
          </span>
        </button>
      </div>
    )
  }

  // NSFW acknowledgment — the composer/edit form keep their submit disabled
  // until this switch is on, so the author confirms they know the post is
  // age-gated before it can be published.
  if (spec.kind === 'confirm') {
    return (
      <div className="mt-3">
        <button
          type="button"
          role="switch"
          aria-checked={values.nsfwConfirm}
          onClick={() => onChangeAction({ nsfwConfirm: !values.nsfwConfirm })}
          className={`mt-1.5 flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all active:scale-[0.99] ${
            values.nsfwConfirm
              ? 'border-fuchsia-500/25 bg-fuchsia-500/[0.06]'
              : 'border-black/10 bg-white/60'
          }`}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold">This is 18+ content</span>
            <span className="block text-[11px] text-neutral-400">
              Stays blurred for members who haven&apos;t verified their birthday —
              required to post
            </span>
          </span>
          <span
            aria-hidden
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
              values.nsfwConfirm ? 'bg-fuchsia-500' : 'bg-neutral-300'
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                values.nsfwConfirm ? 'left-[18px]' : 'left-0.5'
              }`}
            />
          </span>
        </button>
      </div>
    )
  }

  if (spec.kind === 'place') {
    return (
      <div className="mt-3">
        <PlacePicker
          value={values.place}
          onChangeAction={(place) => onChangeAction({ place })}
          placeholder={spec.placeholder}
          label={spec.label}
          osmTags={spec.tags}
          accentClass={tints.icon}
          inSheet={popupSearch}
        />
      </div>
    )
  }

  if (spec.kind === 'meme') {
    return (
      <div className="mt-3">
        <MemePicker
          value={values.meme}
          onChangeAction={(meme) => onChangeAction({ meme })}
          label={spec.label}
          accentClass={tints.icon}
          inSheet={popupSearch}
        />
      </div>
    )
  }

  if (spec.kind === 'music') {
    return (
      <div className="mt-3">
        <MusicPicker
          value={values.track}
          onChangeAction={(track) => onChangeAction({ track })}
          label={spec.label}
          accentClass={tints.icon}
          inSheet={popupSearch}
        />
      </div>
    )
  }

  if (spec.kind === 'link') {
    return (
      <div className="mt-3">
        <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-400">
          {spec.label}
        </p>
        <div className="relative mt-1.5">
          <LinkIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="url"
            value={values.link}
            onChange={(e) => onChangeAction({ link: e.target.value })}
            placeholder={spec.placeholder}
            maxLength={500}
            className="w-full rounded-xl border border-black/10 bg-white/80 py-2 pl-9 pr-3 text-base outline-none transition-all placeholder:text-neutral-400 focus:border-accent-400 focus:bg-white/90 focus:ring-4 focus:ring-accent-500/10 sm:text-sm"
          />
        </div>
      </div>
    )
  }

  // Poll — Tanong specialty.
  const Icon = CATEGORY_ICONS[entry.icon]
  const rows = Math.max(2, values.pollOptions.length)
  const setOption = (i: number, text: string) =>
    onChangeAction({
      pollOptions: Array.from({ length: rows }, (_, j) =>
        j === i ? text : (values.pollOptions[j] ?? ''),
      ).slice(0, MAX_POLL_OPTIONS),
    })
  const addOption = () =>
    onChangeAction({ pollOptions: [...values.pollOptions.slice(0, rows), ''] })
  const removeOption = (i: number) =>
    onChangeAction({ pollOptions: values.pollOptions.filter((_, j) => j !== i) })

  if (pollLocked) {
    return (
      <div className="mt-3">
        <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-400">
          {spec.label}
        </p>
        <ul className="mt-1.5 space-y-1 text-sm text-neutral-600">
          {values.pollOptions.filter(Boolean).map((text) => (
            <li key={text} className="flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${tints.dot}`} />
              {text}
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-neutral-400">
          Poll options can&apos;t change once people have voted.
        </p>
      </div>
    )
  }

  return (
    <div className="mt-3">
      <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-neutral-400">
        <Icon className={`h-3 w-3 ${tints.icon}`} />
        {spec.label}
        {spec.hint && <span className="normal-case tracking-normal">— {spec.hint}</span>}
      </p>
      <div className="mt-1.5 flex flex-col gap-1.5">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="relative">
            <input
              value={values.pollOptions[i] ?? ''}
              onChange={(e) => setOption(i, e.target.value)}
              placeholder={`Option ${i + 1}`}
              maxLength={POLL_OPTION_MAX}
              className="w-full rounded-xl border border-black/10 bg-white/80 py-2 pl-3 pr-9 text-base outline-none transition-all placeholder:text-neutral-400 focus:border-accent-400 focus:bg-white/90 focus:ring-4 focus:ring-accent-500/10 sm:text-sm"
            />
            {rows > 2 && (
              <button
                type="button"
                onClick={() => removeOption(i)}
                aria-label={`Remove option ${i + 1}`}
                className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-neutral-400 transition-colors hover:text-neutral-700"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>
      {rows < MAX_POLL_OPTIONS && (
        <button
          type="button"
          onClick={addOption}
          className="mt-1.5 flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-black/5 active:scale-95 sm:py-1"
        >
          <PlusIcon className="h-3.5 w-3.5" /> Add option
        </button>
      )}
    </div>
  )
}
