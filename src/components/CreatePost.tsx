'use client'

import { useRouter } from 'next/navigation'
import { memo, useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import { Upload } from 'tus-js-client'

import { createPost } from '@/actions/posts'
import { updateDefaultPostVisibility } from '@/actions/users'
import { createVideoUpload, discardVideo, markVideoUploaded } from '@/actions/videos'
import {
  CATEGORY_TINTS,
  categorySpecialty,
  type PostCategory,
  postCategory,
} from '@/lib/categories'
import { toast } from '@/lib/events'
import { compressImage, isMaybeImage } from '@/lib/image'
import type { PostTagData, PostVisibility } from '@/lib/serialize'

import { Avatar } from './Avatar'
import { CategoryPicker } from './CategoryPicker'
import { BlurImage } from './BlurImage'
import { LinkPreviewCard } from './LinkPreviewCard'
import { MutualTagSheet } from './MutualTagSheet'
import {
  PostSpecialtyFields,
  emptySpecialty,
  type SpecialtyValues,
} from './PostSpecialtyFields'
import {
  CheckIcon,
  ChevronDownIcon,
  EyeIcon,
  ImageIcon,
  PlusIcon,
  StarIcon,
  TagIcon,
  UserIcon,
  UsersIcon,
  VideoIcon,
  XIcon,
} from './icons'
import { Spinner } from './Spinner'
import { useLinkPreview } from './useLinkPreview'
import { useSheetDragClose } from './useSheetDrag'
import { useVisualViewportSheet } from './useVisualViewportSheet'

const CLOSE_MS = 300
const MAX_IMAGES = 10
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MAX_CHARS = 2000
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

export const CreatePost = memo(function CreatePost({
  avatarUrl,
  name,
  defaultVisibility,
  canPostSubscribers = false,
}: {
  avatarUrl?: string
  name: string
  defaultVisibility: PostVisibility
  canPostSubscribers?: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [content, setContent] = useState('')
  const [images, setImages] = useState<{ file: File; url: string }[]>([])
  const [video, setVideo] = useState<PickedVideo | null>(null)
  const [visibility, setVisibility] = useState<PostVisibility>(defaultVisibility)
  const [category, setCategory] = useState<PostCategory | null>('kwento')
  const [specialty, setSpecialty] = useState<SpecialtyValues>(emptySpecialty)
  const [tagged, setTagged] = useState<PostTagData[]>([])
  const [tagOpen, setTagOpen] = useState(false)
  const [audienceOpen, setAudienceOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  // First URL in the body → once the embed/OG card resolves it replaces the
  // raw link in the text (Facebook-style). Dismissal is sent as nolink.
  const stripLink = useCallback((raw: string) => {
    setContent((c) =>
      c.replace(raw, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim(),
    )
  }, [])
  // A filled specialty link takes the post's single link slot — suspend the
  // inline-URL detection so its card doesn't preview what won't be attached.
  const link = useLinkPreview(specialty.link.trim() ? '' : content, undefined, stripLink)
  const formRef = useRef<HTMLFormElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLInputElement>(null)
  const uploadRef = useRef<Upload | null>(null)
  const audienceRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)

  // Saved on the user record so the choice follows the account across
  // browsers. Fire-and-forget — local state already reflects the pick.
  const chooseVisibility = (value: PostVisibility) => {
    setVisibility(value)
    void updateDefaultPostVisibility(value)
  }

  // The sheet caps the count — toggling just adds/removes here.
  const toggleTag = (user: PostTagData) => {
    setTagged((prev) =>
      prev.some((u) => u.id === user.id)
        ? prev.filter((u) => u.id !== user.id)
        : [...prev, { id: user.id, name: user.name, username: user.username }],
    )
  }

  const addFiles = (files: FileList | null) => {
    if (!files) return
    const slots = MAX_IMAGES - images.length
    const picked = Array.from(files)
      .filter(isMaybeImage)
      .slice(0, Math.max(0, slots))
    if (picked.length === 0) return
    setError(null)
    removeVideo()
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
      setImages((prev) => [
        ...prev,
        ...kept.map((file) => ({ file, url: URL.createObjectURL(file) })),
      ])
    })
  }

  const removeImage = (index: number) => {
    const item = images[index]
    if (!item) return
    URL.revokeObjectURL(item.url)
    setImages(images.filter((_, i) => i !== index))
  }

  const clearImages = () => {
    for (const item of images) URL.revokeObjectURL(item.url)
    setImages([])
  }

  // Videos upload straight to Bunny via TUS — the file never passes through
  // the app server, so large videos aren't limited by the request body cap.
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
    clearImages()
    void startVideoUpload(file)
  }

  const removeVideo = () => {
    const pending = uploadRef.current
    uploadRef.current = null
    if (pending) void pending.abort()
    setVideo((v) => {
      if (!v) return v
      URL.revokeObjectURL(v.previewUrl)
      if (v.videoId) void discardVideo(v.videoId)
      return null
    })
  }

  const categoryEntry = postCategory(category)
  const hasSpecialty = Boolean(categorySpecialty(category))
  const audienceEntry = AUDIENCE.find((a) => a.value === visibility) ?? AUDIENCE[0]

  const remaining = MAX_CHARS - content.length
  const fill = Math.min(1, content.length / MAX_CHARS)
  const canPost =
    (Boolean(content.trim()) ||
      images.length > 0 ||
      (video?.videoId != null && !video.uploading) ||
      link.attached !== null) &&
    // NSFW needs the in-form acknowledgment switch on before it can post.
    (category !== 'nsfw' || specialty.nsfwConfirm)

  const close = useCallback(() => {
    if (closing) return
    setClosing(true)
    setTimeout(() => {
      setOpen(false)
      setClosing(false)
    }, CLOSE_MS)
  }, [closing])

  // No drag-to-dismiss — a stray swipe down while composing would wipe the
  // draft. The sheet still closes via Cancel, Escape, and the hardware back
  // button (see the data-sheet wiring in useSheetDragClose).
  const sheetDrag = useSheetDragClose(close, { draggable: false })

  // Lock scroll and support Escape while the composer modal is open.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (audienceOpen) {
        setAudienceOpen(false)
        return
      }
      close()
    }
    const onClick = (e: MouseEvent) => {
      if (!audienceRef.current?.contains(e.target as Node)) setAudienceOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
      document.body.style.overflow = ''
    }
  }, [open, close, audienceOpen])

  // Keep the overlay inside the visual viewport — the software keyboard only
  // shrinks the visual viewport, so without this the browser pans the page to
  // reveal the focused textarea and pushes the sheet's header off the top.
  useVisualViewportSheet(overlayRef, open)

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const formData = new FormData(form)
    for (const item of images) formData.append('image', item.file)
    startTransition(async () => {
      let result
      try {
        result = await createPost({}, formData)
      } catch {
        result = { error: 'Upload failed. Try smaller images.' }
      }
      if (result.error) {
        setError(result.error)
      } else {
        form.reset()
        clearImages()
        setVideo((v) => {
          if (v) URL.revokeObjectURL(v.previewUrl)
          return null
        })
        setContent('')
        link.reset()
        setTagged([])
        setError(null)
        setCategory('kwento')
        setSpecialty(emptySpecialty())
        toast('Posted!')
        router.refresh()
        close()
      }
    })
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Create post"
        title="Create"
        className="relative flex items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95 sm:-my-6"
      >
        <span
          aria-hidden
          className="absolute inset-0 rounded-full opacity-0 ring-2 ring-emerald-400/70 max-sm:hidden motion-safe:animate-mail-ring"
        />
        <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/40 ring-2 ring-white/60 sm:h-16 sm:w-16 sm:ring-4">
          <PlusIcon className="h-6 w-6 sm:h-7 sm:w-7" />
        </span>
      </button>

      {/* Composer modal — sliding bottom sheet on mobile, dialog on desktop.
          Portaled to body so the glass dock's backdrop-filter can't trap it. */}
      {open &&
        createPortal(
          <div
            ref={overlayRef}
            className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-4"
          >
            <div
              className={`absolute inset-0 bg-accent-950/40 backdrop-blur-sm ${
                closing ? 'motion-safe:animate-fade-out' : 'motion-safe:animate-fade-in'
              }`}
            />
            <div
              {...sheetDrag}
              className={`glass relative flex h-full w-full max-w-lg touch-manipulation flex-col overflow-hidden rounded-t-[28px] [-webkit-tap-highlight-color:transparent] sm:h-auto sm:max-h-[85vh] sm:rounded-[28px] ${
                closing
                  ? 'motion-safe:animate-sheet-down sm:motion-safe:animate-dialog-out'
                  : 'motion-safe:animate-sheet-up sm:motion-safe:animate-dialog-in'
              }`}
            >
              {/* iOS sheet drag handle (mobile) */}
              <div
                data-sheet-handle
                className="mx-auto mb-1 mt-2 h-1.5 w-10 shrink-0 rounded-full bg-neutral-300/80 sm:hidden"
              />

              <form ref={formRef} onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                {/* Header: Cancel / title / Post — iOS compose bar */}
                <div
                  data-sheet-handle
                  className="flex shrink-0 items-center justify-between border-b border-black/5 px-4 pb-3 pt-1 sm:px-5 sm:pt-3"
                >
                  <button
                    type="button"
                    onClick={close}
                    className="w-14 py-1 text-left text-[15px] text-neutral-500 transition-colors hover:text-neutral-800"
                  >
                    Cancel
                  </button>
                  <h2 className="text-[15px] font-semibold">New Post</h2>
                  <button
                    type="submit"
                    disabled={pending || !canPost || Boolean(video?.uploading)}
                    className="btn-primary flex min-w-[76px] items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm sm:py-1.5"
                  >
                    {pending && <Spinner className="h-3.5 w-3.5" />}
                    {pending ? 'Posting…' : 'Post'}
                  </button>
                </div>

                {/* Scrollable body — the software keyboard squeezes this
                    region while the header and toolbar stay pinned. */}
                <div
                  data-sheet-scroll
                  className="min-h-0 flex-1 overflow-y-auto overscroll-none px-4 pb-3 sm:px-5 sm:pb-4"
                >
                  {/* Identity row */}
                  <div className="flex items-center gap-3 pt-3 sm:pt-4">
                    <Avatar src={avatarUrl} name={name} />
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold leading-tight">{name}</p>

                      {/* Audience picker */}
                      <div ref={audienceRef} className="relative mt-1 w-fit">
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
                              (entry) => !('creatorOnly' in entry) || canPostSubscribers,
                            ).map(({ value, label, Icon, description }) => (
                              <button
                                key={value}
                                type="button"
                                onClick={() => {
                                  chooseVisibility(value)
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
                    </div>
                  </div>

                  {/* Composer card — textarea and attachments share one tinted
                    surface so the whole thing reads as a single unit */}
                  <div
                    className={`mt-2.5 rounded-3xl border bg-white/80 transition-shadow focus-within:ring-4 focus-within:ring-accent-500/10 sm:mt-3 ${
                      categoryEntry
                        ? CATEGORY_TINTS[categoryEntry.tint].card
                        : 'border-neutral-200/60'
                    }`}
                  >
                    <div className="px-3 pt-2.5">
                      <CategoryPicker value={category} onChange={setCategory} compact />
                    </div>
                    <div aria-hidden className="mx-3 mt-1.5 border-t border-black/5" />

                    <textarea
                      name="content"
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          (e.metaKey || e.ctrlKey) &&
                          e.key === 'Enter' &&
                          canPost &&
                          !video?.uploading
                        )
                          formRef.current?.requestSubmit()
                      }}
                      maxLength={MAX_CHARS}
                      rows={3}
                      autoFocus
                      placeholder={(
                        categoryEntry?.prompt ?? "What's on your mind, {name}…"
                      ).replace('{name}', name.split(' ')[0])}
                      className="field-sizing-content min-h-[88px] w-full resize-none bg-transparent px-4 pt-2.5 text-base leading-relaxed caret-accent-500 outline-none placeholder:text-neutral-400 sm:min-h-[110px] sm:text-[15px]"
                    />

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

                    {images.length > 0 && (
                      <div
                        className={`grid gap-2 px-3 pb-3 ${
                          images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                        }`}
                      >
                        {images.map((item, i) => (
                          <div
                            key={item.url}
                            className={`relative overflow-hidden rounded-2xl border border-black/5 ${
                              images.length === 1 ? 'aspect-[4/3] max-h-72' : 'aspect-square'
                            }`}
                          >
                            <BlurImage
                              src={item.url}
                              alt="Selected image"
                              className="h-full w-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => removeImage(i)}
                              className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition-transform hover:scale-105 active:scale-95"
                              aria-label="Remove image"
                            >
                              <XIcon className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Link preview — once resolved the card replaces the
                        raw URL in the text; the X detaches it (nolink). */}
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

                    {/* Category specialty — poll options, mood chips, a
                        geo-tagged place, or a dedicated link, depending on
                        the picked category. */}
                    {hasSpecialty && (
                      <div aria-hidden className="mx-3 border-t border-black/5" />
                    )}
                    <div className="px-3 pb-3">
                      <PostSpecialtyFields
                        category={category}
                        values={specialty}
                        onChangeAction={(patch) =>
                          setSpecialty((s) => ({ ...s, ...patch }))
                        }
                        popupSearch
                      />
                    </div>
                  </div>

                  {/* Tagged mutuals — removable chips, Facebook-style "with" */}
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

                {/* Bottom toolbar — pinned above the keyboard and the gesture
                    bar instead of scrolling away with the content. */}
                <input type="hidden" name="visibility" value={visibility} />
                <input type="hidden" name="category" value={category ?? ''} />
                <input type="hidden" name="tagged" value={tagged.map((u) => u.id).join(',')} />
                {specialty.mood && <input type="hidden" name="mood" value={specialty.mood} />}
                {specialty.heat && <input type="hidden" name="heat" value={specialty.heat} />}
                {specialty.verdict && <input type="hidden" name="verdict" value="1" />}
                {specialty.place && (
                  <>
                    <input type="hidden" name="placeName" value={specialty.place.name} />
                    {specialty.place.label && (
                      <input type="hidden" name="placeLabel" value={specialty.place.label} />
                    )}
                    {specialty.place.type && (
                      <input type="hidden" name="placeType" value={specialty.place.type} />
                    )}
                    {specialty.place.lat != null && (
                      <input type="hidden" name="placeLat" value={specialty.place.lat} />
                    )}
                    {specialty.place.lon != null && (
                      <input type="hidden" name="placeLon" value={specialty.place.lon} />
                    )}
                  </>
                )}
                {specialty.meme && (
                  <>
                    <input type="hidden" name="memeUrl" value={specialty.meme.url} />
                    <input type="hidden" name="memeImageUrl" value={specialty.meme.imageUrl} />
                    {specialty.meme.title && (
                      <input type="hidden" name="memeTitle" value={specialty.meme.title} />
                    )}
                    {specialty.meme.videoUrl && (
                      <input type="hidden" name="memeVideoUrl" value={specialty.meme.videoUrl} />
                    )}
                  </>
                )}
                {specialty.track && (
                  <>
                    <input type="hidden" name="trackId" value={specialty.track.trackId} />
                    <input type="hidden" name="trackUrl" value={specialty.track.url} />
                    <input type="hidden" name="trackCoverUrl" value={specialty.track.coverUrl} />
                    {specialty.track.title && (
                      <input type="hidden" name="trackTitle" value={specialty.track.title} />
                    )}
                    {specialty.track.artist && (
                      <input type="hidden" name="trackArtist" value={specialty.track.artist} />
                    )}
                  </>
                )}
                {specialty.pollOptions
                  .filter((text) => text.trim())
                  .map((text) => (
                    <input key={text} type="hidden" name="pollOption" value={text.trim()} />
                  ))}
                {/* A specialty link (Tugtugan/Promotion) wins the link slot
                    over the auto-detected inline-URL card. */}
                {specialty.link.trim() ? (
                  <input type="hidden" name="link" value={specialty.link.trim()} />
                ) : (
                  <>
                    {link.attached && (
                      <input type="hidden" name="link" value={link.attached.url} />
                    )}
                    {link.dismissed && <input type="hidden" name="nolink" value="1" />}
                  </>
                )}
                {video && !video.uploading && video.videoId !== null && (
                  <input type="hidden" name="video" value={video.videoId} />
                )}
                <div className="flex shrink-0 items-center justify-between gap-3 border-t border-black/5 px-4 pb-5 pt-3 max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5">
                  <div className="flex items-center gap-2">
                    <label
                      aria-label={
                        images.length >= MAX_IMAGES ? `Max ${MAX_IMAGES} images` : 'Add images'
                      }
                      className={`btn-accent-soft flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 sm:h-9 sm:w-9 ${
                        images.length >= MAX_IMAGES || video !== null
                          ? 'cursor-not-allowed opacity-40'
                          : 'cursor-pointer'
                      }`}
                      title={
                        images.length >= MAX_IMAGES ? `Max ${MAX_IMAGES} images` : 'Add images'
                      }
                    >
                      <ImageIcon className="h-5 w-5" />
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={images.length >= MAX_IMAGES || video !== null}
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
                        images.length > 0 || video !== null
                          ? 'cursor-not-allowed opacity-40'
                          : 'cursor-pointer'
                      }`}
                      title="Add video (max 256MB)"
                    >
                      <VideoIcon className="h-5 w-5" />
                      <input
                        ref={videoRef}
                        type="file"
                        accept="video/*"
                        disabled={images.length > 0 || video !== null}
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

                  {/* Character ring — fills as you type, amber near the cap,
                      red when full; remaining count appears once you're close */}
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
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      <MutualTagSheet
        open={tagOpen}
        selected={tagged}
        onToggleAction={toggleTag}
        onCloseAction={() => setTagOpen(false)}
      />
    </>
  )
})
