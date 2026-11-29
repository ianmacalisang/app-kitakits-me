'use client'

import { memo } from 'react'

import { getSpinVoiceTicket } from '@/actions/spin'
import { VoiceMic } from '@/components/VoiceMic'

// Voice for a Spin circle — every member can publish (it's a hangout, not a
// stage), so the mic is always offered and the denied path is unreachable
// in practice; it stays for the non-member edge the SFU would reject anyway.
export const SpinMic = memo(function SpinMic({
  roomId,
  onSpeakers,
}: {
  roomId: number
  onSpeakers?: (ids: number[]) => void
}) {
  return (
    <VoiceMic
      roomId={roomId}
      canSpeak
      getTicket={getSpinVoiceTicket}
      deniedMessage="Only players in this room can use the mic."
      idleLabel="Circle chat is open"
      audioProfile="speech"
      onSpeakers={onSpeakers}
    />
  )
})
