'use client'

import { Capacitor } from '@capacitor/core'
import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'

import { storePushToken } from '@/lib/pushToken'

const APP_HOSTS = ['kitakits.me', 'www.kitakits.me']
const APP_ROOTS = ['/', '/home', '/login']

// Resumes fresher than this keep in-memory state; longer backgrounding
// leaves badge counts and feeds stale, so the app refetches on return.
const RESUME_REFRESH_AFTER_MS = 60_000

// Bridges the Capacitor shell and the web app: status-bar styling, the
// Android hardware back button, universal/app links (warm + cold start),
// foreground refresh, and push registration. Renders nothing and every
// effect no-ops in a regular browser. Plugin modules are imported lazily so
// the web bundle doesn't pay for them.
export function NativeBridge({
  theme,
  isAuthenticated,
}: {
  theme: string
  isAuthenticated: boolean
}) {
  const router = useRouter()
  // getLaunchUrl() returns the launch URL for the app's whole lifetime —
  // consume it once or every effect re-run would re-navigate to it.
  const launchUrlHandled = useRef(false)

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let cancelled = false
    let backgroundedAt = 0
    const cleanups: (() => void)[] = []

    // 'system' resolves through the OS preference at apply time; the media
    // query re-applies when the user flips it while the app is open —
    // otherwise a light-mode phone gets invisible light glyphs.
    const prefersDark = () =>
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)

    const routeExternalUrl = (url: string) => {
      try {
        const target = new URL(url)
        if (APP_HOSTS.includes(target.hostname)) {
          router.push(target.pathname + target.search + target.hash)
        }
      } catch {
        /* malformed URL — ignore */
      }
    }

    const setup = async () => {
      const [{ StatusBar, Style }, { App }, { PushNotifications }, { SplashScreen }] =
        await Promise.all([
          import('@capacitor/status-bar'),
          import('@capacitor/app'),
          import('@capacitor/push-notifications'),
          import('@capacitor/splash-screen'),
        ])
      // The splash is held from launch (launchAutoHide: false) — lift it
      // once the app has painted a real frame. The load listener covers
      // cold loads; readyState 'complete' covers SPA mounts. The timeout
      // is the guarantee it can never stick if the load stalls.
      const hideSplash = () => SplashScreen.hide().catch(() => {})
      const hideAfterPaint = () => requestAnimationFrame(() => requestAnimationFrame(hideSplash))
      if (document.readyState === 'complete') {
        hideAfterPaint()
      } else {
        window.addEventListener('load', hideAfterPaint, { once: true })
      }
      setTimeout(hideSplash, 4000)
      if (cancelled) return

      // Dark theme → light status-bar glyphs; light theme → dark glyphs.
      const applyStatusBar = () =>
        StatusBar.setStyle({ style: prefersDark() ? Style.Dark : Style.Light }).catch(() => {})
      applyStatusBar()
      const themeMq = window.matchMedia('(prefers-color-scheme: dark)')
      themeMq.addEventListener('change', applyStatusBar)
      cleanups.push(() => themeMq.removeEventListener('change', applyStatusBar))

      // Hardware back: pseudo-fullscreen video claims it first (the Android
      // WebView declines the Fullscreen API, so PostVideo fakes it with a
      // fixed overlay — see .video-pseudo-fs), then web history; at the app
      // roots the app backgrounds instead of exiting. The event's canGoBack
      // is ignored on purpose: it reads the native WebView's back-forward
      // list, which doesn't observe renderer-side history.pushState entries
      // (a known Android WebView gap — issuetracker 311440496), so it stays
      // false across every client-side route and every press would fall
      // through to minimizeApp. history.back() traverses the same session
      // history the router pushed, so the pathname check alone decides.
      const backSub = App.addListener('backButton', () => {
        if (document.querySelector('.video-pseudo-fs')) {
          window.dispatchEvent(new CustomEvent('app:exit-pseudo-fs'))
          return
        }
        // An open sheet claims back before route navigation — useSheetDragClose
        // marks sheet roots [data-sheet] and listens for this event on the
        // element itself. Portals mount in order, so the last match is the
        // topmost sheet.
        const sheets = document.querySelectorAll<HTMLElement>('[data-sheet]')
        if (sheets.length > 0) {
          sheets[sheets.length - 1].dispatchEvent(new CustomEvent('app:close-sheet'))
          return
        }
        if (APP_ROOTS.includes(window.location.pathname)) {
          App.minimizeApp().catch(() => {})
          return
        }
        // history.back() is a no-op when the session stack is genuinely
        // empty (e.g. a deep page restored after process death). If no
        // popstate arrives, land on the app root instead of dropping the
        // press.
        let popped = false
        const onPop = () => {
          popped = true
        }
        window.addEventListener('popstate', onPop, { once: true })
        window.history.back()
        setTimeout(() => {
          window.removeEventListener('popstate', onPop)
          if (!popped && !cancelled) router.replace('/home')
        }, 400)
      })
      cleanups.push(() => void backSub.then((s) => s.remove()))

      // Universal Links / App Links → in-app navigation. appUrlOpen only
      // fires while the app is running; getLaunchUrl covers cold starts,
      // where server.url would otherwise always land on /home.
      const urlSub = App.addListener('appUrlOpen', ({ url }) => routeExternalUrl(url))
      cleanups.push(() => void urlSub.then((s) => s.remove()))
      if (!launchUrlHandled.current) {
        launchUrlHandled.current = true
        const launch = await App.getLaunchUrl().catch(() => null)
        if (!cancelled && launch?.url) routeExternalUrl(launch.url)
      }

      // Returning from a long background → refetch server components so the
      // feed and nav badges aren't stale.
      const stateSub = App.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) {
          backgroundedAt = Date.now()
        } else if (Date.now() - backgroundedAt > RESUME_REFRESH_AFTER_MS) {
          router.refresh()
        }
      })
      cleanups.push(() => void stateSub.then((s) => s.remove()))

      // Push: persist each registration token so logout can detach this
      // device from the account (see src/lib/pushToken.ts).
      const regSub = PushNotifications.addListener('registration', ({ value: token }) => {
        storePushToken(token)
        fetch('/api/native/push-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, platform: Capacitor.getPlatform() }),
        }).catch(() => {})
      })
      const tapSub = PushNotifications.addListener(
        'pushNotificationActionPerformed',
        ({ notification }) => {
          const url = (notification.data as { url?: string } | undefined)?.url
          if (url && url.startsWith('/')) router.push(url)
        },
      )
      cleanups.push(() => void regSub.then((s) => s.remove()))
      cleanups.push(() => void tapSub.then((s) => s.remove()))

      // Only prompt/register once signed in — asking at first launch burns
      // the one-shot OS prompt before the user has seen any value, and the
      // token couldn't be bound to an account anyway.
      if (!isAuthenticated) return

      const perm = await PushNotifications.checkPermissions()
      if (cancelled) return
      if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
        await PushNotifications.requestPermissions().catch(() => null)
      }
      const granted = await PushNotifications.checkPermissions()
      if (granted.receive === 'granted') {
        PushNotifications.register().catch(() => {})
      }
    }

    setup().catch(() => {})
    return () => {
      cancelled = true
      cleanups.forEach((fn) => fn())
    }
    // Re-running on isAuthenticated covers the login transition — listeners
    // are torn down and rebuilt, and push registration finally runs.
  }, [router, theme, isAuthenticated])

  return null
}
