import { Capacitor } from '@capacitor/core'

// Light haptic tick for positive micro-interactions (likes, shares). The
// plugin is lazy-imported so the web bundle doesn't pay for it; no-ops in
// the browser and silently ignores missing hardware support.
export function impactTick() {
  if (!Capacitor.isNativePlatform()) return
  void import('@capacitor/haptics')
    .then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light }))
    .catch(() => {})
}
