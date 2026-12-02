// Report reasons shared by the reports collection's select field and the
// reason picker in ReportPostSheet — keeps the two lists from drifting.
export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'hate_speech', label: 'Hate speech' },
  { value: 'sexual_content', label: 'Nudity or sexual content' },
  { value: 'violence', label: 'Violence or threats' },
  { value: 'misinformation', label: 'False information' },
  { value: 'self_harm', label: 'Self-harm or suicide' },
  { value: 'other', label: 'Something else' },
] as const

export type ReportReason = (typeof REPORT_REASONS)[number]['value']

export const isReportReason = (value: unknown): value is ReportReason =>
  typeof value === 'string' && REPORT_REASONS.some((r) => r.value === value)

export const reportReason = (value: string | null | undefined) =>
  REPORT_REASONS.find((r) => r.value === value)
