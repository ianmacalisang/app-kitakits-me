// Client-side image optimization — downscale + re-encode to WebP before upload.
// Keeps animated GIFs and SVGs as-is; falls back to the original file when the
// re-encode isn't smaller. HEIC is decoded through a bundled libheif build
// (see decodeBitmap); null means neither path produced a usable image.

const SKIP_TYPES = new Set(['image/gif', 'image/svg+xml'])

// Types Android content providers attach to real photos when they don't
// report one — the bytes get sniffed to recover the actual format.
const GENERIC_TYPES = new Set(['', 'application/octet-stream'])

// File-picker gate for photo inputs: lets real images through, plus the
// generic/empty MIME Android pickers attach to perfectly good photos —
// compressImage sniffs those and reports undecodable bytes as null.
export const isMaybeImage = (file: File): boolean =>
  GENERIC_TYPES.has(file.type) || file.type.startsWith('image/')

// Header-byte sniffing — enough to identify the common formats and recover
// a MIME type the picker didn't supply.
const sniffImageType = async (file: File): Promise<string | null> => {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg'
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png'
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif'
  // RIFF container with a WEBP form type.
  if (b[0] === 0x52 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return 'image/webp'
  // ISO-BMFF: 'ftyp' box at offset 4 followed by a brand code.
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11])
    if (/^(heic|heix|mif1|msf1)/.test(brand)) return 'image/heic'
    if (/^(avif|avis)/.test(brand)) return 'image/avif'
  }
  // SVG is text — only trust an explicit markup opening.
  const text = new TextDecoder().decode(b.slice(0, 8))
  if (text.startsWith('<svg') || text.startsWith('<?xml')) return 'image/svg+xml'
  return null
}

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
  // Android pickers often report photos with an empty or generic MIME —
  // sniff the header bytes and re-wrap so the rest of the pipeline (and the
  // server's mimeTypes check) sees the real type.
  if (GENERIC_TYPES.has(file.type)) {
    const sniffed = await sniffImageType(file).catch(() => null)
    if (sniffed) file = new File([file], file.name, { type: sniffed })
  }
  // Still generic — the bytes weren't recognized. Let the decoder try, but
  // the raw file can never be uploaded: the server requires image/*.
  const rawUnsafe = GENERIC_TYPES.has(file.type)

  if (SKIP_TYPES.has(file.type) || (!rawUnsafe && !file.type.startsWith('image/'))) {
    return file
  }

  try {
    const bitmap = await decodeBitmap(file)
    if (!bitmap) return null

    // Small enough in both dimensions and bytes — keep the original, but
    // only when the MIME is real; generic files must leave as WebP.
    if (
      !FORCE_TYPES.has(file.type) &&
      !rawUnsafe &&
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
    if (!best) return rawUnsafe ? null : file
    if (best.size >= file.size && !couldBeHeic(file) && !rawUnsafe) return file

    const name = file.name.replace(/\.[^.]+$/, '') || 'image'
    return new File([best], `${name}.webp`, { type: 'image/webp' })
  } catch {
    // Undecodable here means undecodable for most viewers — uploading the raw
    // file would produce posts that only render on Safari.
    return null
  }
}
