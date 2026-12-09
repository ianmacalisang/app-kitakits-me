import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { Upload } from 'tus-js-client'

import { getPost, updatePost } from '@/actions/posts'
import { createVideoUpload, discardVideo, markVideoUploaded } from '@/actions/videos'
import {
  CATEGORY_TINTS,
  categorySpecialty,
  type PostCategory,
  type PostHeat,
  type PostMood,
  postCategory,
} from '@/lib/categories'
import { toCdnUrl } from '@/lib/cdn'
import { emitPostUpdated } from '@/lib/events'
import { compressImage, isMaybeImage } from '@/lib/image'
import type { LinkPreviewData } from '@/lib/links'
import type {
  MemeData,
  PlaceData,
  PollData,
  PostTagData,
  PostVideoData,
  PostVisibility,
  TrackData,
} from '@/lib/serialize'

import { BlurImage } from './BlurImage'
import { CategoryPicker } from './CategoryPicker'
import { LinkPreviewCard } from './LinkPreviewCard'
import { MutualTagSheet } from './MutualTagSheet'
import { PostSpecialtyFields, type SpecialtyValues } from './PostSpecialtyFields'
import {
  CheckIcon,
  ChevronDownIcon,
  EyeIcon,
  ImageIcon,
  StarIcon,
  TagIcon,
  UserIcon,
  UsersIcon,
  VideoIcon,
  XIcon,
} from './icons'
import { Spinner } from './Spinner'
import { useLinkPreview } from './useLinkPreview'

const MAX_IMAGES = 10
const MAX_CHARS = 2000
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MAX_VIDEO_BYTES = 256 * 1024 * 1024
const RING_R = 9
const RING_C = 2 * Math.PI * RING_R

interface PickedVideo {
  previewUrl: string
  progress: number
  videoId: number | null
  uploading: boolean
}

const AUDIENCE = [
  {
    value: 'public',
    label: 'Everyone',
    Icon: EyeIcon,
    description: 'Anyone on or off Kitakits can see this post',
  },
  {
    value: 'followers',
    label: 'Followers',
    Icon: UserIcon,
    description: 'Only people who follow you',
  },
  {
    value: 'mutuals',
    label: 'Mutuals',
    Icon: UsersIcon,
    description: 'Only people you follow who follow you back',
  },
  {
    value: 'subscribers',
    label: 'Subscribers',
    Icon: StarIcon,
    description: 'Only paying subscribers to your profile',
    creatorOnly: true,
  },
] as const

