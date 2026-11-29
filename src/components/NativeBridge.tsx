'use client'

import { Capacitor } from '@capacitor/core'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

// Bridges the Capacitor shell and the web app: status-bar styling, the
// Android hardware back button, universal/app links, and push registration.
// Renders nothing and every effect no-ops in a regular browser. Plugin
// modules are imported lazily so the web bundle doesn't pay for them.
export function NativeBridge({ theme }: { theme: string }) {
  const router = useRouter()

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let cancelled = false
    const cleanups: (() => void)[] = []

    const setup = async () => {
      const [{ StatusBar, Style }, { App }, { PushNotifications }] = await Promise.all([
        import('@capacitor/status-bar'),
        import('@capacitor/app'),
        import('@capacitor/push-notifications'),
      ])
      if (cancelled) return

      // Dark theme → light status-bar glyphs; light theme → dark glyphs.
      StatusBar.setStyle({
        style: theme === 'dark' || theme === 'system' ? Style.Dark : Style.Light,
      }).catch(() => {})

      // Hardware back: walk the web history like the browser back button;
      // at the app roots there's nowhere to go, so exit instead.
      const backSub = App.addListener('backButton', ({ canGoBack }) => {
        if (canGoBack && !['/', '/home', '/login'].includes(window.location.pathname)) {
          window.history.back()
        } else {
          App.exitApp()
        }
      })
      cleanups.push(() => void backSub.then((s) => s.remove()))

      // Universal Links / App Links → in-app navigation.
      const urlSub = App.addListener('appUrlOpen', ({ url }) => {
        try {
          const target = new URL(url)
          if (['kitakits.me', 'www.kitakits.me'].includes(target.hostname)) {
            router.push(target.pathname + target.search + target.hash)
          }
        } catch {
          /* malformed URL — ignore */
        }
      })
      cleanups.push(() => void urlSub.then((s) => s.remove()))

      // Push: register on login state so tokens land on the right user.
      const regSub = PushNotifications.addListener('registration', ({ value: token }) => {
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
    // Re-run on auth-ish route changes is unnecessary — listeners persist;
    // theme is the only value that should re-apply.
  }, [router, theme])

  return null
}
