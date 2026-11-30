'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition, type TouchEvent } from 'react'

import { impactTick } from '@/lib/haptics'

// Finger travel that triggers a refresh, and the max the indicator follows.
const PTR_TRIGGER_PX = 72
const PTR_MAX_PX = 110
// Pull distance is damped — matches the resistive feel of native overscroll.
const PTR_RESISTANCE = 0.45

// Pull-to-refresh for window-scrolled feeds. Spread the returned handlers on
// the feed root; the pull only engages while the window is already at its
// top so it never fights inner scroll regions or the sheet-drag gesture.
// The native overscroll bounce supplies the visual stretch — we just track
// finger distance with passive handlers, so no preventDefault is needed
// (React's touch listeners are passive anyway). Chrome's own pull-to-refresh
// is suppressed by overscroll-behavior-y: contain on <html>.
export function usePullToRefresh() {
  const router = useRouter()
  const [refreshing, startRefresh] = useTransition()
  const [pull, setPull] = useState(0)
  const gesture = useRef({ startY: 0, active: false })

  const onTouchStart = (e: TouchEvent<HTMLElement>) => {
    gesture.current = { startY: e.touches[0].clientY, active: window.scrollY <= 0 }
  }

  const onTouchMove = (e: TouchEvent<HTMLElement>) => {
    if (!gesture.current.active) return
    // The page caught up and started scrolling — abandon the pull.
    if (window.scrollY > 0) {
      gesture.current.active = false
      setPull(0)
      return
    }
    const dy = Math.max(0, e.touches[0].clientY - gesture.current.startY)
    setPull(Math.min(PTR_MAX_PX, dy * PTR_RESISTANCE))
  }

  const onTouchEnd = () => {
    if (!gesture.current.active) return
    gesture.current.active = false
    if (pull >= PTR_TRIGGER_PX) {
      impactTick()
      startRefresh(async () => {
        router.refresh()
        // refresh() isn't awaitable — hold the indicator briefly so the
        // spinner doesn't flicker on fast responses.
        await new Promise((resolve) => setTimeout(resolve, 800))
      })
    }
    setPull(0)
  }

  return {
    pull,
    refreshing,
    handlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd },
  }
}