export function PostEditForm({
  postId,
  initialContent,
  initialVisibility = 'public',
  initialCategory = null,
  initialTagged = [],
  initialLink = null,
  initialMood = null,
  initialHeat = null,
  initialPlace = null,
  initialMeme = null,
  initialTrack = null,
  initialPoll = undefined,
  images: initialImages,
  video: initialVideo,
  onDoneAction,
}: {
  postId: number
  initialContent: string
  initialVisibility?: PostVisibility
  initialCategory?: PostCategory | null
  initialTagged?: PostTagData[]
  initialLink?: LinkPreviewData | null
  initialMood?: PostMood | null
  initialHeat?: PostHeat | null
  initialPlace?: PlaceData | null
  initialMeme?: MemeData | null
  initialTrack?: TrackData | null
  initialPoll?: PollData
  images: { id: number; url: string }[]
  video?: PostVideoData
  onDoneAction: () => void
}) {
  const [content, setContent] = useState(initialContent)
  // Same link detection as the composer — seeds the post's existing card,
  // and strips the raw URL once a new card attaches.
  const stripLink = useCallback((raw: string) => {
    setContent((c) =>
      c.replace(raw, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim(),
    )
  }, [])
  const link = useLinkPreview(content, initialLink, stripLink)
  const [visibility, setVisibility] = useState<PostVisibility>(initialVisibility)
  const [category, setCategory] = useState<PostCategory | null>(initialCategory)
  const [specialty, setSpecialty] = useState<SpecialtyValues>(() => ({
    mood: initialMood,
    heat: initialHeat,
    // A rant's poll IS its verdict — its presence seeds the toggle, not the
    // option inputs (those stay a Tanong-only editable list).
    verdict: initialCategory === 'rant' && initialPoll != null,
    place: initialPlace,
    meme: initialMeme,
    track: initialTrack,
    pollOptions:
      initialCategory === 'tanong' ? (initialPoll?.options ?? []).map((o) => o.text) : [],
    // Seed the dedicated link field only when the post's attached card came
    // from this specialty — an inline-URL card stays managed by useLinkPreview.
    link:
      categorySpecialty(initialCategory)?.kind === 'link' && initialLink
        ? initialLink.url
        : '',
    // An already-published NSFW post arrives acknowledged — unchecking it
    // here just blocks the save until it's confirmed again.
    nsfwConfirm: initialCategory === 'nsfw',
  }))
  const [tagged, setTagged] = useState<PostTagData[]>(initialTagged)
  const [tagOpen, setTagOpen] = useState(false)
  const [audienceOpen, setAudienceOpen] = useState(false)
  const [keptIds, setKeptIds] = useState<number[]>(initialImages.map((i) => i.id))
  const [keepVideo, setKeepVideo] = useState(true)
  const [video, setVideo] = useState<PickedVideo | null>(null)
  const [newImages, setNewImages] = useState<{ file: File; url: string }[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const fileRef = useRef<HTMLInputElement>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const audienceRef = useRef<HTMLDivElement>(null)
  const uploadRef = useRef<Upload | null>(null)
  // Mirror of `video` for the unmount cleanup + whether a picked video was
  // actually saved onto the post (otherwise its doc would be orphaned).
  const pickedRef = useRef<PickedVideo | null>(null)
  const savedRef = useRef(false)

  const total = keptIds.length + newImages.length
  const hasVideo = video !== null || (initialVideo != null && keepVideo)

  useEffect(() => {
    pickedRef.current = video
  }, [video])

  // Dismiss the audience dropdown on an outside tap; Escape closes the menu
  // without closing the sheet — capture phase so it runs before PostCard's
  // document-level Escape handler.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!audienceRef.current?.contains(e.target as Node)) setAudienceOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && audienceOpen) {
        e.stopPropagation()
        setAudienceOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [audienceOpen])

  // Leaving the editor mid-upload or with an unsaved pick aborts TUS and
  // discards the video doc; a saved video must NOT be discarded here.
  useEffect(
    () => () => {
      const upload = uploadRef.current
      uploadRef.current = null
      if (upload) void upload.abort()
      const picked = pickedRef.current
      if (!picked) return
      URL.revokeObjectURL(picked.previewUrl)
      if (picked.videoId && !savedRef.current) void discardVideo(picked.videoId)
    },
    [],
  )

  const addFiles = (files: FileList | null) => {
    if (!files) return
    const slots = MAX_IMAGES - keptIds.length - newImages.length
    const picked = Array.from(files)
      .filter(isMaybeImage)
      .slice(0, Math.max(0, slots))
    if (picked.length === 0) return
    setError(null)
    // Posts hold images OR one video — mirror the composer's exclusivity.
    removeVideo()
    setKeepVideo(false)
    void Promise.all(picked.map((file) => compressImage(file))).then((compressed) => {
      // GIFs and SVGs come back at full size; files the browser can't decode
      // (e.g. Android HEIC with an empty MIME that slips the type filter)
      // come back null — most browsers can't render them.
      const kept = compressed.filter((file): file is File => {
        if (!file || file.type.startsWith('image/hei')) {
          setError('This photo format is not supported — save as JPEG or PNG first.')
          return false
        }
        if (file.size > MAX_IMAGE_BYTES) {
          setError('Each image must be 10 MB or smaller.')
          return false
        }
        return true
      })
      setNewImages((prev) => [
        ...prev,
        ...kept.map((file) => ({ file, url: URL.createObjectURL(file) })),
      ])
    })
  }

  const removeNew = (index: number) => {
    const item = newImages[index]
    if (!item) return
    URL.revokeObjectURL(item.url)
    setNewImages(newImages.filter((_, i) => i !== index))
  }

  // Same direct-to-Bunny TUS flow as the composer — the file never passes
  // through the app server.
  const startVideoUpload = async (file: File) => {
    const creds = await createVideoUpload({ filename: file.name, size: file.size })
    if ('error' in creds || !creds.videoId) {
      setVideo(null)
      setError('error' in creds ? creds.error : 'Video upload failed.')
      return
    }
    setVideo({
      previewUrl: URL.createObjectURL(file),
      progress: 0,
      videoId: creds.videoId,
      uploading: true,
    })

    const upload = new Upload(file, {
      endpoint: creds.endpoint,
      retryDelays: [0, 1000, 3000, 5000],
      headers: {
        AuthorizationSignature: creds.signature,
        AuthorizationExpire: String(creds.expires),
        VideoId: creds.guid,
        LibraryId: creds.libraryId,
      },
      metadata: { filename: file.name, filetype: file.type },
      onProgress: (uploaded, total) =>
        setVideo((v) => (v ? { ...v, progress: Math.floor((uploaded / total) * 100) } : v)),
      onSuccess: () => {
        setVideo((v) => (v ? { ...v, uploading: false, progress: 100 } : v))
        void markVideoUploaded(creds.videoId)
        uploadRef.current = null
      },
      onError: () => {
        uploadRef.current = null
        setVideo((v) => {
          if (v) URL.revokeObjectURL(v.previewUrl)
          return null
        })
        void discardVideo(creds.videoId)
        setError('Video upload failed. Try again.')
      },
    })
    uploadRef.current = upload
    upload.start()
  }

  const pickVideo = (file: File | undefined) => {
    if (!file) return
    setError(null)
    if (!file.type.startsWith('video/')) {
      setError('Choose a video file.')
      return
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setError('Video must be under 256MB.')
      return
    }
    removeVideo()
    setKeepVideo(false)
    setKeptIds([])
    setNewImages((prev) => {
      for (const item of prev) URL.revokeObjectURL(item.url)
      return []
    })
    void startVideoUpload(file)
  }

  const removeVideo = () => {
    const pendingUpload = uploadRef.current
    uploadRef.current = null
    if (pendingUpload) void pendingUpload.abort()
    setVideo((v) => {
      if (!v) return v
      URL.revokeObjectURL(v.previewUrl)
      if (v.videoId) void discardVideo(v.videoId)
      return null
    })
  }

  // The sheet caps the count — toggling just adds/removes here.
  const toggleTag = (user: PostTagData) => {
    setTagged((prev) =>
      prev.some((u) => u.id === user.id)
        ? prev.filter((u) => u.id !== user.id)
        : [...prev, { id: user.id, name: user.name, username: user.username }],
    )
  }

  const save = () => {
    const formData = new FormData()
    formData.set('content', content)
    formData.set('visibility', visibility)
    formData.set('category', category ?? '')
    formData.set('tagged', tagged.map((u) => u.id).join(','))
    // Specialty fields — the server clears any that don't match the category.
    if (specialty.mood) formData.set('mood', specialty.mood)
    if (specialty.heat) formData.set('heat', specialty.heat)
    if (specialty.verdict) formData.set('verdict', '1')
    if (specialty.place) {
      formData.set('placeName', specialty.place.name)
      if (specialty.place.label) formData.set('placeLabel', specialty.place.label)
      if (specialty.place.type) formData.set('placeType', specialty.place.type)
      if (specialty.place.lat != null) formData.set('placeLat', String(specialty.place.lat))
      if (specialty.place.lon != null) formData.set('placeLon', String(specialty.place.lon))
    }
    if (specialty.meme) {
      formData.set('memeUrl', specialty.meme.url)
      formData.set('memeImageUrl', specialty.meme.imageUrl)
      if (specialty.meme.title) formData.set('memeTitle', specialty.meme.title)
      if (specialty.meme.videoUrl) formData.set('memeVideoUrl', specialty.meme.videoUrl)
    }
    if (specialty.track) {
      formData.set('trackId', String(specialty.track.trackId))
      formData.set('trackUrl', specialty.track.url)
      formData.set('trackCoverUrl', specialty.track.coverUrl)
      if (specialty.track.title) formData.set('trackTitle', specialty.track.title)
      if (specialty.track.artist) formData.set('trackArtist', specialty.track.artist)
    }
    for (const text of specialty.pollOptions) {
      if (text.trim()) formData.append('pollOption', text.trim())
    }
    // A specialty link (Tugtugan/Promotion) wins the link slot; clearing it
    // sends nolink so an old card doesn't linger.
    const specLink = specialty.link.trim()
    if (specLink) {
      formData.set('link', specLink)
    } else if (link.attached) {
      formData.set('link', link.attached.url)
    }
    if (!specLink && (link.dismissed || categorySpecialty(category)?.kind === 'link')) {
      formData.set('nolink', '1')
    }
    for (const id of keptIds) formData.append('keepImage', String(id))
    for (const item of newImages) formData.append('image', item.file)
    const videoId = video?.videoId ?? (initialVideo && keepVideo ? initialVideo.id : null)
    if (videoId !== null) formData.set('video', String(videoId))

    startTransition(async () => {
      let result
      try {
        result = await updatePost(postId, formData)
      } catch {
        result = { error: 'Upload failed. Try smaller images.' }
      }
      if (result.error) {
        setError(result.error)
      } else {
        // The picked video now belongs to the post — the unmount cleanup
        // must not discard it.
        if (video?.videoId) savedRef.current = true
        setVideo((v) => {
          if (v) URL.revokeObjectURL(v.previewUrl)
          return null
        })
        // Patch every mounted card in place — a router.refresh() here would
        // re-render the whole page (and reset feed pagination/scroll) when
        // every post surface already listens for POST_UPDATED.
        void getPost(postId).then((post) => {
          if (post) emitPostUpdated(post)
        })
        onDoneAction()
      }
    })
  }

  const kept = initialImages.filter((i) => keptIds.includes(i.id))
  const audienceEntry = AUDIENCE.find((a) => a.value === visibility) ?? AUDIENCE[0]
  const categoryEntry = postCategory(category)
  const hasSpecialty = Boolean(categorySpecialty(category))
  const remaining = MAX_CHARS - content.length
  const fill = Math.min(1, content.length / MAX_CHARS)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Scrollable body — same layout rhythm as the composer */}
      <div data-sheet-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-none px-4 pb-3 sm:px-5 sm:pb-4">
        {/* Audience picker — compact dropdown instead of the pill row that
            overflowed the sheet on phone widths */}
        <div ref={audienceRef} className="relative mt-3 w-fit sm:mt-4">
          <button
            type="button"
            onClick={() => setAudienceOpen((v) => !v)}
            className="flex items-center gap-1 rounded-full bg-accent-500/10 py-1.5 pl-2.5 pr-2 text-xs font-medium text-accent-700 transition-colors hover:bg-accent-500/20 active:scale-95 sm:py-1"
          >
            <audienceEntry.Icon className="h-3.5 w-3.5" />
            {audienceEntry.label}
            <ChevronDownIcon className="h-3 w-3 opacity-60" />
          </button>
          {audienceOpen && (
            <div className="glass-pop absolute left-0 top-full z-20 mt-1.5 w-60 rounded-2xl p-1.5 motion-safe:animate-menu-pop">
              {AUDIENCE.filter(
                // Only offered when the post is already subscriber-gated —
                // new locks go through the composer; the server re-checks
                // creator eligibility on save either way.
                (entry) => !('creatorOnly' in entry) || initialVisibility === 'subscribers',
              ).map(({ value, label, Icon, description }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setVisibility(value)
                    setAudienceOpen(false)
                  }}
                  className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/70"
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{label}</span>
                    <span className="block text-xs leading-snug text-neutral-500">
                      {description}
                    </span>
                  </span>
                  {visibility === value && (
                    <CheckIcon className="ml-auto mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-600" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Composer card — textarea and attachments share one tinted surface
            so the whole thing reads as a single unit */}
        <div
          className={`mt-2.5 rounded-3xl border bg-white/80 transition-shadow focus-within:ring-4 focus-within:ring-accent-500/10 sm:mt-3 ${
            categoryEntry ? CATEGORY_TINTS[categoryEntry.tint].card : 'border-neutral-200/60'
          }`}
        >
          <div className="px-3 pt-2.5">
            <CategoryPicker value={category} onChange={setCategory} compact />
          </div>
          <div aria-hidden className="mx-3 mt-1.5 border-t border-black/5" />

          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !pending && !video?.uploading)
                save()
            }}
            rows={4}
            maxLength={MAX_CHARS}
            autoFocus
            placeholder="What's on your mind?"
            className="field-sizing-content min-h-[88px] w-full resize-none bg-transparent px-4 pt-2.5 text-base leading-relaxed caret-accent-500 outline-none placeholder:text-neutral-400 sm:min-h-[110px] sm:text-[15px]"
          />

          {/* Attached video — kept unless removed */}
          {initialVideo && keepVideo && (
            <div className="px-3 pb-3">
              <div className="relative aspect-video overflow-hidden rounded-2xl border border-black/5 bg-neutral-950">
                {initialVideo.thumbnailUrl ? (
                  <BlurImage
                    src={toCdnUrl(initialVideo.thumbnailUrl) ?? initialVideo.thumbnailUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-neutral-400">
                    Video
                  </div>
                )}
                {initialVideo.status === 'processing' && (
                  <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white">
                    Processing…
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setKeepVideo(false)}
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition-transform hover:scale-105 active:scale-95"
                  aria-label="Remove video"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Newly picked video — live preview + upload progress (same as composer) */}
          {video && (
            <div className="px-3 pb-3">
              <div className="relative aspect-video overflow-hidden rounded-2xl border border-black/5 bg-neutral-950">
                <video
                  src={video.previewUrl}
                  muted
                  playsInline
                  className="h-full w-full object-contain"
                />
                {video.uploading && (
                  <>
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/50 text-white">
                      <Spinner className="h-5 w-5" />
                      <span className="text-xs font-medium">
                        Uploading video… {video.progress}%
                      </span>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                      <div
                        className="h-full bg-white/90 transition-[width] duration-200"
                        style={{ width: `${video.progress}%` }}
                      />
                    </div>
                  </>
                )}
                <button
                  type="button"
                  onClick={removeVideo}
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition-transform hover:scale-105 active:scale-95"
                  aria-label="Remove video"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Existing + newly picked images — same grid as the composer */}
          {total > 0 && (
            <div className={`grid gap-2 px-3 pb-3 ${total === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {kept.map((image) => (
                <div
                  key={`keep-${image.id}`}
                  className={`relative overflow-hidden rounded-2xl border border-black/5 ${
                    total === 1 ? 'aspect-[4/3] max-h-72' : 'aspect-square'
                  }`}
                >
                  <BlurImage
                    src={toCdnUrl(image.url)}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setKeptIds((prev) => prev.filter((id) => id !== image.id))}
                    className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition-transform hover:scale-105 active:scale-95"
                    aria-label="Remove image"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {newImages.map((item, i) => (
                <div
                  key={item.url}
                  className={`relative overflow-hidden rounded-2xl border border-black/5 ${
                    total === 1 ? 'aspect-[4/3] max-h-72' : 'aspect-square'
                  }`}
                >
                  <BlurImage
                    src={item.url}
                    alt="New image"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeNew(i)}
                    className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition-transform hover:scale-105 active:scale-95"
                    aria-label="Remove new image"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Link preview — same treatment as the composer */}
          {(link.attached || link.pending) && (
            <div className="px-3 pb-3">
              {link.attached ? (
                <LinkPreviewCard link={link.attached} onDismiss={link.dismiss} />
              ) : (
                <div className="motion-safe:animate-pulse rounded-2xl border border-black/5 bg-white/50 p-3">
                  <div className="h-3 w-24 rounded bg-neutral-300/60" />
                  <div className="mt-2 h-4 w-3/4 rounded bg-neutral-300/60" />
                  <div className="mt-1.5 h-3 w-full rounded bg-neutral-200/60" />
                </div>
              )}
            </div>
          )}

          {/* Category specialty — same widgets as the composer; polls freeze
              once votes exist. */}
          {hasSpecialty && <div aria-hidden className="mx-3 border-t border-black/5" />}
          <div className="px-3 pb-3">
            <PostSpecialtyFields
              category={category}
              values={specialty}
              onChangeAction={(patch) => setSpecialty((s) => ({ ...s, ...patch }))}
              pollLocked={(initialPoll?.totalVotes ?? 0) > 0}
            />
          </div>
        </div>

        {/* Tagged mutuals — removable chips, same "with" treatment as the composer */}
        {tagged.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:mt-3">
            <span className="flex items-center gap-1 text-xs text-neutral-500">
              <TagIcon className="h-3.5 w-3.5" /> with
            </span>
            {tagged.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={() => toggleTag(user)}
                title={`Untag ${user.name}`}
                className="flex items-center gap-1 rounded-full bg-accent-500/10 py-1.5 pl-2.5 pr-2 text-xs font-medium text-accent-700 transition-colors hover:bg-accent-500/20 active:scale-95 sm:py-1"
              >
                {user.name}
                <XIcon className="h-3 w-3 opacity-60" />
              </button>
            ))}
          </div>
        )}

        {error && (
          <p className="mt-2.5 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600 sm:mt-3">
            {error}
          </p>
        )}
      </div>

      {/* Bottom toolbar — pinned above the keyboard and the gesture bar
          instead of scrolling away with the content, same as the composer */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-black/5 px-4 pb-5 pt-3 max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5">
        <div className="flex items-center gap-2">
          <label
            aria-label={total >= MAX_IMAGES ? `Max ${MAX_IMAGES} images` : 'Add images'}
            className={`btn-accent-soft flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 sm:h-9 sm:w-9 ${
              total >= MAX_IMAGES || hasVideo ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'
            }`}
            title={total >= MAX_IMAGES ? `Max ${MAX_IMAGES} images` : 'Add images'}
          >
            <ImageIcon className="h-5 w-5" />
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              disabled={total >= MAX_IMAGES || hasVideo}
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
          <label
            aria-label="Add video (max 256MB)"
            className={`btn-accent-soft flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 sm:h-9 sm:w-9 ${
              total > 0 || hasVideo ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'
            }`}
            title="Add video (max 256MB)"
          >
            <VideoIcon className="h-5 w-5" />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              disabled={total > 0 || hasVideo}
              className="hidden"
              onChange={(e) => {
                pickVideo(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => setTagOpen(true)}
            aria-label="Tag mutuals"
            title="Tag mutuals"
            className={`btn-accent-soft flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 sm:h-9 sm:w-9 ${
              tagged.length > 0 ? 'text-accent-700' : ''
            }`}
          >
            <TagIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          {/* Character ring — fills as you type, amber near the cap, red when
              full; remaining count appears once you're close */}
          <div className="flex items-center gap-2" aria-hidden>
            {remaining <= 200 && (
              <span
                className={`text-xs font-medium tabular-nums ${
                  remaining <= 0 ? 'text-red-500' : 'text-amber-600'
                }`}
              >
                {remaining}
              </span>
            )}
            <svg viewBox="0 0 24 24" className="h-6 w-6 -rotate-90">
              <circle
                cx="12"
                cy="12"
                r={RING_R}
                fill="none"
                strokeWidth="2.5"
                className="stroke-neutral-500/20"
              />
              <circle
                cx="12"
                cy="12"
                r={RING_R}
                fill="none"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={RING_C}
                strokeDashoffset={RING_C * (1 - fill)}
                className={`transition-[stroke-dashoffset] duration-150 ${
                  remaining <= 0
                    ? 'stroke-red-500'
                    : remaining <= 200
                      ? 'stroke-amber-500'
                      : 'stroke-accent-400'
                }`}
              />
            </svg>
          </div>
          <button
            onClick={save}
            disabled={
              pending ||
              Boolean(video?.uploading) ||
              (category === 'nsfw' && !specialty.nsfwConfirm)
            }
            className="btn-primary flex min-w-[76px] items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-sm"
          >
            {pending && <Spinner className="h-3.5 w-3.5" />}
            {pending ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      <MutualTagSheet
        open={tagOpen}
        selected={tagged}
        onToggleAction={toggleTag}
        onCloseAction={() => setTagOpen(false)}
      />
    </div>
  )
}
