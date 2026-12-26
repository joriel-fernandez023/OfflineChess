import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

interface SwOptions {
  immediate?: boolean
  onNeedRefresh?: () => void
  onRegisteredSW?: (url: string, registration: ServiceWorkerRegistration | undefined) => void
}

const mocks = vi.hoisted(() => {
  const updateSW = vi.fn(async () => {})
  const state: {
    onNeedRefresh?: () => void
    onRegisteredSW?: SwOptions['onRegisteredSW']
    updateSW: typeof updateSW
  } = { updateSW }
  const registerSW = vi.fn((options: SwOptions) => {
    state.onNeedRefresh = options.onNeedRefresh
    state.onRegisteredSW = options.onRegisteredSW
    return state.updateSW
  })
  return { registerSW, state }
})

vi.mock('virtual:pwa-register', () => ({
  registerSW: mocks.registerSW,
}))

interface BrowserStubs {
  windowStub: {
    navigator: { onLine: boolean }
    location: { reload: ReturnType<typeof vi.fn> }
    addEventListener: (type: string, callback: () => void) => void
    setInterval: ReturnType<typeof vi.fn>
    setTimeout: ReturnType<typeof vi.fn>
    clearTimeout: ReturnType<typeof vi.fn>
  }
  documentStub: {
    visibilityState: DocumentVisibilityState
    addEventListener: (type: string, callback: () => void) => void
  }
  dispatchWindow: (type: string) => void
  dispatchDocument: (type: string) => void
  runIntervals: () => void
  runTimeouts: () => void
  setInterval: ReturnType<typeof vi.fn>
  setTimeout: ReturnType<typeof vi.fn>
  clearTimeout: ReturnType<typeof vi.fn>
  timeouts: Map<number, () => void>
}

function createBrowserStubs(): BrowserStubs {
  const windowListeners = new Map<string, Set<() => void>>()
  const documentListeners = new Map<string, Set<() => void>>()
  const timeoutCallbacks = new Map<number, () => void>()
  const intervalCallbacks = new Map<number, () => void>()
  let nextTimerId = 1

  const addListener = (target: Map<string, Set<() => void>>) => (type: string, callback: () => void) => {
    const set = target.get(type) ?? new Set<() => void>()
    set.add(callback)
    target.set(type, set)
  }

  const setTimeout = vi.fn((callback: () => void) => {
    const id = nextTimerId++
    timeoutCallbacks.set(id, callback)
    return id
  })
  const clearTimeout = vi.fn((id: number) => {
    timeoutCallbacks.delete(id)
  })
  const setInterval = vi.fn((callback: () => void) => {
    const id = nextTimerId++
    intervalCallbacks.set(id, callback)
    return id
  })

  const windowStub: BrowserStubs['windowStub'] = {
    navigator: { onLine: true },
    location: { reload: vi.fn() },
    addEventListener: addListener(windowListeners),
    setInterval,
    setTimeout,
    clearTimeout,
  }
  const documentStub: BrowserStubs['documentStub'] = {
    visibilityState: 'visible',
    addEventListener: addListener(documentListeners),
  }

  vi.stubGlobal('window', windowStub)
  vi.stubGlobal('document', documentStub)

  return {
    windowStub,
    documentStub,
    dispatchWindow: (type) => {
      for (const callback of windowListeners.get(type) ?? []) callback()
    },
    dispatchDocument: (type) => {
      for (const callback of documentListeners.get(type) ?? []) callback()
    },
    runIntervals: () => {
      for (const callback of intervalCallbacks.values()) callback()
    },
    runTimeouts: () => {
      const callbacks = [...timeoutCallbacks.values()]
      timeoutCallbacks.clear()
      for (const callback of callbacks) callback()
    },
    setInterval,
    setTimeout,
    clearTimeout,
    timeouts: timeoutCallbacks,
  }
}

async function loadPwa() {
  return import('../src/pwa')
}

