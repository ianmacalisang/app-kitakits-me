// Server-side helpers for image uploads — Node only (Buffer), never import
// from client components.

// Magic bytes → MIME for the image formats the media collection accepts.
// Android pickers sometimes hand over photos with an empty or generic MIME
// type; uploading those as-is fails the collection's image/* restriction.
const sniffImageMime = (bytes: Buffer): string | null => {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return 'image/png'
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38)
    return 'image/gif'
  // RIFF container with a WEBP form type.
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
    return 'image/webp'
  // ISO-BMFF: 'ftyp' box at offset 4 followed by a brand code.
  if (bytes.subarray(4, 8).toString('latin1') === 'ftyp') {
    const brand = bytes.subarray(8, 12).toString('latin1')
    if (/^(heic|heix|hevc|hevx|mif1|msf1)/.test(brand)) return 'image/heic'
    if (/^(avif|avis)/.test(brand)) return 'image/avif'
  }
  const head = bytes.subarray(0, 64).toString('utf8').trimStart()
  if (head.startsWith('<svg') || head.startsWith('<?xml')) return 'image/svg+xml'
  return null
}

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/svg+xml': 'svg',
}

// Buffers a picked File and returns the file object payload.create expects,
// or null when the bytes aren't a recognizable image. A missing/generic
// MIME is recovered by sniffing the header, and a missing extension is
// appended so the stored file keeps a usable suffix.
export async function prepareImageFile(
  file: File,
): Promise<{ data: Buffer; mimetype: string; name: string; size: number } | null> {
  const data = Buffer.from(await file.arrayBuffer())
  const mimetype = file.type.startsWith('image/') ? file.type : sniffImageMime(data)
  if (!mimetype) return null
  let name = file.name
  if (!/\.[a-z0-9]{1,5}$/i.test(name)) name = `${name || 'image'}.${EXT[mimetype] ?? 'jpg'}`
  return { data, mimetype, name, size: data.length }
}
