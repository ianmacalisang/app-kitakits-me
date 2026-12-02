'use client'

import { useState } from 'react'

import { AuthPrompt } from './AuthPrompt'
import { FlagIcon } from './icons'
import { ReportPostSheet } from './ReportPostSheet'

// Standalone report entry point for post layouts without the long-press
// action sheet (PhotoPost action row, ReelPost rail). Signed-out viewers get
// the login gate like every other interaction.
export function ReportPostButton({
  postId,
  authenticated = true,
  onDark = false,
  iconClassName = 'h-5 w-5',
}: {
  postId: number
  authenticated?: boolean
  // Renders legibly over dark media (reels overlay rail).
  onDark?: boolean
  iconClassName?: string
}) {
  const [reportOpen, setReportOpen] = useState(false)
  const [authPromptOpen, setAuthPromptOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => (authenticated ? setReportOpen(true) : setAuthPromptOpen(true))}
        aria-label="Report post"
        className={`-m-2 p-2 text-sm transition-colors ${
          onDark ? 'text-white/85 hover:text-white' : 'text-red-500 hover:text-red-600'
        }`}
      >
        <FlagIcon className={iconClassName} />
      </button>
      {reportOpen && (
        <ReportPostSheet postId={postId} onCloseAction={() => setReportOpen(false)} />
      )}
      <AuthPrompt open={authPromptOpen} onCloseAction={() => setAuthPromptOpen(false)} />
    </>
  )
}
