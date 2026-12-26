import { registerSW } from 'virtual:pwa-register'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export interface InstallState {
  /** True when the browser has offered a native install prompt we can show. */
  canInstall: boolean
  /** True after the app has been installed during this page session. */
  installed: boolean
}

export interface UpdateState {
  /** True when a new version is installed and waiting to be activated. */
  available: boolean
  /** True while the waiting version is being activated and the page is reloading. */
  applying: boolean
}

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable'

type UpdateListener = (state: UpdateState) => void

/** How often an update check runs while the app stays open. */
export const UPDATE_CHECK_INTERVAL_MS = 60_000
/** Reload at the latest this long after asking the new worker to activate. */
const UPDATE_RELOAD_FALLBACK_MS = 600
/** Fallback that re-enables the button if the update never reloads the page. */
const UPDATE_APPLY_TIMEOUT_MS = 10_000

let applyUpdate: ((reloadPage?: boolean) => Promise<void>) | null = null
let registrationStarted = false
let pendingUpdate = false
let applyingUpdate = false
let swRegistration: ServiceWorkerRegistration | null = null
let updateChecksAttached = false
let applyResetTimer: number | null = null
const updateListeners = new Set<UpdateListener>()

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null
let appInstalled = false
const installListeners = new Set<(state: InstallState) => void>()

function currentInstallState(): InstallState {
  return { canInstall: deferredInstallPrompt !== null, installed: appInstalled }
}

function currentUpdateState(): UpdateState {
  return { available: pendingUpdate, applying: applyingUpdate }
}

function notifyInstallListeners(): void {
  const state = currentInstallState()
  for (const callback of installListeners) callback(state)
}

function notifyUpdateListeners(): void {
  const state = currentUpdateState()
  for (const callback of updateListeners) callback(state)
}

function clearApplyResetTimer(): void {
  if (applyResetTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(applyResetTimer)
  }
  applyResetTimer = null
}

function handleBeforeInstallPrompt(event: Event): void {
  // Keep the event so our own Install button can trigger the browser prompt later.
  event.preventDefault()
  deferredInstallPrompt = event as BeforeInstallPromptEvent
  notifyInstallListeners()
}

function handleAppInstalled(): void {
  deferredInstallPrompt = null
  appInstalled = true
  notifyInstallListeners()
}

/**
 * Checks the server for a new service worker. Called when the app regains
 * focus and on a timer, so the update button can appear without restarting.
 */
export async function checkForUpdate(): Promise<boolean> {
  if (!swRegistration || pendingUpdate || applyingUpdate) return false
  if (typeof window !== 'undefined' && window.navigator.onLine === false) return false
  try {
    await swRegistration.update()
    return true
  } catch {
    return false
  }
}

function attachUpdateChecks(): void {
  if (updateChecksAttached || typeof window === 'undefined') return
  updateChecksAttached = true

  const check = () => {
    void checkForUpdate()
  }

  window.addEventListener('focus', check)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
  }
  window.setInterval(check, UPDATE_CHECK_INTERVAL_MS)
}

export function initPwa(): void {
  if (registrationStarted) return
  registrationStarted = true

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
  }

  applyUpdate = registerSW({
    immediate: true,
    onNeedRefresh() {
      clearApplyResetTimer()
      pendingUpdate = true
      applyingUpdate = false
      notifyUpdateListeners()
    },
    onRegisteredSW(...[, registration]) {
      if (!registration) return
      swRegistration = registration
      attachUpdateChecks()
    },
  })
}

export function getUpdateState(): UpdateState {
  return currentUpdateState()
}

/** Subscribes to update availability and reports the current state immediately. */
export function subscribeToUpdate(callback: UpdateListener): () => void {
  updateListeners.add(callback)
  callback(currentUpdateState())
  return () => {
    updateListeners.delete(callback)
  }
}

/**
 * Activates the waiting service worker and reloads into the new version.
 * Manual only: the app never applies an update on its own, so a game, setup
 * screen or open menu is never reloaded unexpectedly.
 */
export function applyWaitingUpdate(): boolean {
  if (!applyUpdate || !pendingUpdate || applyingUpdate) return false

  applyingUpdate = true
  clearApplyResetTimer()
  if (typeof window !== 'undefined') {
    applyResetTimer = window.setTimeout(() => {
      applyResetTimer = null
      if (!applyingUpdate) return
      applyingUpdate = false
      notifyUpdateListeners()
    }, UPDATE_APPLY_TIMEOUT_MS)
  }
  notifyUpdateListeners()

  void applyUpdate(true)
    .then(() => {
      // Workbox reloads when the new worker takes control of a previously
      // controlled page. A first-visit page that was never controlled does
      // not get that event, so reload explicitly if the page is still open.
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          window.location.reload()
        }, UPDATE_RELOAD_FALLBACK_MS)
      }
    })
    .catch(() => {
      clearApplyResetTimer()
      applyingUpdate = false
      notifyUpdateListeners()
    })
  return true
}

/** True when the app is running as an installed app rather than in a browser tab. */
export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false
  const navigatorWithStandalone = window.navigator as Navigator & { standalone?: boolean }
  if (navigatorWithStandalone.standalone === true) return true
  if (typeof window.matchMedia !== 'function') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches
  )
}

export function getInstallState(): InstallState {
  return currentInstallState()
}

/** Subscribes to install-prompt availability and reports the current state immediately. */
export function subscribeToInstall(callback: (state: InstallState) => void): () => void {
  installListeners.add(callback)
  callback(currentInstallState())
  return () => {
    installListeners.delete(callback)
  }
}

/**
 * Triggers the browser's native install prompt. Returns "unavailable" when the
 * browser has not offered one (for example on iOS Safari or Firefox), so the
 * page can show manual installation instructions instead.
 */
export async function promptInstall(): Promise<InstallOutcome> {
  const promptEvent = deferredInstallPrompt
  if (!promptEvent) return 'unavailable'

  // A saved event can only be used once.
  deferredInstallPrompt = null
  notifyInstallListeners()

  try {
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    if (choice.outcome === 'accepted') {
      appInstalled = true
      notifyInstallListeners()
      return 'accepted'
    }
    return 'dismissed'
  } catch {
    notifyInstallListeners()
    return 'unavailable'
  }
}
