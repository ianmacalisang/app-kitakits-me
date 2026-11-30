// The Capacitor PushNotifications plugin doesn't expose the current token
// after the registration event, so NativeBridge persists each one here —
// logout needs it to detach the device from the account.
const PUSH_TOKEN_KEY = 'kitakits.pushToken'

export function storePushToken(token: string) {
  try {
    localStorage.setItem(PUSH_TOKEN_KEY, token)
  } catch {
    /* storage unavailable — logout just skips the detach */
  }
}

// Detaches this device's token from the signed-in account. Must run while
// the session cookie is still valid, i.e. before logout() completes.
export async function deletePushToken() {
  let token: string | null = null
  try {
    token = localStorage.getItem(PUSH_TOKEN_KEY)
    localStorage.removeItem(PUSH_TOKEN_KEY)
  } catch {
    return
  }
  if (!token) return
  await fetch('/api/native/push-token', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
    keepalive: true,
  }).catch(() => {})
}