function fakeRegistration(update: () => Promise<void> = async () => {}) {
  return { update } as unknown as ServiceWorkerRegistration
}

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  mocks.state.onNeedRefresh = undefined
  mocks.state.onRegisteredSW = undefined
  mocks.state.updateSW = vi.fn(async () => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('manual update state', () => {
  it('notifies every subscriber when a new version starts waiting', async () => {
    createBrowserStubs()
    const pwa = await loadPwa()
    pwa.initPwa()
    expect(mocks.registerSW).toHaveBeenCalledWith(expect.objectContaining({ immediate: true }))

    const registration = fakeRegistration()
    mocks.state.onRegisteredSW?.('/sw.js', registration)

    const first = vi.fn()
    const second = vi.fn()
    const unsubscribeFirst = pwa.subscribeToUpdate(first)
    pwa.subscribeToUpdate(second)

    expect(first).toHaveBeenLastCalledWith({ available: false, applying: false })
    expect(second).toHaveBeenLastCalledWith({ available: false, applying: false })
    expect(pwa.getUpdateState()).toEqual({ available: false, applying: false })

    mocks.state.onNeedRefresh?.()

    expect(pwa.getUpdateState()).toEqual({ available: true, applying: false })
    expect(first).toHaveBeenLastCalledWith({ available: true, applying: false })
    expect(second).toHaveBeenLastCalledWith({ available: true, applying: false })

    unsubscribeFirst()
    mocks.state.onNeedRefresh?.()
    expect(first).toHaveBeenCalledTimes(2)
    expect(second).toHaveBeenCalledTimes(3)
  })

  it('applies a waiting update once and ignores repeated clicks while applying', async () => {
    createBrowserStubs()
    const pwa = await loadPwa()
    pwa.initPwa()
    mocks.state.onNeedRefresh?.()

    const listener = vi.fn()
    pwa.subscribeToUpdate(listener)
    listener.mockClear()

    expect(pwa.applyWaitingUpdate()).toBe(true)
    expect(mocks.state.updateSW).toHaveBeenCalledTimes(1)
    expect(mocks.state.updateSW).toHaveBeenCalledWith(true)
    expect(pwa.getUpdateState()).toEqual({ available: true, applying: true })
    expect(listener).toHaveBeenLastCalledWith({ available: true, applying: true })

    expect(pwa.applyWaitingUpdate()).toBe(false)
    expect(mocks.state.updateSW).toHaveBeenCalledTimes(1)
  })

  it('returns the button to the available state if applying fails', async () => {
    createBrowserStubs()
    const pwa = await loadPwa()
    pwa.initPwa()
    mocks.state.onNeedRefresh?.()
    mocks.state.updateSW.mockRejectedValueOnce(new Error('activation failed'))

    expect(pwa.applyWaitingUpdate()).toBe(true)
    await Promise.resolve()
    await Promise.resolve()

    expect(pwa.getUpdateState()).toEqual({ available: true, applying: false })
  })

  it('re-enables the button if the update never reloads the page', async () => {
    const browser = createBrowserStubs()
    const pwa = await loadPwa()
    pwa.initPwa()
    mocks.state.onNeedRefresh?.()

    expect(pwa.applyWaitingUpdate()).toBe(true)
    await Promise.resolve()
    await Promise.resolve()
    expect(browser.timeouts.size).toBe(2)
    expect(pwa.getUpdateState()).toEqual({ available: true, applying: true })

    browser.runTimeouts()
    expect(pwa.getUpdateState()).toEqual({ available: true, applying: false })
    expect(browser.windowStub.location.reload).toHaveBeenCalledTimes(1)
  })

  it('does not apply anything when no update is waiting or registration is missing', async () => {
    createBrowserStubs()
    const pwa = await loadPwa()
    pwa.initPwa()

    expect(pwa.applyWaitingUpdate()).toBe(false)
    expect(mocks.state.updateSW).not.toHaveBeenCalled()
  })
})

describe('update checks', () => {
  it('checks on focus, when the page becomes visible and on the interval', async () => {
    const browser = createBrowserStubs()
    const pwa = await loadPwa()
    pwa.initPwa()
    const update = vi.fn(async () => {})
    mocks.state.onRegisteredSW?.('/sw.js', fakeRegistration(update))

    expect(browser.setInterval).toHaveBeenCalledTimes(1)

    browser.dispatchWindow('focus')
    expect(update).toHaveBeenCalledTimes(1)

    browser.documentStub.visibilityState = 'hidden'
    browser.dispatchDocument('visibilitychange')
    expect(update).toHaveBeenCalledTimes(1)

    browser.documentStub.visibilityState = 'visible'
    browser.dispatchDocument('visibilitychange')
    expect(update).toHaveBeenCalledTimes(2)

    browser.runIntervals()
    expect(update).toHaveBeenCalledTimes(3)

    // Registering another worker must not duplicate listeners or timers.
    mocks.state.onRegisteredSW?.('/sw.js', fakeRegistration(update))
    expect(browser.setInterval).toHaveBeenCalledTimes(1)
    browser.dispatchWindow('focus')
    expect(update).toHaveBeenCalledTimes(4)
  })

  it('skips checks while offline or while an update is already waiting', async () => {
    const browser = createBrowserStubs()
    const pwa = await loadPwa()
    pwa.initPwa()
    const update = vi.fn(async () => {})
    mocks.state.onRegisteredSW?.('/sw.js', fakeRegistration(update))

    browser.windowStub.navigator.onLine = false
    await expect(pwa.checkForUpdate()).resolves.toBe(false)
    expect(update).not.toHaveBeenCalled()

    browser.windowStub.navigator.onLine = true
    await expect(pwa.checkForUpdate()).resolves.toBe(true)
    expect(update).toHaveBeenCalledTimes(1)

    mocks.state.onNeedRefresh?.()
    await expect(pwa.checkForUpdate()).resolves.toBe(false)
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('fails quietly when the browser cannot check for updates', async () => {
    createBrowserStubs()
    const pwa = await loadPwa()
    pwa.initPwa()

    await expect(pwa.checkForUpdate()).resolves.toBe(false)

    mocks.state.onRegisteredSW?.(
      '/sw.js',
      fakeRegistration(vi.fn(async () => Promise.reject(new Error('offline')))),
    )
    await expect(pwa.checkForUpdate()).resolves.toBe(false)
  })
})
