import type { CapacitorConfig } from '@capacitor/cli'

// The native apps are thin shells: they load the live site in a WebView, so
// every web deploy ships to installed apps instantly with no store review.
// server.url MUST stay pointed at production — dev builds that need a
// different backend should override it locally, not commit a different URL.
const config: CapacitorConfig = {
  appId: 'me.kitakits.app',
  appName: 'Kitakits',
  // Required by Capacitor even though the app loads remotely. Contains only a
  // minimal offline fallback page.
  webDir: 'capacitor-www',
  server: {
    // /home matches the PWA manifest start_url — logged-in users land in the
    // app feed; logged-out users are redirected to /login by the app itself.
    url: 'https://www.kitakits.me/home',
    // When the remote can't be reached (offline, server down) the WebView
    // falls back to this bundled page instead of a blank screen.
    errorPath: 'index.html',
    // Domains the WebView may navigate to without kicking out to the system
    // browser: the app itself plus media/live infra (Bunny pull zone,
    // UploadThing uploads) and the LiveKit token/WS endpoints.
    allowNavigation: [
      'kitakits.me',
      '*.kitakits.me',
      '*.b-cdn.net',
      'uploadthing.com',
      '*.uploadthing.com',
      'utfs.io',
      '*.utfs.io',
      'ingest.uploadthing.com',
    ],
  },
  ios: {
    // The UI manages safe-area insets itself (env(safe-area-inset-*) all over
    // the app shell); insetting the WebView would double-pad everything.
    contentInset: 'never',
    // Restricts WebView navigation to the WKAppBoundDomains list in
    // Info.plist — the cost of enabling service workers inside WKWebView
    // (Apple only exposes the SW API to app-bound domains). Domains are
    // capped at 10 with no wildcards; any new in-WebView navigation target
    // must be added there or it will fail to load.
    limitsNavigationsToAppBoundDomains: true,
  },
  plugins: {
    SplashScreen: {
      // Held until the web app paints — NativeBridge calls hide() after the
      // first frame (with a safety timeout). launchAutoHide: false makes the
      // duration inert, but it must stay non-zero: the plugin's showOnLaunch
      // early-returns when it is 0, which skips the launch splash entirely.
      launchShowDuration: 15000,
      launchAutoHide: false,
      backgroundColor: '#141414',
      androidSplashResourceName: 'splash',
      // Custom splash layout (logo + spinner) instead of the default image
      // view; the plugin's own spinner is center-only so it stays off.
      layoutName: 'splash_screen',
      showSpinner: false,
    },
    Keyboard: {
      resizeOnFullScreen: true,
    },
  },
}

export default config
