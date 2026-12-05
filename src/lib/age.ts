export const NSFW_MIN_AGE = 18

// Whole years since the birthday — null when the date is missing/unparsable.
export function ageFrom(isoDate: string | null | undefined): number | null {
  if (!isoDate) return null
  const birth = new Date(isoDate)
  if (Number.isNaN(birth.getTime())) return null
  const now = new Date()
  let age = now.getFullYear() - birth.getFullYear()
  const monthDelta = now.getMonth() - birth.getMonth()
  if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < birth.getDate())) age--
  return age
}

export const isAdult = (isoDate: string | null | undefined): boolean =>
  (ageFrom(isoDate) ?? -1) >= NSFW_MIN_AGE
