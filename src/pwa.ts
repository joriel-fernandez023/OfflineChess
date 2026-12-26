import { registerSW } from 'virtual:pwa-register'

type UpdateListener = () => void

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

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable'

let applyUpdate: ((reloadPage?: boolean) => Promise<void>) | null = null
let registrationStarted = false
let pendingUpdate = false
let listener: UpdateListener | null = null

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null
let appInstalled = false
const installListeners = new Set<(state: InstallState) => void>()

function currentInstallState(): InstallState {
  return { canInstall: deferredInstallPrompt !== null, installed: appInstalled }
}

function notifyInstallListeners(): void {
  const state = currentInstallState()
  for (const callback of installListeners) callback(state)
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
      pendingUpdate = true
      listener?.()
    },
  })
}

export function subscribeToUpdate(callback: UpdateListener): () => void {
  listener = callback
  if (pendingUpdate) callback()
  return () => {
    if (listener === callback) listener = null
  }
}

/** Activates a waiting service worker and reloads. Only call this outside an active game. */
export function applyWaitingUpdate(): void {
  if (!applyUpdate || !pendingUpdate) return
  pendingUpdate = false
  void applyUpdate(true)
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
