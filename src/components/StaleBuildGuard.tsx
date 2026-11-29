'use client'

import { useEffect } from 'react'

// Reloads the page when the client is running a stale build — a server
// action 404s ("Failed to find Server Action") or a route chunk fails to
// load — so the tab converges onto the current deployment instead of
// spamming dead action calls forever. This is the client-side half of
// version-skew protection; deploymentId covers navigations, this covers
// pages that never navigate.
const RELOAD_THROTTLE_MS = 10_000

const isStaleBuildRejection = (reason: unknown): boolean => {
  const message = reason instanceof Error ? reason.message : String(reason ?? '')
  return (
    message.includes('was not found on the server') ||
    message.includes('Failed to find Server Action') ||
    message.includes('failed-to-find-server-action')
  )
}

const isChunkLoadError = (error: unknown): boolean => {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '')
  return message.includes('ChunkLoadError') || message.includes('Loading chunk')
}

export function StaleBuildGuard() {
  useEffect(() => {
    let lastReloadAt = 0
    const reloadOnce = () => {
      const now = Date.now()
      if (now - lastReloadAt < RELOAD_THROTTLE_MS) return
      if (document.visibilityState !== 'visible') return
      lastReloadAt = now
      window.location.reload()
    }

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (isStaleBuildRejection(event.reason)) reloadOnce()
    }
    const onError = (event: ErrorEvent) => {
      if (isChunkLoadError(event.error ?? event.message)) reloadOnce()
    }

    window.addEventListener('unhandledrejection', onUnhandledRejection)
    window.addEventListener('error', onError)
    return () => {
      window.removeEventListener('unhandledrejection', onUnhandledRejection)
      window.removeEventListener('error', onError)
    }
  }, [])

  return null
}
