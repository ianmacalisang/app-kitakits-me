// Client-side image optimization — downscale + re-encode to WebP before upload.
// Keeps animated GIFs and SVGs as-is; falls back to the original file when the
// re-encode isn't smaller. HEIC is decoded through a bundled libheif build
// (see decodeBitmap); null means neither path produced a usable image.

const SKIP_TYPES = new Set(['image/gif', 'image/svg+xml'])

// iPhone photos arrive as HEIC — browsers other than Safari can't render
// them, so always re-encode even when the file is already small enough.
const FORCE_TYPES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
])

// Android pickers often hand HEIC over with an empty or generic MIME, so the
// type set alone isn't a reliable detector — check the extension too, and
// let untyped files try (heicTo sniffs the ftyp box and throws otherwise).
const couldBeHeic = (file: File) =>
  file.type === '' || FORCE_TYPES.has(file.type) || /\.hei[cf]$/i.test(file.name)

// createImageBitmap covers everything browsers render natively; HEIC outside
// Safari needs the bundled libheif decoder (heic-to — ~3MB incl. WASM), kept
// behind a dynamic import so it only downloads when a HEIC file is picked.
const decodeBitmap = async (file: File): Promise<ImageBitmap | null> => {
  try {
    return await createImageBitmap(file)
  } catch {
    if (!couldBeHeic(file)) return null
    try {
      const { heicTo } = await import('heic-to')
      return await heicTo({ blob: file, type: 'bitmap' })
    } catch {
      return null
    }
  }
}

// Output budget per image — the encode loop below trades quality, then
// dimensions, until the WebP lands under this (usually ~60–100KB).
const TARGET_BYTES = 100 * 1024
const MAX_ATTEMPTS = 8
const MIN_DIMENSION = 240

export async function compressImage(
  file: File,
  {
    maxSize = 1920,
    targetBytes = TARGET_BYTES,
    quality = 0.82,
  }: { maxSize?: number; targetBytes?: number; quality?: number } = {},
): Promise<File | null> {
  if (SKIP_TYPES.has(file.type) || (file.type !== '' && !file.type.startsWith('image/'))) {
    return file
  }

  try {
    const bitmap = await decodeBitmap(file)
    if (!bitmap) return null

    // Small enough in both dimensions and bytes — keep the original.
    if (
      !FORCE_TYPES.has(file.type) &&
      Math.max(bitmap.width, bitmap.height) <= maxSize &&
      file.size <= targetBytes
    ) {
      bitmap.close()
      return file
    }

    const encode = (width: number, height: number, q: number) => {
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(width))
      canvas.height = Math.max(1, Math.round(height))
      const ctx = canvas.getContext('2d')
      if (!ctx) return Promise.resolve(null)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', q))
    }

    const initialScale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
    let width = bitmap.width * initialScale
    let height = bitmap.height * initialScale
    let q = quality
    let best: Blob | null = null

    // Iteratively lower quality, then shrink dimensions, until under targetBytes.
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const blob = await encode(width, height, q)
      if (blob && (!best || blob.size < best.size)) best = blob
      if (!blob || blob.size <= targetBytes) break

      if (q > 0.5) {
        q -= 0.15
      } else {
        width *= 0.7
        height *= 0.7
        q = 0.6
        if (Math.min(width, height) < MIN_DIMENSION) break
      }
    }
    bitmap.close()

    // HEIC and untyped sources can't go out raw — they render nowhere or
    // only on Safari — so for them the WebP re-encode is mandatory even when
    // it isn't smaller than the original.
    if (!best || (best.size >= file.size && !couldBeHeic(file))) return file

    const name = file.name.replace(/\.[^.]+$/, '') || 'image'
    return new File([best], `${name}.webp`, { type: 'image/webp' })
  } catch {
    // Undecodable here means undecodable for most viewers — uploading the raw
    // file would produce posts that only render on Safari.
    return null
  }
}
