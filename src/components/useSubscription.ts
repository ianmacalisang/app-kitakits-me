'use client'

import { Capacitor } from '@capacitor/core'
import { useCallback, useRef } from 'react'

// Thin wrapper around @revenuecat/purchases-capacitor. The plugin is imported
// lazily so web bundles never load it — purchases only exist inside the
// Capacitor shell (Apple/Google require IAP for digital goods). On web every
// method reports isNative=false and the caller shows the "subscribe in the
// app" copy instead.
//
// Store API keys are per-platform and public by design — they identify the
// app to RevenueCat, they can't spend anything.

type RcPurchases = typeof import('@revenuecat/purchases-capacitor')['Purchases']

let configured: Promise<void> | null = null

const apiKeyForPlatform = (): string => {
  const platform = Capacitor.getPlatform()
  return platform === 'ios'
    ? (process.env.NEXT_PUBLIC_REVENUECAT_IOS_API_KEY ?? '')
    : (process.env.NEXT_PUBLIC_REVENUECAT_ANDROID_API_KEY ?? '')
}

const ensureConfigured = async (appUserId: number): Promise<RcPurchases> => {
  const { Purchases } = await import('@revenuecat/purchases-capacitor')
  configured ??= (async () => {
    const apiKey = apiKeyForPlatform()
    if (!apiKey) throw new Error('RevenueCat API key not configured')
    await Purchases.configure({ apiKey })
    await Purchases.logIn({ appUserID: String(appUserId) })
  })()
  await configured
  return Purchases
}

export const useSubscription = (appUserId: number | null) => {
  const configuredRef = useRef(false)

  const isNative = Capacitor.isNativePlatform() && appUserId !== null

  const ready = useCallback(async (): Promise<RcPurchases | null> => {
    if (!isNative || appUserId === null) return null
    try {
      const purchases = await ensureConfigured(appUserId)
      configuredRef.current = true
      return purchases
    } catch {
      return null
    }
  }, [isNative, appUserId])

  // Buys a store product by id (e.g. kitakits_creator_49). Returns the
  // transaction identifiers the server needs to credit the right row, or
  // null when the user cancels / purchase fails.
  const purchaseProduct = useCallback(
    async (
      productId: string,
    ): Promise<{ originalTransactionId: string | null } | 'cancelled' | null> => {
      const Purchases = await ready()
      if (!Purchases) return null
      try {
        const offerings = await Purchases.getOfferings()
        const all = Object.values(offerings.all ?? {})
        const pkg = all
          .flatMap((offering) => offering.availablePackages)
          .find((p) => p.product.identifier === productId)
        if (!pkg) return null
        const result = await Purchases.purchasePackage({ aPackage: pkg })
        const txn = result.transaction
        const originalTransactionId =
          (txn && 'transactionIdentifier' in txn
            ? (txn as { transactionIdentifier?: string }).transactionIdentifier
            : null) ??
          (txn && 'purchaseToken' in txn
            ? (txn as { purchaseToken?: string }).purchaseToken
            : null)
        return { originalTransactionId: originalTransactionId ?? null }
      } catch (err) {
        // RevenueCat surfaces cancellation as a flagged error object.
        if (
          typeof err === 'object' &&
          err !== null &&
          (err as { userCancelled?: boolean; code?: string | number }).userCancelled
        ) {
          return 'cancelled'
        }
        return null
      }
    },
    [ready],
  )

  const restorePurchases = useCallback(async (): Promise<boolean> => {
    const Purchases = await ready()
    if (!Purchases) return false
    try {
      await Purchases.restorePurchases()
      return true
    } catch {
      return false
    }
  }, [ready])

  return { isNative, purchaseProduct, restorePurchases }
}
