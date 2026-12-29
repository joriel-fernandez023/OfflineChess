import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const PORT = Number(process.env.E2E_PORT ?? 4189)
const URL = `http://localhost:${PORT}/`
const SHOT_DIR = process.env.E2E_SHOTS ?? join(tmpdir(), 'offline-chess-e2e')
const SETTINGS_KEY = 'offline-chess:settings:v1'

const EXPECTED_OPPONENTS = [
  'Beginner',
  'Average',
  'Intermediate I',
  'Intermediate II',
  'Advance I',
  'Advance II',
  'Expert',
  'Master',
  'Grandmaster',
  'Super Grandmaster',
  'Modern Chess Engine',
]

const THEMES = [
  { id: 'emerald', name: 'Emerald Club', metaColor: '#08130f' },
  { id: 'ocean', name: 'Ocean Blue', metaColor: '#08111f' },
  { id: 'royal', name: 'Royal Violet', metaColor: '#120d1f' },
  { id: 'rosewood', name: 'Rosewood', metaColor: '#180c10' },
  { id: 'amber', name: 'Amber Hall', metaColor: '#130e08' },
  { id: 'graphite', name: 'Graphite', metaColor: '#0c0f14' },
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`)
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean)
  const found = candidates.find((candidate) => existsSync(candidate))
  if (!found) throw new Error('No Chrome or Edge executable found. Set CHROME_PATH to run the E2E check.')
  return found
}

/** Makes a browser page behave like the installed standalone PWA. */
function fakeStandaloneDisplay() {
  const originalMatchMedia = window.matchMedia.bind(window)
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query) => {
      if (typeof query === 'string' && query.includes('display-mode')) {
        return {
          matches: true,
          media: query,
          onchange: null,
          addListener() {},
          removeListener() {},
          addEventListener() {},
          removeEventListener() {},
          dispatchEvent() {
            return false
          },
        }
      }
      return originalMatchMedia(query)
    },
  })
  try {
    Object.defineProperty(window.navigator, 'standalone', { configurable: true, get: () => true })
  } catch {
    // Some browsers make navigator.standalone non-configurable; matchMedia is enough there.
  }
}

async function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // not ready yet
    }
    await sleep(200)
  }
  throw new Error(`Preview server did not start at ${url}`)
}

function normalize(text) {
  return text.replace(/\s+/g, ' ').trim()
}

const squarePattern = (square) =>
  new RegExp(`^(?:(?:White|Black) (?:Pawn|Knight|Bishop|Rook|Queen|King) on ${square}|Empty square ${square})$`)

const moveHistoryDone = (count) => {
  const spans = [...document.querySelectorAll('[aria-label="Move history"] .font-semibold')]
  return spans.filter((element) => {
    const text = element.textContent?.trim() ?? ''
    return text.length > 0 && text !== '…'
  }).length >= count
}

async function main() {
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) {
    throw new Error('dist/index.html is missing. Run "pnpm run build" before the E2E check.')
  }

  mkdirSync(SHOT_DIR, { recursive: true })

  let portBusy = false
  try {
    await fetch(URL)
    portBusy = true
  } catch {
    // nothing is listening, which is what we want
  }
  if (portBusy) throw new Error(`Port ${PORT} is already in use. Stop the other server or set E2E_PORT.`)

  const viteBin = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  const server = spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let serverLog = ''
  server.stdout.on('data', (chunk) => (serverLog += chunk.toString()))
  server.stderr.on('data', (chunk) => (serverLog += chunk.toString()))

  let browser = null
  let activePage = null
  let failed = false
  const errors = []

  try {
    await waitForServer(URL)
    browser = await chromium.launch({
      executablePath: findBrowser(),
      headless: true,
      args: ['--autoplay-policy=no-user-gesture-required'],
    })

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await context.addInitScript(() => {
      const audio = { contexts: 0, oscillatorStarts: 0, bufferStarts: 0, ctx: null }
      window.__audio = audio
      const Original = window.AudioContext
      if (Original) {
        const Wrapped = function (...args) {
          const ctx = new Original(...args)
          audio.ctx = ctx
          audio.contexts += 1
          return ctx
        }
        Wrapped.prototype = Original.prototype
        window.AudioContext = Wrapped
      }
      const oscStart = OscillatorNode.prototype.start
      OscillatorNode.prototype.start = function (...args) {
        audio.oscillatorStarts += 1
        return oscStart.apply(this, args)
      }
      const bufStart = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        audio.bufferStarts += 1
        return bufStart.apply(this, args)
      }
    })
    // The installed app runs standalone; the plain browser tab shows the website page.
    await context.addInitScript(fakeStandaloneDisplay)

    const page = await context.newPage()
    activePage = page
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console: ${message.text()}`)
    })

    const shot = async (name, target = page, options = {}) => {
      await target.screenshot({
        path: join(SHOT_DIR, name),
        fullPage: options.fullPage ?? true,
        animations: 'disabled',
      })
      console.log(`  screenshot: ${name}`)
    }

    const readMoves = () => page.locator('[aria-label="Move history"]').innerText()
    const movesText = async () => normalize(await readMoves())
    const waitForPlies = (count, timeout = 20000) =>
      page.waitForFunction(moveHistoryDone, count, { timeout })

    const clickSquare = (square) => page.getByRole('gridcell', { name: squarePattern(square) }).click()
    const move = async (from, to) => {
      await clickSquare(from)
      await clickSquare(to)
    }
    const localMove = async (from, to, expectedPlies) => {
      await move(from, to)
      await waitForPlies(expectedPlies)
    }
    const squareLocator = (square) => page.locator(`[role="gridcell"][data-square="${square}"]`)
    const squareCenter = async (square) => {
      const box = await squareLocator(square).boundingBox()
      if (!box) throw new Error(`Square ${square} has no visible box`)
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
    const rightDrag = async (from, to) => {
      const start = await squareCenter(from)
      const end = await squareCenter(to)
      await page.mouse.move(start.x, start.y)
      await page.mouse.down({ button: 'right' })
      await page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2, { steps: 5 })
      await page.mouse.move(end.x, end.y, { steps: 8 })
      await page.mouse.up({ button: 'right' })
    }
    const rightClickSquare = async (square) => {
      const point = await squareCenter(square)
      await page.mouse.move(point.x, point.y)
      await page.mouse.down({ button: 'right' })
      await page.mouse.up({ button: 'right' })
    }
    const arrowCount = () => page.locator('[data-arrow]').count()
    const reviewStatus = async () => normalize(await page.locator('[data-review-status]').innerText())

    const clickButton = (name, scope = page) => scope.getByRole('button', { name }).click()
    const near = (value, target, tolerance) => Math.abs(value - target) <= tolerance
    const setRange = async (locator, value) => {
      await locator.evaluate((element, next) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        setter?.call(element, String(next))
        element.dispatchEvent(new Event('input', { bubbles: true }))
        element.dispatchEvent(new Event('change', { bubbles: true }))
      }, value)
    }
    const completedPlies = () =>
      page.evaluate(() => {
        const spans = [...document.querySelectorAll('[aria-label="Move history"] .font-semibold')]
        return spans.filter((element) => {
          const text = element.textContent?.trim() ?? ''
          return text.length > 0 && text !== '…'
        }).length
      })
    const waitForMenu = async () => {
      await page.getByRole('navigation', { name: 'Main menu' }).waitFor()
      await page.getByRole('heading', { level: 1 }).waitFor()
    }

    const leaveToMenu = async () => {
      await page.getByRole('button', { name: /Leave the game/ }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Leave game', exact: true }).click()
      await waitForMenu()
    }

    const startLocalGame = async (preset = /^1 \+ 0/) => {
      await clickButton(/^Play/)
      await clickButton(/Local Multiplayer/)
      await page.getByRole('heading', { name: 'One board. Two players.' }).waitFor()
      assert(
        !includesCI(await page.locator('main').innerText(), 'Set the clock and start playing'),
        'Local multiplayer setup must not show the removed description paragraph',
      )
      if (preset) {
        await page.getByRole('group', { name: 'Time control presets' }).getByRole('button', { name: preset }).click()
      }
      await clickButton('Start game')
      await page.getByRole('grid', { name: 'Chess board' }).waitFor()
    }

    const readAudio = () =>
      page.evaluate(() => ({
        contexts: window.__audio.contexts,
        state: window.__audio.ctx?.state ?? 'none',
        osc: window.__audio.oscillatorStarts,
        buf: window.__audio.bufferStarts,
      }))

    const waitForAudioRunning = () =>
      page.waitForFunction(() => window.__audio?.ctx?.state === 'running', undefined, { timeout: 8000 })

    const cueDelta = async (action) => {
      const before = await readAudio()
      await action()
      const after = await readAudio()
      return { osc: after.osc - before.osc, buf: after.buf - before.buf }
    }

    const clockSeconds = async (color) => {
      const text = (await page.locator(`[aria-label="${color} clock"] .font-mono`).innerText()).trim()
      const match = /^(\d+):(\d+)(?:\.(\d+))?$/.exec(text)
      if (!match) throw new Error(`Unexpected ${color} clock text: ${text}`)
      return Number(match[1]) * 60 + Number(match[2]) + (match[3] ? Number(`0.${match[3]}`) : 0)
    }

    const statusText = async () => normalize(await page.getByRole('status').first().innerText())
    const includesCI = (haystack, needle) => haystack.toLowerCase().includes(needle.toLowerCase())
    const resultDialog = () => page.getByRole('dialog')

    const waitForResult = async (title) => {
      const dialog = resultDialog()
      await dialog.getByRole('heading', { name: title, exact: true }).waitFor({ timeout: 10000 })
      return dialog
    }

    const checkSwitchGeometry = async (switchLocator, label) => {
      const geometry = await switchLocator.evaluate((button) => {
        const track = button.children[1]
        const knob = track.children[0]
        const box = (element) => {
          const rect = element.getBoundingClientRect()
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height }
        }
        return { button: box(button), track: box(track), knob: box(knob) }
      })
      const insetLeft = geometry.knob.left - geometry.track.left
      const insetRight = geometry.track.right - geometry.knob.right
      const insetTop = geometry.knob.top - geometry.track.top
      const insetBottom = geometry.track.bottom - geometry.knob.bottom
      const format = (value) => value.toFixed(2)
      assert(
        insetLeft >= 1.5 && insetRight >= 1.5 && insetTop >= 1.5 && insetBottom >= 1.5,
        `${label}: knob must sit inside its track with a visible inset (left ${format(insetLeft)}, right ${format(insetRight)}, top ${format(insetTop)}, bottom ${format(insetBottom)})`,
      )
      assert(
        geometry.knob.left >= geometry.button.left &&
          geometry.knob.right <= geometry.button.right &&
          geometry.knob.top >= geometry.button.top &&
          geometry.knob.bottom <= geometry.button.bottom,
        `${label}: knob must stay inside the switch button`,
      )
      return geometry
    }

    const checkNoOverflow = async (target, label) => {
      const metrics = await target.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))
      assert(
        metrics.scrollWidth <= metrics.innerWidth + 1,
        `${label} overflows horizontally (${metrics.scrollWidth}px > ${metrics.innerWidth}px)`,
      )
      return metrics
    }

    const checkSquareBoard = async (target, label) => {
      const metrics = await target.getByRole('grid', { name: 'Chess board' }).evaluate((grid) => {
        const board = grid.getBoundingClientRect()
        const cells = [...grid.querySelectorAll('[role="gridcell"]')].map((cell) => {
          const rect = cell.getBoundingClientRect()
          return { w: rect.width, h: rect.height }
        })
        return { board: { w: board.width, h: board.height }, cells }
      })
      const widths = metrics.cells.map((cell) => cell.w)
      const heights = metrics.cells.map((cell) => cell.h)
      const spread = (values) => Math.max(...values) - Math.min(...values)
      const tileSpread = Math.max(spread(widths), spread(heights))
      const boardDiff = Math.abs(metrics.board.w - metrics.board.h)
      assert(metrics.cells.length === 64, `${label}: expected 64 tiles, got ${metrics.cells.length}`)
      assert(
        tileSpread <= 1.5 && boardDiff <= 1.5,
        `${label}: board must be square with 64 equal tiles (board ${metrics.board.w.toFixed(1)}x${metrics.board.h.toFixed(1)}, tile width ${Math.min(...widths).toFixed(1)}..${Math.max(...widths).toFixed(1)}, tile height ${Math.min(...heights).toFixed(1)}..${Math.max(...heights).toFixed(1)})`,
      )
      console.log(
        `  ${label}: square ${metrics.board.w.toFixed(1)}x${metrics.board.h.toFixed(1)}, every tile ${widths[0].toFixed(1)}x${heights[0].toFixed(1)}`,
      )
    }

    const storedSettings = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), SETTINGS_KEY)

    // ------------------------------------------------------------------
    // 0. Website landing page (normal browser tab, not installed)
    // ------------------------------------------------------------------
    console.log('0. Website landing page')
    const websiteContext = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const websitePage = await websiteContext.newPage()
    websitePage.on('pageerror', (error) => errors.push(`website pageerror: ${error.message}`))
    websitePage.on('console', (message) => {
      if (message.type() === 'error') errors.push(`website console: ${message.text()}`)
    })
    await websitePage.goto(URL, { waitUntil: 'domcontentloaded' })
    await websitePage.locator('h1').waitFor()
    assert(normalize(await websitePage.locator('h1').innerText()) === 'Offline Chess', 'Website heading should be Offline Chess')
    assert((await websitePage.getByRole('navigation').count()) === 0, 'Website landing must not show app navigation')
    const landingButtons = (await websitePage.getByRole('button').allInnerTexts()).map(normalize)
    console.log('  landing buttons:', landingButtons.join(', '))
    assert(
      landingButtons.join('|') === 'Install app',
      `Website landing should show only its install button, got ${landingButtons.join(', ')}`,
    )
    const landingLinks = await websitePage
      .locator('a')
      .evaluateAll((links) => links.map((link) => ({ text: link.textContent?.trim() ?? '', href: link.getAttribute('href') ?? '' })))
    assert(
      landingLinks.length === 1 &&
        landingLinks[0].text === 'jorielcelofernandez@gmail.com' &&
        landingLinks[0].href === 'mailto:jorielcelofernandez@gmail.com',
      `Website landing should link only the feedback email, got ${JSON.stringify(landingLinks)}`,
    )
    assert(
      normalize(await websitePage.locator('footer').innerText()).includes('Feedback and concerns: jorielcelofernandez@gmail.com'),
      'Website footer should show the feedback contact',
    )
    const landingText = normalize(await websitePage.locator('main').innerText())
    assert(
      landingText.includes('installable chess app for focused play') &&
        landingText.includes('Stockfish') &&
        landingText.includes('Local Multiplayer') &&
        landingText.includes('no internet connection needed after installation'),
      `Website should show the general app description: ${landingText}`,
    )
    await checkNoOverflow(websitePage, 'website landing')
    await shot('00-website.png', websitePage)

    await websitePage.getByRole('button', { name: 'Install app', exact: true }).click()
    await websitePage.getByText('Install from your browser', { exact: true }).waitFor()
    assert(
      includesCI(await websitePage.locator('main').innerText(), 'Add to Home Screen'),
      'Install fallback should explain manual installation',
    )
    assert(
      (await websitePage.getByRole('button').allInnerTexts()).map(normalize).join('|') === 'Install app',
      'Install help should not add extra buttons',
    )
    await shot('00-website-install-help.png', websitePage)

    await websitePage.evaluate(() => {
      window.__installPromptCalls = 0
      const event = new Event('beforeinstallprompt')
      event.prompt = async () => {
        window.__installPromptCalls += 1
      }
      event.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' })
      window.dispatchEvent(event)
    })
    await websitePage.getByRole('button', { name: 'Install app', exact: true }).click()
    await websitePage.getByText('Offline Chess is installed. Open it from your apps or home screen.').waitFor()
    assert(
      (await websitePage.evaluate(() => window.__installPromptCalls)) === 1,
      'Install button should trigger the captured browser prompt once',
    )
    assert(
      await websitePage.getByRole('button', { name: 'Installed', exact: true }).isDisabled(),
      'Installed state should disable the install button',
    )
    assert(
      (await websitePage.getByText('Install from your browser', { exact: true }).count()) === 0,
      'Install help should hide once installed',
    )
    await shot('00-website-installed.png', websitePage)

    await websitePage.setViewportSize({ width: 390, height: 844 })
    await websitePage.reload({ waitUntil: 'domcontentloaded' })
    await websitePage.locator('h1').waitFor()
    assert((await websitePage.getByRole('navigation').count()) === 0, 'Mobile website landing must not show app navigation')
    assert(
      await websitePage.getByRole('link', { name: 'jorielcelofernandez@gmail.com', exact: true }).isVisible(),
      'Mobile website landing should show the feedback email link',
    )
    await checkNoOverflow(websitePage, 'mobile website landing')
    await shot('00-website-mobile.png', websitePage)
    await websiteContext.close()

    // ------------------------------------------------------------------
    // 1. Main menu
    // ------------------------------------------------------------------
    console.log('1. Main menu')
    await page.goto(URL, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelector('h1') !== null)
    await waitForMenu()
    const menuButtons = (await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button').allInnerTexts()).map(
      normalize,
    )
    console.log('  menu buttons:', menuButtons.join(', '))
    assert(menuButtons.join('|') === 'Play|Settings|Exit', `Expected Play, Settings, Exit only, got ${menuButtons.join(', ')}`)
    for (const banned of [/install/i, /github/i, /online/i, /update/i]) {
      assert((await page.getByRole('button', { name: banned }).count()) === 0, `Main menu must not offer a ${banned} button`)
    }
    assert((await page.locator('a').count()) === 0, 'Main menu should not contain external links')
    assert((await page.getByText(/ready offline/i).count()) === 0, 'Main menu must not show the removed Ready offline badge')
    const heroLayout = await page.evaluate(() => {
      const hero = document.querySelector('section[aria-hidden="true"]')
      if (!hero) return null
      const box = (element) => {
        const rect = element.getBoundingClientRect()
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
      }
      const leaf = (text) => [...hero.querySelectorAll('div')].find((element) => element.children.length === 0 && element.textContent?.trim() === text)
      const card = (text) => leaf(text)?.parentElement?.parentElement ?? null
      const boardCard = hero.querySelector('.menu-hero-card')
      const opponentsCard = card('11 opponents')
      const downloadCard = card('Nothing to download')
      if (!boardCard || !opponentsCard || !downloadCard) return null
      return {
        hero: box(hero),
        board: box(boardCard),
        opponents: box(opponentsCard),
        download: box(downloadCard),
        labels: ['11 opponents', 'Beginner to maximum', 'Nothing to download', 'Plays without a signal'].map((text) => {
          const element = leaf(text)
          return element ? { text, ...box(element), clipped: element.scrollWidth > element.clientWidth + 1 } : null
        }),
        viewportWidth: window.innerWidth,
      }
    })
    assert(heroLayout, 'Main menu hero showcase should be present on desktop')
    assert(
      heroLayout.opponents.top >= heroLayout.board.bottom - 0.5 && heroLayout.download.top >= heroLayout.board.bottom - 0.5,
      `Hero info cards must sit below the board card instead of overlapping it (board bottom ${heroLayout.board.bottom.toFixed(1)}, cards top ${heroLayout.opponents.top.toFixed(1)})`,
    )
    assert(
      heroLayout.opponents.right <= heroLayout.download.left + 0.5,
      'Hero info cards must not overlap each other',
    )
    for (const card of [heroLayout.board, heroLayout.opponents, heroLayout.download]) {
      assert(
        card.left >= heroLayout.hero.left - 0.5 &&
          card.right <= heroLayout.hero.right + 0.5 &&
          card.left >= 0 &&
          card.right <= heroLayout.viewportWidth + 0.5,
        'Hero cards must stay inside the hero column and viewport',
      )
    }
    for (const label of heroLayout.labels) {
      assert(label && !label.clipped, `Hero info text must be fully visible: ${JSON.stringify(label)}`)
    }
    await checkNoOverflow(page, 'main menu')
    console.log('  hero info cards sit cleanly below the board with no overlap or clipping')
    await shot('01-menu.png')

    // ------------------------------------------------------------------
    // 2. Settings: sound effects, theme color and fullscreen
    // ------------------------------------------------------------------
    console.log('2. Settings')
    await clickButton(/^Settings/)
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor()
    const settingsSections = await page.locator('main h2').allInnerTexts()
    console.log('  sections:', settingsSections.join(', '))
    assert(
      settingsSections.join('|') === 'Sound Effects|Theme Color|Fullscreen',
      `Unexpected settings sections: ${settingsSections.join(', ')}`,
    )
    assert((await page.locator('main input[type="range"]').count()) === 1, 'Settings should expose one volume slider')
    const settingsText = normalize(await page.locator('main').innerText())
    for (const removed of [
      'Make it yours',
      'Just the essentials',
      'Tactile audio for button clicks',
    ]) {
      assert(!includesCI(settingsText, removed), `Settings must not show the removed text: ${removed}`)
    }

    const soundSwitch = page.getByRole('switch', { name: 'Sound effects' })
    assert(await soundSwitch.isChecked(), 'Sound effects should default to on')
    const soundGeometryOn = await checkSwitchGeometry(soundSwitch, 'Sound effects switch (on)')
    assert(
      soundGeometryOn.knob.right <= soundGeometryOn.track.right - 1.5,
      'Sound switch knob must not spill past the right edge of its track when on',
    )
    const initialStored = await storedSettings()
    assert(
      initialStored && initialStored.soundEnabled === true && initialStored.volume === 0.7 && initialStored.theme === 'emerald',
      `Unexpected default stored settings: ${JSON.stringify(initialStored)}`,
    )

    const themeButtons = page.getByRole('group', { name: 'Theme color' }).getByRole('button')
    assert((await themeButtons.count()) === 6, 'Expected exactly six theme cards')
    const themeOrder = ['ocean', 'royal', 'rosewood', 'amber', 'graphite', 'emerald']
    for (const id of themeOrder) {
      const theme = THEMES.find((item) => item.id === id)
      await page.getByRole('group', { name: 'Theme color' }).getByRole('button', { name: new RegExp(theme.name) }).click()
      await page.waitForFunction(
        ([key, expected]) => {
          const stored = JSON.parse(localStorage.getItem(key) ?? 'null')
          return document.documentElement.dataset.theme === expected && stored?.theme === expected
        },
        [SETTINGS_KEY, theme.id],
      )
      const metaColor = await page.locator('meta[name="theme-color"]').getAttribute('content')
      assert(metaColor.toLowerCase() === theme.metaColor.toLowerCase(), `${theme.name} meta theme-color mismatch: ${metaColor}`)
      const pressed = await page
        .getByRole('group', { name: 'Theme color' })
        .getByRole('button', { name: new RegExp(theme.name) })
        .getAttribute('aria-pressed')
      assert(pressed === 'true', `${theme.name} should be marked selected`)
      if (theme.id === 'ocean') await shot('02-settings-ocean.png')
    }
    console.log('  all six themes apply, persist and update meta theme-color')

    const fullscreenSwitch = page.getByRole('switch', { name: 'Fullscreen' })
    assert(await fullscreenSwitch.isEnabled(), 'Fullscreen switch should be available')
    assert(!(await fullscreenSwitch.isChecked()), 'Fullscreen should start off')
    const fullscreenGeometryOff = await checkSwitchGeometry(fullscreenSwitch, 'Fullscreen switch (off)')
    assert(
      fullscreenGeometryOff.knob.left >= fullscreenGeometryOff.track.left + 1.5,
      'Fullscreen switch knob must sit inside the left edge of its track when off',
    )
    await fullscreenSwitch.click()
    await page.waitForFunction(() => document.fullscreenElement === document.documentElement)
    assert(await fullscreenSwitch.isChecked(), 'Fullscreen switch should report on')
    assert(includesCI(await fullscreenSwitch.innerText(), 'on'), 'Fullscreen switch should read On')
    await checkSwitchGeometry(fullscreenSwitch, 'Fullscreen switch (on)')
    await shot('02-settings-fullscreen.png')
    await fullscreenSwitch.click()
    await page.waitForFunction(() => document.fullscreenElement === null)
    assert(!(await fullscreenSwitch.isChecked()), 'Fullscreen switch should report off again')
    assert(includesCI(await fullscreenSwitch.innerText(), 'off'), 'Fullscreen switch should read Off')
    await checkSwitchGeometry(fullscreenSwitch, 'Fullscreen switch (off again)')
    console.log('  fullscreen toggle enters and exits fullscreen')

    await soundSwitch.click()
    await page.waitForFunction(
      (key) => JSON.parse(localStorage.getItem(key) ?? 'null')?.soundEnabled === false,
      SETTINGS_KEY,
    )
    assert(!(await soundSwitch.isChecked()), 'Sound switch should report off')
    await checkSwitchGeometry(soundSwitch, 'Sound effects switch (off)')
    assert(await page.locator('#sound-volume').isDisabled(), 'Volume slider should disable when sound is off')
    await soundSwitch.click()
    await page.waitForFunction(
      (key) => JSON.parse(localStorage.getItem(key) ?? 'null')?.soundEnabled === true,
      SETTINGS_KEY,
    )
    assert(await soundSwitch.isChecked(), 'Sound switch should report on again')
    await checkSwitchGeometry(soundSwitch, 'Sound effects switch (on again)')
    console.log('  On/Off switch knobs stay centered inside their tracks in both states')
    assert(!(await page.locator('#sound-volume').isDisabled()), 'Volume slider should re-enable with sound on')

    const volumeSlider = page.locator('#sound-volume')
    await setRange(volumeSlider, 35)
    await page.waitForFunction(
      (key) => Math.abs((JSON.parse(localStorage.getItem(key) ?? 'null')?.volume ?? -1) - 0.35) < 1e-9,
      SETTINGS_KEY,
    )
    assert((await volumeSlider.getAttribute('aria-valuetext')) === '35 percent', 'Volume readout should follow the slider')
    await setRange(volumeSlider, 70)
    await page.waitForFunction(
      (key) => Math.abs((JSON.parse(localStorage.getItem(key) ?? 'null')?.volume ?? -1) - 0.7) < 1e-9,
      SETTINGS_KEY,
    )

    await waitForAudioRunning()
    const audioAfterSettings = await readAudio()
    assert(audioAfterSettings.contexts === 1, `Expected one AudioContext, got ${audioAfterSettings.contexts}`)
    assert(audioAfterSettings.osc > 0 && audioAfterSettings.buf > 0, 'Button clicks should synthesize click sounds')
    console.log(`  audio running: ${audioAfterSettings.osc} oscillators, ${audioAfterSettings.buf} noise bursts started`)
    await clickButton(/Main menu/)

    // ------------------------------------------------------------------
    // 3. Play setup: Single Player
    // ------------------------------------------------------------------
    console.log('3. Single-player setup')
    await clickButton(/^Play/)
    await page.getByRole('heading', { name: 'How would you like to play?' }).waitFor()
    const modeHeadings = await page.locator('main h2').allInnerTexts()
    assert(
      modeHeadings.join('|') === 'Single Player|Local Multiplayer',
      `Expected exactly Single Player and Local Multiplayer modes, got ${modeHeadings.join(', ')}`,
    )
    assert(!/online/i.test(await page.locator('main').innerText()), 'Play setup must not offer online play')
    await shot('03-play-modes.png')

    await clickButton(/Single Player/)
    await page.getByRole('heading', { name: 'Choose your opponent.' }).waitFor()
    const opponentButtons = page.getByRole('group', { name: 'Opponent difficulty' }).getByRole('button')
    const opponentNames = await opponentButtons.evaluateAll((buttons) =>
      buttons.map((button) => button.querySelector('span.min-w-0 span')?.textContent?.trim() ?? ''),
    )
    console.log('  opponents:', opponentNames.join(', '))
    assert(opponentNames.length === 11, `Expected 11 opponents, got ${opponentNames.length}`)
    for (let index = 0; index < EXPECTED_OPPONENTS.length; index += 1) {
      assert(opponentNames[index] === EXPECTED_OPPONENTS[index], `Opponent ${index + 1} should be ${EXPECTED_OPPONENTS[index]}`)
    }
    await page.getByText('Stockfish is ready').waitFor({ timeout: 30000 })
    assert(await opponentButtons.nth(0).isEnabled(), 'Opponent selection should be interactive once the engine is ready')

    for (let index = 0; index < EXPECTED_OPPONENTS.length; index += 1) {
      await opponentButtons.nth(index).click()
      await page.getByText(`Level ${index + 1} of 11`, { exact: true }).waitFor()
      assert(
        (await opponentButtons.nth(index).getAttribute('aria-pressed')) === 'true',
        `${EXPECTED_OPPONENTS[index]} should be selected`,
      )
      assert(
        (await page.getByText(EXPECTED_OPPONENTS[index], { exact: true }).count()) >= 2,
        `Scouting report should name ${EXPECTED_OPPONENTS[index]}`,
      )
    }
    await opponentButtons.nth(0).click()
    assert((await page.locator('main').innerText()).includes('First steps'), 'Beginner scouting report should show its strength')

    await page.getByRole('group', { name: 'Choose your side' }).getByRole('button', { name: /White/ }).click()
    const presetGroup = page.getByRole('group', { name: 'Time control presets' })
    const presetNames = await presetGroup.getByRole('button').allInnerTexts()
    console.log('  time presets:', presetNames.map((text) => normalize(text).replace(' ', ': ')).join(', '))
    assert(presetNames.length === 11, 'Expected nine timed presets plus No timer and Custom')
    const noTimerPreset = presetGroup.getByRole('button', { name: /^No timer/ })
    assert((await noTimerPreset.count()) === 1, 'Time control should offer a No timer preset')
    await noTimerPreset.click()
    assert((await noTimerPreset.getAttribute('aria-pressed')) === 'true', 'No timer preset should be selected')
    assert(
      (await page.locator('main').innerText()).includes('No timer — take as long as you like.'),
      'Single-player start caption should mention no timer',
    )
    await checkNoOverflow(page, 'single setup with no timer')
    await shot('04-setup-no-timer.png')
    await presetGroup.getByRole('button', { name: /^Custom/ }).click()
    await setRange(page.locator('#custom-minutes'), 2)
    await setRange(page.locator('#custom-increment'), 1)
    assert((await page.locator('#custom-minutes').inputValue()) === '2', 'Custom minutes should accept 2')
    assert((await page.locator('#custom-increment').inputValue()) === '1', 'Custom increment should accept 1')
    await page.getByText('Custom · minutes + increment').waitFor()
    const thinkGroup = page.getByRole('group', { name: 'Bot thinking time' })
    const thinkLabels = await thinkGroup.getByRole('button').allInnerTexts()
    console.log('  bot thinking times:', thinkLabels.join(', '))
    assert(
      thinkLabels.join('|') === 'Default|0.5s|1s|2s|3s|5s|10s',
      `Expected Default, 0.5s, 1s, 2s, 3s, 5s and 10s bot thinking options, got ${thinkLabels.join(', ')}`,
    )
    await thinkGroup.getByRole('button', { name: '5s', exact: true }).click()
    assert(
      (await thinkGroup.getByRole('button', { name: '5s', exact: true }).getAttribute('aria-pressed')) === 'true',
      'Selected bot thinking time should be pressed',
    )
    const setupText = await page.locator('main').innerText()
    assert(
      !setupText.includes('Cap how long Stockfish may think per move') &&
        !setupText.includes('speeds up automatically'),
      'Single-player setup must not show the removed bot thinking-time explanation',
    )
    assert(
      setupText.includes('Stockfish may think for up to 5s per move.'),
      'Bot thinking time caption should explain the selection',
    )
    await shot('04-setup-single.png')
    const setupBoxes = await page.locator('main section').evaluateAll((sections) =>
      sections.map((section) => {
        const rect = section.getBoundingClientRect()
        return {
          text: (section.textContent ?? '').replace(/\s+/g, ' ').trim(),
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
        }
      }),
    )
    const setupBox = (label, matcher) => {
      const box = setupBoxes.find((candidate) => candidate.text.includes(matcher))
      assert(box, `Single-player setup is missing the ${label} box`)
      return box
    }
    const opponentBox = setupBox('Opponent', 'Step 01')
    const sideBox = setupBox('Your side', 'Step 02')
    const thinkingBox = setupBox('Bot thinking time', 'Step 03')
    const timeBox = setupBox('Time control', 'Step 04')
    const startBox = setupBox('Start game', 'Start game')
    const aligned = (first, second) => Math.abs(first.left - second.left) <= 1 && Math.abs(first.right - second.right) <= 1
    assert(aligned(opponentBox, startBox), 'Start game box should align horizontally with the Opponent box')
    assert(near(startBox.top - opponentBox.bottom, 16, 2), 'Start game box should sit directly below the Opponent box')
    assert(
      aligned(sideBox, thinkingBox) && aligned(thinkingBox, timeBox),
      'Your side, Bot thinking time and Time control boxes should share the same column edges',
    )
    assert(near(thinkingBox.top - sideBox.bottom, 16, 2), 'Bot thinking time box should sit directly below Your side')
    assert(near(timeBox.top - thinkingBox.bottom, 16, 2), 'Time control box should sit directly below Bot thinking time')
    await clickButton('Start game')

    await page.getByRole('grid', { name: 'Chess board' }).waitFor()
    await page.waitForFunction(moveHistoryDone, 0)
    assert((await page.getByRole('gridcell').count()) === 64, 'Board should render 64 squares')
    assert((await statusText()).includes('Your move'), 'White human should move first')
    assert(
      (await page.locator('main').innerText()).includes('Thinks up to 5s'),
      'Game match panel should show the chosen bot thinking time',
    )
    assert(near(await clockSeconds('White'), 120, 2.5), 'White clock should start on the custom 2 minutes')
    assert(near(await clockSeconds('Black'), 120, 0.1), 'Black clock should start on the custom 2 minutes')
    const whiteSideTop = await page.getByRole('gridcell').first().getAttribute('aria-label')
    const whiteSideBottom = await page.getByRole('gridcell').last().getAttribute('aria-label')
    assert(whiteSideTop === 'Black Rook on a8', `Single Player as White: top-left should be a8, got ${whiteSideTop}`)
    assert(whiteSideBottom === 'White Rook on h1', `Single Player as White: White should be at the bottom, got ${whiteSideBottom}`)

    const firstMoveDelta = await cueDelta(async () => {
      await move('e2', 'e4')
    })
    assert(firstMoveDelta.osc >= 2 && firstMoveDelta.buf >= 1, `Expected a move cue, saw ${JSON.stringify(firstMoveDelta)}`)
    await waitForPlies(2)
    const afterFirstMoves = await movesText()
    console.log('  single player opening:', afterFirstMoves)
    assert(/^1\. e4 \S+/.test(afterFirstMoves), `Human move e4 and engine reply expected, got "${afterFirstMoves}"`)
    assert(!afterFirstMoves.includes('…'), 'Engine should have completed its reply')
    const whiteBefore = await clockSeconds('White')
    await page.waitForTimeout(1300)
    const whiteAfter = await clockSeconds('White')
    assert(whiteAfter < whiteBefore - 0.5, `White clock should run on White's turn (${whiteBefore} -> ${whiteAfter})`)
    assert(whiteBefore > 30 && whiteAfter > 30, 'Clock should show remaining time without flagging')
    assert(
      (await page.getByRole('gridcell').last().getAttribute('aria-label')) === 'White Rook on h1',
      'Single Player as White: board must stay oriented with White at the bottom after the engine replies',
    )
    await shot('05-game-single.png')

    await clickButton('Resign')
    await page.getByRole('dialog').getByRole('heading', { name: 'Resign this game?' }).waitFor()
    await page.getByRole('dialog').getByRole('button', { name: 'Keep playing', exact: true }).click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    assert(!(await statusText()).includes('Stockfish wins'), 'Cancelling resign must keep the game alive')

    await clickButton('Resign')
    await page.getByRole('dialog').getByRole('button', { name: 'Resign game', exact: true }).click()
    const resignDialog = await waitForResult('Stockfish wins')
    const resignText = normalize(await resignDialog.innerText())
    assert(includesCI(resignText, 'Resignation'), `Result should explain resignation: ${resignText}`)
    assert(includesCI(resignText, 'White resigned the game.'), `Result detail mismatch: ${resignText}`)
    assert(await page.getByRole('button', { name: 'Resign', exact: true }).isDisabled(), 'Resign should disable after the game ends')
    const frozenTop = await page.locator('[aria-label="Black clock"]').innerText()
    const frozenBottom = await page.locator('[aria-label="White clock"]').innerText()
    await page.waitForTimeout(700)
    assert((await page.locator('[aria-label="Black clock"]').innerText()) === frozenTop, 'Black clock must freeze at game over')
    assert((await page.locator('[aria-label="White clock"]').innerText()) === frozenBottom, 'White clock must freeze at game over')
    await shot('06-result-resign.png')

    await resignDialog.getByRole('button', { name: 'Rematch', exact: true }).click()
    await page.getByText('The board is set.').waitFor()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    assert(near(await clockSeconds('White'), 120, 2.5), 'Rematch should restore the custom clock')
    assert(near(await clockSeconds('Black'), 120, 0.1), 'Rematch should restore the custom clock')
    assert(
      (await page.locator('main').innerText()).includes('Thinks up to 5s'),
      'Rematch should keep the chosen bot thinking time',
    )
    await page.getByRole('gridcell', { name: 'White Pawn on e2' }).waitFor()
    console.log('  rematch reset the board, clocks and thinking time')

    await page.getByRole('button', { name: /Leave the game/ }).click()
    await page.getByRole('dialog').getByRole('heading', { name: 'Leave this game?' }).waitFor()
    await page.getByRole('dialog').getByRole('button', { name: 'Keep playing', exact: true }).click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    await leaveToMenu()

    // ------------------------------------------------------------------
    // 3b. Single Player: No timer never runs out
    // ------------------------------------------------------------------
    console.log('3b. Single player: No timer')
    await clickButton(/^Play/)
    await clickButton(/Single Player/)
    await page.getByRole('heading', { name: 'Choose your opponent.' }).waitFor()
    await page.getByText('Stockfish is ready').waitFor({ timeout: 30000 })
    await page.getByRole('group', { name: 'Opponent difficulty' }).getByRole('button').nth(0).click()
    await page.getByRole('group', { name: 'Bot thinking time' }).getByRole('button', { name: '2s', exact: true }).click()
    await page.getByRole('group', { name: 'Time control presets' }).getByRole('button', { name: /^No timer/ }).click()
    await page.getByText('No timer — take as long as you like.').waitFor()
    await clickButton('Start game')
    await page.getByRole('grid', { name: 'Chess board' }).waitFor()
    for (const color of ['White', 'Black']) {
      const text = normalize(await page.locator(`[aria-label="${color} clock"]`).innerText())
      assert(text.includes('No timer'), `${color} clock should read No timer in a single-player untimed game, got "${text}"`)
    }
    await page.evaluate(() => {
      window.__realDateNow = Date.now
      const realNow = Date.now.bind(Date)
      Date.now = () => realNow() + 3_600_000
    })
    try {
      const beginnerThinkStart = Date.now()
      await move('e2', 'e4')
      await waitForPlies(2)
      const beginnerThinkMs = Date.now() - beginnerThinkStart
      console.log(`  Beginner thought for ${beginnerThinkMs}ms on the chosen 2s time`)
      assert(
        beginnerThinkMs >= 1_700,
        `Beginner should use the chosen 2s thinking time, but replied after ${beginnerThinkMs}ms`,
      )
      assert(
        beginnerThinkMs < 7_000,
        `Beginner should stop near the chosen 2s thinking time, but took ${beginnerThinkMs}ms`,
      )
      await page.waitForTimeout(500)
      assert((await page.getByRole('dialog').count()) === 0, 'Untimed single-player game must not end on time')
      assert((await statusText()).includes('Your move'), 'Untimed single-player game should continue normally')
    } finally {
      await page.evaluate(() => {
        Date.now = window.__realDateNow
        delete window.__realDateNow
      })
    }
    assert(/^1\. e4 \S+/.test(await movesText()), `Untimed single-player opening missing: ${await movesText()}`)
    for (const color of ['White', 'Black']) {
      const text = normalize(await page.locator(`[aria-label="${color} clock"]`).innerText())
      assert(text.includes('No timer'), `${color} clock should still read No timer after moves, got "${text}"`)
    }
    await shot('05b-single-no-timer.png')
    await leaveToMenu()

    // ------------------------------------------------------------------
    // 3c. Single Player: pre-move, bot thinking time and Change setup
    // ------------------------------------------------------------------
    console.log('3c. Single player: pre-move and thinking time persistence')
    await clickButton(/^Play/)
    await clickButton(/Single Player/)
    await page.getByRole('heading', { name: 'Choose your opponent.' }).waitFor()
    await page.getByText('Stockfish is ready').waitFor({ timeout: 30000 })
    await page.getByRole('group', { name: 'Opponent difficulty' }).getByRole('button').nth(10).click()
    await page.getByRole('group', { name: 'Choose your side' }).getByRole('button', { name: /White/ }).click()
    await page.getByRole('group', { name: 'Bot thinking time' }).getByRole('button', { name: '3s', exact: true }).click()
    await page.getByRole('group', { name: 'Time control presets' }).getByRole('button', { name: /^5 \+ 3/ }).click()
    await clickButton('Start game')
    await page.getByRole('grid', { name: 'Chess board' }).waitFor()
    assert(
      (await page.locator('main').innerText()).includes('Thinks up to 3s'),
      'Modern Chess Engine should respect the chosen 3s thinking time',
    )
    assert(near(await clockSeconds('White'), 300, 2.5), '5 + 3 preset should start White on five minutes')

    await move('d2', 'd4')
    await page.getByText(/Stockfish is thinking/).waitFor()
    await move('g1', 'f3')
    await page.locator('[data-premove="queued"]').waitFor()
    const singleQueueText = normalize(await page.locator('[data-premove="queued"]').innerText())
    assert(singleQueueText.includes('g1 → f3'), `Single-player pre-move should show g1 → f3, got "${singleQueueText}"`)
    await shot('05c-single-premove.png')
    await waitForPlies(3, 25000)
    const singlePremoveLine = await movesText()
    console.log('  single player pre-move line:', singlePremoveLine)
    assert(/^1\. d4 \S+ 2\. Nf3/.test(singlePremoveLine), `Single-player pre-move should play Nf3 automatically: ${singlePremoveLine}`)
    assert((await page.locator('[data-premove="queued"]').count()) === 0, 'Queued pre-move indicator should clear after execution')
    await page.getByRole('gridcell', { name: 'White Knight on f3', exact: true }).waitFor()
    await shot('05d-single-premove-played.png')

    await clickButton('Resign')
    await page.getByRole('dialog').getByRole('button', { name: 'Resign game', exact: true }).click()
    const premoveResult = await waitForResult('Stockfish wins')
    await premoveResult.getByRole('button', { name: 'Change setup', exact: true }).click()
    await page.getByRole('heading', { name: 'Choose your opponent.' }).waitFor()
    assert(
      (await page.getByRole('group', { name: 'Bot thinking time' }).getByRole('button', { name: '3s', exact: true }).getAttribute('aria-pressed')) === 'true',
      'Change setup should keep the chosen bot thinking time',
    )
    assert(
      (await page.getByRole('group', { name: 'Time control presets' }).getByRole('button', { name: /^5 \+ 3/ }).getAttribute('aria-pressed')) === 'true',
      'Change setup should keep the chosen time control',
    )
    const reseededOpponent = page.getByRole('group', { name: 'Opponent difficulty' }).getByRole('button').nth(10)
    assert((await reseededOpponent.getAttribute('aria-pressed')) === 'true', 'Change setup should keep the chosen opponent')
    await clickButton('Start game')
    await page.getByRole('grid', { name: 'Chess board' }).waitFor()
    assert(
      (await page.locator('main').innerText()).includes('Thinks up to 3s'),
      'Restarting from Change setup should keep the chosen bot thinking time',
    )
    await leaveToMenu()

    // ------------------------------------------------------------------
    // 4. Single Player as Black (engine opens, board flips)
    // ------------------------------------------------------------------
    console.log('4. Single player as Black')
    await clickButton(/^Play/)
    await clickButton(/Single Player/)
    await page.getByRole('heading', { name: 'Choose your opponent.' }).waitFor()
    await page.getByText('Stockfish is ready').waitFor({ timeout: 30000 })
    await page.getByRole('group', { name: 'Opponent difficulty' }).getByRole('button').nth(3).click()
    await page.getByRole('group', { name: 'Choose your side' }).getByRole('button', { name: /Black/ }).click()
    await clickButton('Start game')
    await page.getByRole('grid', { name: 'Chess board' }).waitFor()
    const topLeftBefore = await page.getByRole('gridcell').first().getAttribute('aria-label')
    const bottomRightBefore = await page.getByRole('gridcell').last().getAttribute('aria-label')
    assert(topLeftBefore === 'White Rook on h1', `Single Player as Black: top-left should be h1, got ${topLeftBefore}`)
    assert(bottomRightBefore === 'Black Rook on a8', `Single Player as Black: Black should be at the bottom, got ${bottomRightBefore}`)
    await waitForPlies(1)
    const engineOpening = await movesText()
    console.log('  Intermediate II opened with:', engineOpening)
    assert(/^1\. \S+/.test(engineOpening), 'Engine should open the game as White')
    await page.getByText('Your move', { exact: true }).waitFor()
    await localMove('e7', 'e5', 3)
    const blackLine = await movesText()
    assert(/^1\. \S+ e5 2\. \S+/.test(blackLine), `Expected 1...e5 and an engine reply, got "${blackLine}"`)
    assert((await page.getByRole('gridcell').first().getAttribute('aria-label')) === 'White Rook on h1', 'Board stays flipped with Black at the bottom')
    assert((await page.getByRole('gridcell').last().getAttribute('aria-label')) === 'Black Rook on a8', 'Black should remain at the bottom for the whole game')
    await shot('07-game-single-black.png')
    console.log('  Black-side game:', blackLine)
    await leaveToMenu()

    // ------------------------------------------------------------------
    // 5. Local multiplayer: castling, captures and cues
    // ------------------------------------------------------------------
    console.log('5. Local multiplayer: quiet moves, castling, captures')
    await startLocalGame(/^1 \+ 0/)
    await checkSquareBoard(page, 'desktop board')
    const localTopStart = await page.getByRole('gridcell').first().getAttribute('aria-label')
    const localBottomStart = await page.getByRole('gridcell').last().getAttribute('aria-label')
    assert(localTopStart === 'Black Rook on a8', `Local Multiplayer should start with White at the bottom (top-left a8), got ${localTopStart}`)
    assert(localBottomStart === 'White Rook on h1', `Local Multiplayer should start with White at the bottom (bottom-right h1), got ${localBottomStart}`)
    let ply = 0
    const expectCue = (label, delta, minOsc, minBuf) => {
      console.log(`  cue ${label}: ${delta.osc} oscillators, ${delta.buf} noise bursts`)
      assert(
        delta.osc >= minOsc && delta.buf >= minBuf,
        `${label} cue expected at least ${minOsc} oscillators and ${minBuf} noise bursts, got ${JSON.stringify(delta)}`,
      )
    }
    const playCued = async (from, to, label, minOsc, minBuf) => {
      ply += 1
      const delta = await cueDelta(async () => {
        await move(from, to)
        await waitForPlies(ply)
      })
      if (label) expectCue(label, delta, minOsc, minBuf)
      return delta
    }

    await playCued('e2', 'e4', 'quiet move', 2, 1)
    const localAfterWhite = await page.getByRole('gridcell').first().getAttribute('aria-label')
    assert(localAfterWhite === 'White Rook on h1', `After White moves, Black should be at the bottom (top-left h1), got ${localAfterWhite}`)
    await playCued('e7', 'e5', null, 0, 0)
    const localAfterBlack = await page.getByRole('gridcell').first().getAttribute('aria-label')
    assert(localAfterBlack === 'Black Rook on a8', `After Black moves, the board should flip back with White at the bottom, got ${localAfterBlack}`)
    await playCued('g1', 'f3', 'quiet move', 2, 1)
    await playCued('b8', 'c6', null, 0, 0)
    await playCued('f1', 'c4', 'quiet move', 2, 1)
    await playCued('f8', 'c5', null, 0, 0)
    await playCued('e1', 'g1', 'castling', 4, 2)
    await page.getByRole('gridcell', { name: 'White King on g1', exact: true }).waitFor()
    await page.getByRole('gridcell', { name: 'White Rook on f1', exact: true }).waitFor()
    await page.getByRole('gridcell', { name: 'Empty square e1', exact: true }).waitFor()
    await page.getByRole('gridcell', { name: 'Empty square h1', exact: true }).waitFor()
    assert((await movesText()).includes('4. O-O'), 'Move history should record kingside castling')
    await playCued('g8', 'f6', null, 0, 0)
    await playCued('f3', 'e5', 'capture', 4, 2)
    assert((await page.getByRole('gridcell', { name: 'White Knight on e5', exact: true }).count()) === 1, 'Knight should capture on e5')
    await page.getByRole('gridcell', { name: 'Empty square f3', exact: true }).waitFor()
    await playCued('c6', 'e5', 'capture', 4, 2)
    assert((await movesText()).includes('5. Nxe5 Nxe5'), `Capture sequence missing: ${await movesText()}`)
    await page.getByRole('gridcell', { name: 'Black Knight on e5', exact: true }).waitFor()
    await page.getByText('+2', { exact: true }).waitFor()
    await shot('08-local-castle-capture.png')
    console.log('  local line:', await movesText())
    await leaveToMenu()

    // ------------------------------------------------------------------
    // 5b. Local multiplayer: move review and manual green arrows
    // ------------------------------------------------------------------
    console.log('5b. Local multiplayer: move review and green annotations')
    await startLocalGame(/^1 \+ 0/)
    assert(
      (await page.getByRole('button', { name: /undo|take ?back/i }).count()) === 0,
      'Move review must not add an Undo or takeback button',
    )
    assert((await reviewStatus()) === 'Start position', `Fresh game should show Start position, got "${await reviewStatus()}"`)
    assert(
      !(await page.locator('main').innerText()).includes('Right-drag on the board to draw a green arrow'),
      'Gameplay must not show the removed right-drag hint text',
    )
    const asideSections = await page.locator('aside > section').evaluateAll((sections) =>
      sections.map((section) => {
        const rect = section.getBoundingClientRect()
        return {
          left: rect.left,
          right: rect.right,
          text: (section.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 28),
        }
      }),
    )
    assert(
      asideSections.length === 3 &&
        asideSections[0].text.startsWith('Match') &&
        asideSections[1].text.includes('Move review') &&
        asideSections[2].text.startsWith('Moves'),
      `Move review card should sit between Match and Moves, got ${JSON.stringify(asideSections)}`,
    )
    assert(
      asideSections.every(
        (section) =>
          Math.abs(section.left - asideSections[1].left) <= 1 &&
          Math.abs(section.right - asideSections[1].right) <= 1,
      ),
      `Move review card should align with Match and Moves cards, got ${JSON.stringify(asideSections)}`,
    )
    await localMove('e2', 'e4', 1)
    await localMove('e7', 'e5', 2)
    await localMove('g1', 'f3', 3)
    assert((await reviewStatus()) === 'Live · move 3', `Live review status mismatch: ${await reviewStatus()}`)
    const liveOrientationTop = await page.getByRole('gridcell').first().getAttribute('aria-label')
    assert(liveOrientationTop === 'White Rook on h1', `After 3 plies Black should be at the bottom, got ${liveOrientationTop}`)

    // Right-drag draws a green arrow from occupied squares.
    await rightDrag('e4', 'e5')
    await page.locator('[data-arrow="e4-e5"]').waitFor()
    assert((await arrowCount()) === 1, 'Right-drag should draw one annotation arrow')
    // Right-drag works on empty squares too and keeps multiple arrows.
    await rightDrag('a4', 'b6')
    await page.locator('[data-arrow="a4-b6"]').waitFor()
    assert((await arrowCount()) === 2, 'Multiple manual arrows should stay on the board')
    const arrowStyles = await page.locator('[data-arrow]').evaluateAll((groups) =>
      groups.map((group) => ({
        key: group.getAttribute('data-arrow'),
        lines: [...group.querySelectorAll('line')].map((line) => line.getAttribute('stroke')),
        polygons: [...group.querySelectorAll('polygon')].map((polygon) => polygon.getAttribute('fill')),
      })),
    )
    for (const arrow of arrowStyles) {
      assert(arrow.lines.includes('#22c55e'), `Arrow ${arrow.key} should be green, got ${JSON.stringify(arrow.lines)}`)
      assert(
        arrow.polygons.length === 1 && arrow.polygons[0] === '#22c55e',
        `Arrow ${arrow.key} should have a green head, got ${JSON.stringify(arrow.polygons)}`,
      )
      assert(
        arrow.lines.every((stroke) => stroke === '#22c55e' || stroke?.startsWith('rgba(0, 0, 0')),
        `Arrow ${arrow.key} must not use red or other colours: ${JSON.stringify(arrow.lines)}`,
      )
    }
    await shot('08b-local-review-arrows.png')

    // Right-click without dragging clears all arrows.
    await rightClickSquare('a8')
    await page.waitForFunction(() => document.querySelectorAll('[data-arrow]').length === 0)
    assert((await arrowCount()) === 0, 'Right-clicking without dragging should clear annotations')

    // Escape also clears arrows.
    await rightDrag('e4', 'e5')
    await page.locator('[data-arrow="e4-e5"]').waitFor()
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.querySelectorAll('[data-arrow]').length === 0)
    assert((await arrowCount()) === 0, 'Escape should clear manual arrows')

    // Drawing an arrow and stepping back clears it and keeps the live orientation.
    await rightDrag('d2', 'd4')
    await page.locator('[data-arrow="d2-d4"]').waitFor()
    await clickButton('Previous move')
    assert((await reviewStatus()) === 'Reviewing move 2 of 3', `Previous move should review ply 2, got "${await reviewStatus()}"`)
    await page.waitForFunction(() => document.querySelectorAll('[data-arrow]').length === 0)
    assert((await arrowCount()) === 0, 'A review step should clear manual arrows')
    await page.getByRole('gridcell', { name: 'White Pawn on e4', exact: true }).waitFor()
    await page.getByRole('gridcell', { name: 'White Knight on g1', exact: true }).waitFor()
    assert(
      (await page.getByRole('gridcell').first().getAttribute('aria-label')) === 'White Rook on h1',
      'Reviewing must keep the live board orientation instead of flipping',
    )
    assert(!(await movesText()).includes('Nf3'), `Reviewed move list should stop at ply 2: ${await movesText()}`)
    assert((await page.getByRole('button', { name: 'Live', exact: true }).count()) === 1, 'Review should offer a Live button')

    // Reviewed positions are read-only.
    await squareLocator('g1').click({ force: true })
    await page.waitForTimeout(150)
    assert(
      (await page.locator('[role="gridcell"][aria-selected="true"]').count()) === 0,
      'Reviewed board must not select pieces',
    )
    assert(
      (await squareLocator('e4').getAttribute('aria-label')) === 'White Pawn on e4',
      'Reviewed board must not move pieces',
    )

    // Keyboard stepping and returning live.
    await page.keyboard.press('ArrowLeft')
    assert(
      (await reviewStatus()).startsWith('Reviewing move 1 of 3'),
      `ArrowLeft should step back to ply 1, got "${await reviewStatus()}"`,
    )
    await page.keyboard.press('ArrowRight')
    assert((await reviewStatus()) === 'Reviewing move 2 of 3', `ArrowRight should step forward, got "${await reviewStatus()}"`)
    await page.keyboard.press('ArrowRight')
    assert((await reviewStatus()) === 'Live · move 3', `ArrowRight at the latest move should return live, got "${await reviewStatus()}"`)
    await clickButton('Previous move')
    await clickButton('Live')
    assert((await reviewStatus()) === 'Live · move 3', `Live button should return to live, got "${await reviewStatus()}"`)
    await page.getByRole('gridcell', { name: 'White Knight on f3', exact: true }).waitFor()

    // Annotations also clear when a live move changes the position.
    await rightDrag('e4', 'e5')
    await page.locator('[data-arrow="e4-e5"]').waitFor()
    await localMove('b8', 'c6', 4)
    await page.waitForFunction(() => document.querySelectorAll('[data-arrow]').length === 0)
    assert((await arrowCount()) === 0, 'A board position change should clear manual arrows')
    await leaveToMenu()

    // ------------------------------------------------------------------
    // 5c. Local multiplayer: pre-moves
    // ------------------------------------------------------------------
    console.log('5c. Local multiplayer: pre-moves')
    await startLocalGame(/^1 \+ 0/)
    // White is to move, so Black (the waiting side) can select and queue a move.
    await clickSquare('g8')
    assert(
      (await page.getByRole('grid', { name: 'Chess board' }).getAttribute('data-selection-mode')) === 'premove',
      'Selecting the waiting side should enter pre-move mode',
    )
    await clickSquare('f6')
    await page.locator('[data-premove="queued"]').waitFor()
    assert(
      (await normalize(await page.locator('[data-premove="queued"]').innerText())).includes('g8 → f6'),
      'Queued pre-move should name the waiting side move',
    )
    await clickButton('Cancel pre-move')
    assert((await page.locator('[data-premove="queued"]').count()) === 0, 'Cancel pre-move should disarm the queue')
    assert(
      (await page.locator('[role="gridcell"][aria-selected="true"]').count()) === 0,
      'Cancel pre-move should also clear the selection',
    )

    await move('e7', 'e5')
    await page.locator('[data-premove="queued"]').waitFor()
    const queueText = normalize(await page.locator('[data-premove="queued"]').innerText())
    assert(queueText.includes('e7 → e5'), `Queued pre-move should show e7 → e5, got "${queueText}"`)
    await shot('08c-local-premove-queued.png')
    await move('e2', 'e4')
    await waitForPlies(2)
    assert(
      /^1\. e4 e5/.test(await movesText()),
      `Black pre-move e5 should execute automatically after White's move: ${await movesText()}`,
    )
    assert((await page.locator('[data-premove="queued"]').count()) === 0, 'Pre-move indicator should clear after execution')
    await page.getByRole('gridcell', { name: 'Black Pawn on e5', exact: true }).waitFor()
    assert(
      (await page.getByRole('gridcell').first().getAttribute('aria-label')) === 'Black Rook on a8',
      'After the automatic pre-move and reply it should be White turn with White at the bottom',
    )
    await shot('08d-local-premove-played.png')
    await leaveToMenu()

    // A pre-move that becomes illegal is cleared with a notice.
    await startLocalGame(/^1 \+ 0/)
    await localMove('e2', 'e4', 1)
    await localMove('e7', 'e5', 2)
    await localMove('f1', 'c4', 3)
    await localMove('b8', 'c6', 4)
    await localMove('d1', 'h5', 5)
    // Black is to move; White queues Qxf7, then ...g6 blocks the diagonal.
    await move('h5', 'f7')
    await page.locator('[data-premove="queued"]').waitFor()
    assert(
      (await normalize(await page.locator('[data-premove="queued"]').innerText())).includes('h5 → f7'),
      'White should be able to queue Qxf7 while Black is to move',
    )
    await localMove('g7', 'g6', 6)
    await page.locator('[data-premove="cleared"]').waitFor()
    const clearedNotice = normalize(await page.locator('[data-premove="cleared"]').innerText())
    assert(
      clearedNotice.includes('Pre-move cleared — it was no longer legal.'),
      `Illegal pre-move should show the cleared notice, got "${clearedNotice}"`,
    )
    await page.getByRole('gridcell', { name: 'White Queen on h5', exact: true }).waitFor()
    await page.getByRole('gridcell', { name: 'Black Pawn on g6', exact: true }).waitFor()
    assert(
      (await movesText()).includes('3. Qh5 g6'),
      `Blocked pre-move must not add a move: ${await movesText()}`,
    )
    assert((await arrowCount()) === 0, 'No annotation arrows should appear unexpectedly')
    console.log('  pre-move execution and invalidation verified')
    await leaveToMenu()

    // ------------------------------------------------------------------
    // 6. Local multiplayer: check cue and check highlight
    // ------------------------------------------------------------------
    console.log('6. Local multiplayer: check')
    await startLocalGame(/^1 \+ 0/)
    await localMove('e2', 'e4', 1)
    await localMove('f7', 'f6', 2)
    const checkDelta = await cueDelta(async () => {
      await move('d1', 'h5')
      await waitForPlies(3)
    })
    expectCue('check (move + check chime)', checkDelta, 6, 1)
    assert((await movesText()).includes('2. Qh5+'), `Check move should be recorded as Qh5+: ${await movesText()}`)
    const checkStatus = await statusText()
    assert(checkStatus.includes('Black is in check'), `Status should announce check, got "${checkStatus}"`)
    const highlighted = await page
      .locator('[role="gridcell"][aria-label="Black King on e8"]')
      .evaluate((cell) => [...cell.querySelectorAll('span')].some((span) => (span.getAttribute('style') ?? '').includes('radial-gradient')))
    assert(highlighted, 'Checked king square should be highlighted')
    await page.getByRole('gridcell', { name: 'White Queen on h5', exact: true }).waitFor()
    await shot('09-local-check.png')
    await leaveToMenu()

    // ------------------------------------------------------------------
    // 7. Local multiplayer: en passant
    // ------------------------------------------------------------------
    console.log('7. Local multiplayer: en passant')
    await startLocalGame(/^1 \+ 0/)
    ply = 0
    await playCued('e2', 'e4', null, 0, 0)
    await playCued('a7', 'a6', null, 0, 0)
    await playCued('e4', 'e5', null, 0, 0)
    await playCued('d7', 'd5', null, 0, 0)
    await playCued('e5', 'd6', 'en passant capture', 4, 2)
    await page.getByRole('gridcell', { name: 'White Pawn on d6', exact: true }).waitFor()
    await page.getByRole('gridcell', { name: 'Empty square d5', exact: true }).waitFor()
    await page.getByRole('gridcell', { name: 'Empty square e5', exact: true }).waitFor()
    assert((await movesText()).includes('3. exd6'), `En passant notation missing: ${await movesText()}`)
    await page.getByText('+1', { exact: true }).waitFor()
    await leaveToMenu()

    // ------------------------------------------------------------------
    // 8. Local multiplayer: promotion picker
    // ------------------------------------------------------------------
    console.log('8. Local multiplayer: promotion')
    await startLocalGame(/^1 \+ 0/)
    ply = 0
    await playCued('a2', 'a4', null, 0, 0)
    await playCued('b7', 'b5', null, 0, 0)
    await playCued('a4', 'b5', 'capture', 4, 2)
    await playCued('a7', 'a6', null, 0, 0)
    await playCued('b5', 'a6', 'capture', 4, 2)
    await playCued('g8', 'f6', null, 0, 0)
    await playCued('a6', 'a7', null, 0, 0)
    await playCued('f6', 'g8', null, 0, 0)
    await clickSquare('a7')
    await clickSquare('b8')
    const promoDialog = page.getByRole('dialog')
    await promoDialog.getByRole('heading', { name: 'Choose your piece' }).waitFor()
    const promoText = normalize(await promoDialog.innerText())
    assert(promoText.includes('Your clock is still running.'), 'Promotion dialog should mention the running clock')
    const promoNames = await promoDialog.getByRole('button').allInnerTexts()
    assert(
      promoNames.map(normalize).join('|') === 'Queen|Rook|Bishop|Knight|Cancel move',
      `Unexpected promotion choices: ${promoNames.join(', ')}`,
    )
    assert((await completedPlies()) === 8, 'Promotion move should wait for the choice')
    await shot('10-local-promotion.png')
    await promoDialog.getByRole('button', { name: 'Queen', exact: true }).click()
    await waitForPlies(9)
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    await page.getByRole('gridcell', { name: 'White Queen on b8', exact: true }).waitFor()
    const promotedLine = await movesText()
    assert(promotedLine.includes('5. axb8=Q'), `Promotion notation missing: ${promotedLine}`)
    await page.getByText('+5', { exact: true }).waitFor()
    await shot('11-local-promoted.png')
    console.log('  promotion line:', promotedLine)
    await leaveToMenu()

    // ------------------------------------------------------------------
    // 9. Local multiplayer: checkmate, locked result, rematch, resign, change setup
    // ------------------------------------------------------------------
    console.log("9. Local multiplayer: Scholar's mate, result and rematch")
    await startLocalGame(/^1 \+ 0/)
    ply = 0
    await playCued('e2', 'e4', null, 0, 0)
    await playCued('e7', 'e5', null, 0, 0)
    await playCued('f1', 'c4', null, 0, 0)
    await playCued('b8', 'c6', null, 0, 0)
    await playCued('d1', 'h5', null, 0, 0)
    await playCued('g8', 'f6', null, 0, 0)
    const mateDelta = await cueDelta(async () => {
      await move('h5', 'f7')
      await waitForPlies(7)
    })
    expectCue('checkmate', mateDelta, 8, 1)
    const mateDialog = await waitForResult('White wins')
    const mateText = normalize(await mateDialog.innerText())
    assert(includesCI(mateText, 'Checkmate'), 'Checkmate result should be labelled Checkmate')
    assert(includesCI(mateText, 'White checkmated Black.'), `Checkmate detail mismatch: ${mateText}`)
    assert((await movesText()).includes('4. Qxf7#'), 'Checkmate notation should include #')
    assert(await page.getByRole('button', { name: 'Resign', exact: true }).isDisabled(), 'Resign must be disabled after mate')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
    assert(await mateDialog.getByRole('heading', { name: 'White wins', exact: true }).isVisible(), 'Result dialog must be locked')
    const resultButtons = (await mateDialog.getByRole('button').allInnerTexts()).map(normalize)
    assert(
      resultButtons.join('|') === 'Analyze game|Rematch|Change setup|Main menu',
      `Unexpected result actions: ${resultButtons.join(', ')}`,
    )
    await shot('12-result-checkmate.png')

    const analysisDialog = page.getByRole('dialog')
    await mateDialog.getByRole('button', { name: 'Analyze game', exact: true }).click()
    await analysisDialog.getByRole('heading', { name: 'Game analysis', exact: true }).waitFor()
    await shot('12-analysis-progress.png')
    await analysisDialog.getByText('Analysis complete', { exact: true }).waitFor({ timeout: 60000 })
    assert((await page.getByRole('dialog').count()) === 1, 'Analysis should replace the result dialog while open')
    const analyzedRows = analysisDialog.locator('[data-ply]')
    assert((await analyzedRows.count()) === 7, `Analysis should list 7 moves, saw ${await analyzedRows.count()}`)
    const qualityCounts = await analyzedRows.evaluateAll((rows) => {
      const totals = {}
      for (const row of rows) {
        const quality = row.getAttribute('data-quality') ?? 'missing'
        totals[quality] = (totals[quality] ?? 0) + 1
      }
      return totals
    })
    console.log('  analysis move qualities:', JSON.stringify(qualityCounts))
    assert(!('pending' in qualityCounts), `Every move should be classified: ${JSON.stringify(qualityCounts)}`)
    assert((qualityCounts.best ?? 0) >= 1, `Mate should be marked best: ${JSON.stringify(qualityCounts)}`)
    assert((qualityCounts.blunder ?? 0) >= 1, `Nf6 should be marked a blunder: ${JSON.stringify(qualityCounts)}`)
    const meter = analysisDialog.getByRole('meter', { name: /Evaluation bar/ })
    assert(
      (await meter.getAttribute('aria-valuemin')) === '0' && (await meter.getAttribute('aria-valuemax')) === '100',
      'Evaluation bar should expose a 0-100 meter',
    )
    assert((await analysisDialog.getByRole('img', { name: /Evaluation graph/ }).count()) === 1, 'Analysis should draw the evaluation graph')

    const mateRow = analysisDialog.locator('[data-ply="7"]')
    const mateRowText = normalize(await mateRow.innerText())
    assert(mateRowText.includes('Qxf7#') && mateRowText.includes('M#'), `Final move row should show mate: ${mateRowText}`)
    await mateRow.click()
    await analysisDialog.getByRole('gridcell', { name: 'White Queen on f7', exact: true }).waitFor()
    assert((await mateRow.getAttribute('aria-pressed')) === 'true', 'Clicking a move row should select that position')
    assert(normalize(await analysisDialog.innerText()).includes('White has checkmated Black'), 'Final analysis position should announce checkmate')
    assert((await meter.getAttribute('aria-valuenow')) === '100', 'Checkmate should fill the evaluation bar for White')
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(() => document.querySelector('[data-ply="6"]')?.getAttribute('aria-pressed') === 'true')
    await analysisDialog.getByRole('gridcell', { name: 'White Queen on h5', exact: true }).waitFor()
    await page.keyboard.press('End')
    await page.waitForFunction(() => document.querySelector('[data-ply="7"]')?.getAttribute('aria-pressed') === 'true')
    await shot('12-analysis-review.png')
    await analysisDialog.getByRole('button', { name: 'Back to result', exact: true }).click()
    const resultAgain = await waitForResult('White wins')
    assert(
      normalize((await resultAgain.getByRole('button', { name: 'Analyze game', exact: true }).innerText())) === 'Analyze game',
      'Returning from analysis should reopen the result with its actions',
    )

    await mateDialog.getByRole('button', { name: 'Rematch', exact: true }).click()
    await page.getByText('The board is set.').waitFor()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    await page.getByRole('gridcell', { name: 'White Queen on d1', exact: true }).waitFor()
    assert(near(await clockSeconds('White'), 60, 2.5), 'Rematch should reset the clock to 1:00')
    assert(near(await clockSeconds('Black'), 60, 0.1), 'Rematch should reset the clock to 1:00')
    assert((await statusText()).includes('White to move'), 'Rematch should start from White to move')

    await clickButton('Resign')
    const whoResigns = page.getByRole('dialog')
    await whoResigns.getByRole('heading', { name: 'Who resigns?' }).waitFor()
    await whoResigns.getByRole('button', { name: 'White', exact: true }).click()
    const localResign = await waitForResult('Black wins')
    const localResignText = normalize(await localResign.innerText())
    assert(includesCI(localResignText, 'Resignation') && includesCI(localResignText, 'White resigned the game.'), `Local resign copy mismatch: ${localResignText}`)
    assert(localResignText.includes('1 + 0') && localResignText.includes('Local Multiplayer'), 'Result should summarise the clock and mode')

    await localResign.getByRole('button', { name: 'Change setup', exact: true }).click()
    await page.getByRole('heading', { name: 'One board. Two players.' }).waitFor()
    assert((await page.locator('main h2').allInnerTexts()).join('|') === 'Match clock', 'Change setup should reopen local setup only')
    assert((await page.locator('main').innerText()).includes('1 + 0'), 'Change setup should keep the previous time control')
    assert((await page.getByRole('group', { name: 'Time control presets' }).getByRole('button', { name: /^1 \+ 0/ }).getAttribute('aria-pressed')) === 'true', '1 + 0 preset should stay selected')
    await clickButton('Back')
    await page.getByRole('heading', { name: 'How would you like to play?' }).waitFor()
    await clickButton('Main menu')
    await waitForMenu()

    // ------------------------------------------------------------------
    // 10. Local multiplayer: flag fall (simulated with a shifted clock)
    // ------------------------------------------------------------------
    console.log('10. Local multiplayer: flag fall')
    await startLocalGame(/^1 \+ 0/)
    assert(near(await clockSeconds('White'), 60, 1.5), 'White should start with 60 seconds')
    await page.evaluate(() => {
      window.__realDateNow = Date.now
      const realNow = Date.now.bind(Date)
      Date.now = () => realNow() + 61000
    })
    const timeoutDialog = page.getByRole('dialog')
    try {
      await timeoutDialog.getByRole('heading', { name: 'Black wins', exact: true }).waitFor({ timeout: 6000 })
    } finally {
      await page.evaluate(() => {
        Date.now = window.__realDateNow
        delete window.__realDateNow
      })
    }
    const timeoutText = normalize(await timeoutDialog.innerText())
    assert(includesCI(timeoutText, "Time's up"), `Timeout result should say Time's up: ${timeoutText}`)
    assert(includesCI(timeoutText, 'White ran out of time. Black takes the game.'), `Timeout detail mismatch: ${timeoutText}`)
    assert((await page.locator('[aria-label="White clock"] .font-mono').innerText()).trim() === '0:00.0', 'Flagged clock should read 0:00.0')
    assert((await page.locator('[aria-label="Black clock"]').innerText()).toLowerCase().includes('waiting'), 'Clocks should be frozen after timeout')
    await shot('13-result-timeout.png')
    await timeoutDialog.getByRole('button', { name: 'Main menu', exact: true }).click()
    await waitForMenu()

    // ------------------------------------------------------------------
    // 10b. Local multiplayer: No timer never flags, even after a huge jump
    // ------------------------------------------------------------------
    console.log('10b. Local multiplayer: No timer')
    await startLocalGame(/^No timer/)
    await checkSquareBoard(page, 'untimed local board')
    for (const color of ['White', 'Black']) {
      const text = normalize(await page.locator(`[aria-label="${color} clock"]`).innerText())
      assert(text.includes('No timer'), `${color} clock should read No timer in an untimed local game, got "${text}"`)
    }
    assert((await statusText()).includes('White to move'), 'Untimed local game should start with White to move')
    await move('e2', 'e4')
    await waitForPlies(1)
    assert((await statusText()).includes('Black to move'), 'Untimed local game should hand the turn to Black')
    await page.evaluate(() => {
      window.__realDateNow = Date.now
      const realNow = Date.now.bind(Date)
      Date.now = () => realNow() + 24 * 60 * 60 * 1000
    })
    try {
      await move('e7', 'e5')
      await waitForPlies(2)
      await page.waitForTimeout(600)
      assert((await page.getByRole('dialog').count()) === 0, 'Untimed local game must never end on time')
      assert((await statusText()).includes('White to move'), 'Untimed local game should keep playing after the clock jump')
    } finally {
      await page.evaluate(() => {
        Date.now = window.__realDateNow
        delete window.__realDateNow
      })
    }
    for (const color of ['White', 'Black']) {
      const text = normalize(await page.locator(`[aria-label="${color} clock"]`).innerText())
      assert(text.includes('No timer'), `${color} clock should still read No timer, got "${text}"`)
    }
    await checkSquareBoard(page, 'untimed local board after moves')
    await shot('13b-local-no-timer.png')
    await clickButton('Resign')
    const untimedResign = page.getByRole('dialog')
    await untimedResign.getByRole('heading', { name: 'Who resigns?' }).waitFor()
    await untimedResign.getByRole('button', { name: 'White', exact: true }).click()
    const noTimerResult = await waitForResult('Black wins')
    const noTimerResultText = normalize(await noTimerResult.innerText())
    assert(
      noTimerResultText.includes('No timer') && noTimerResultText.includes('Local Multiplayer'),
      `Untimed result should summarise No timer and Local Multiplayer: ${noTimerResultText}`,
    )
    assert(!noTimerResultText.includes('ran out of time'), 'Untimed game cannot end on time')
    await noTimerResult.getByRole('button', { name: 'Main menu', exact: true }).click()
    await waitForMenu()
    console.log('  untimed clocks never ran out, even with a 24-hour time jump')

    // ------------------------------------------------------------------
    // 11. PWA install assets, service worker precache and offline play
    // ------------------------------------------------------------------
    console.log('11. PWA and offline play')
    const manifestInfo = await page.evaluate(async () => {
      const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href')
      const response = await fetch(href)
      const manifest = await response.json()
      return {
        href,
        status: response.status,
        name: manifest.name,
        shortName: manifest.short_name,
        display: manifest.display,
        startUrl: manifest.start_url,
        icons: (manifest.icons ?? []).map((icon) => `${icon.sizes}:${icon.purpose ?? 'any'}`),
      }
    })
    console.log('  manifest:', JSON.stringify(manifestInfo))
    assert(manifestInfo.status === 200, 'Manifest should be reachable')
    assert(manifestInfo.name === 'Offline Chess' && manifestInfo.display === 'standalone', 'Manifest should be standalone Offline Chess')
    assert(manifestInfo.icons.includes('192x192:any') && manifestInfo.icons.includes('512x512:any'), 'Manifest should list 192 and 512 icons')

    const iconInfo = await page.evaluate(async () => {
      const paths = ['/favicon.svg', '/pwa-192x192.png', '/pwa-512x512.png', '/pwa-maskable-512x512.png', '/apple-touch-icon.png']
      const out = []
      for (const path of paths) {
        const response = await fetch(path)
        if (!path.endsWith('.png')) {
          out.push({ path, status: response.status })
          continue
        }
        const blob = await response.blob()
        const bitmap = await createImageBitmap(blob)
        out.push({ path, status: response.status, width: bitmap.width, height: bitmap.height })
        bitmap.close()
      }
      return out
    })
    console.log('  icons:', iconInfo.map((icon) => `${icon.path}:${icon.status}${icon.width ? ` ${icon.width}x${icon.height}` : ''}`).join(', '))
    for (const icon of iconInfo) assert(icon.status === 200, `${icon.path} should be reachable`)
    assert(iconInfo.some((icon) => icon.path === '/pwa-192x192.png' && icon.width === 192 && icon.height === 192), '192px icon dimensions mismatch')
    assert(iconInfo.some((icon) => icon.path === '/pwa-512x512.png' && icon.width === 512 && icon.height === 512), '512px icon dimensions mismatch')
    assert(iconInfo.some((icon) => icon.path === '/pwa-maskable-512x512.png' && icon.width === 512 && icon.height === 512), 'Maskable icon dimensions mismatch')
    assert(iconInfo.some((icon) => icon.path === '/apple-touch-icon.png' && icon.width === 180 && icon.height === 180), 'Apple touch icon dimensions mismatch')

    const swState = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      return { active: Boolean(registration.active), waiting: Boolean(registration.waiting), controller: Boolean(navigator.serviceWorker.controller) }
    })
    console.log('  service worker:', JSON.stringify(swState))
    assert(swState.active, 'Service worker should be active')
    if (!swState.controller) {
      await page.reload({ waitUntil: 'domcontentloaded' })
      await waitForMenu()
    }
    assert(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'Service worker should control the page after one reload')

    const cachedUrls = await page.evaluate(async () => {
      const urls = []
      for (const name of await caches.keys()) {
        const cache = await caches.open(name)
        for (const request of await cache.keys()) urls.push(new URL(request.url).pathname)
      }
      return urls.sort()
    })
    console.log(`  precached entries (${cachedUrls.length}):`, cachedUrls.join(', '))
    for (const required of [
      '/index.html',
      '/manifest.webmanifest',
      '/favicon.svg',
      '/apple-touch-icon.png',
      '/pwa-192x192.png',
      '/pwa-512x512.png',
      '/pwa-maskable-512x512.png',
      '/engine/stockfish-19-lite-single.js',
      '/engine/stockfish-19-lite-single.wasm',
    ]) {
      assert(cachedUrls.some((url) => url === required || url.endsWith(required)), `Precache is missing ${required}`)
    }

    await context.setOffline(true)
    try {
      await page.reload({ waitUntil: 'domcontentloaded' })
      await waitForMenu()
      assert((await page.evaluate(() => navigator.onLine)) === false, 'Browser should report offline')
      assert((await page.title()) === 'Offline Chess', 'Offline reload should load the app shell')
      console.log('  offline reload served by the service worker')

      await clickButton(/^Play/)
      await clickButton(/Single Player/)
      await page.getByRole('heading', { name: 'Choose your opponent.' }).waitFor()
      await page.getByText('Stockfish is ready').waitFor({ timeout: 30000 })
      await page.getByRole('group', { name: 'Opponent difficulty' }).getByRole('button').nth(0).click()
      await clickButton('Start game')
      await page.getByRole('grid', { name: 'Chess board' }).waitFor()
      await move('d2', 'd4')
      await waitForPlies(2)
      const offlineLine = await movesText()
      console.log('  offline engine game:', offlineLine)
      assert(/^1\. d4 \S+/.test(offlineLine) && !offlineLine.includes('…'), `Offline engine should reply, got "${offlineLine}"`)
    } finally {
      await context.setOffline(false)
    }
    await leaveToMenu()

    // ------------------------------------------------------------------
    // 12. Exit fallback
    // ------------------------------------------------------------------
    console.log('12. Exit fallback')
    await clickButton(/^Exit/)
    await page.getByText('Your browser blocked automatic closing').waitFor({ timeout: 4000 })
    assert((await page.getByRole('status').filter({ hasText: /browser blocked/i }).count()) === 1, 'Exit toast should be announced once')
    await shot('14-exit-toast.png')
    await page.waitForTimeout(300)

    // ------------------------------------------------------------------
    // 13. Manual update button (appears only while a new version is waiting)
    // ------------------------------------------------------------------
    console.log('13. Update button')
    const swPath = join(ROOT, 'dist', 'sw.js')
    const originalSw = readFileSync(swPath, 'utf8')
    assert(originalSw.length > 0, 'Service worker file should exist before the update check')
    const updateButtonName = { name: 'Update available', exact: true }

    // 13a. Website landing page: Install app stays, Update available joins only while waiting.
    const updateContext = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    try {
      const updatePage = await updateContext.newPage()
      updatePage.on('pageerror', (error) => errors.push(`update landing pageerror: ${error.message}`))
      updatePage.on('console', (message) => {
        if (message.type() === 'error') errors.push(`update landing console: ${message.text()}`)
      })
      await updatePage.goto(URL, { waitUntil: 'domcontentloaded' })
      await updatePage.locator('h1').waitFor()
      await updatePage.evaluate(async () => {
        await navigator.serviceWorker.ready
      })
      await updatePage.waitForTimeout(250)
      const landingBefore = (await updatePage.getByRole('button').allInnerTexts()).map(normalize)
      assert(
        landingBefore.join('|') === 'Install app',
        `Landing must not show an update button before a change is waiting, got ${landingBefore.join(', ')}`,
      )

      writeFileSync(swPath, `${originalSw}\n// e2e update: landing\n`)
      await updatePage.evaluate(() => window.dispatchEvent(new Event('focus')))
      await updatePage.getByRole('button', updateButtonName).waitFor({ timeout: 20000 })
      const landingDuring = (await updatePage.getByRole('button').allInnerTexts()).map(normalize)
      console.log('  landing buttons with waiting update:', landingDuring.join(', '))
      assert(
        landingDuring.join('|') === 'Install app|Update available',
        `Landing should show Update available next to Install app while waiting, got ${landingDuring.join(', ')}`,
      )
      assert((await updatePage.getByRole('navigation').count()) === 0, 'Landing update state must not show app navigation')
      await checkNoOverflow(updatePage, 'landing with update')
      await updatePage.screenshot({
        path: join(SHOT_DIR, '00-website-update.png'),
        fullPage: true,
        animations: 'disabled',
      })
      console.log('  screenshot: 00-website-update.png')

      await Promise.all([
        updatePage.waitForEvent('load', { timeout: 20000 }),
        updatePage.getByRole('button', updateButtonName).click(),
      ])
      await updatePage.locator('h1').waitFor()
      await updatePage.getByRole('button', { name: 'Install app', exact: true }).waitFor()
      assert(
        (await updatePage.getByRole('button', updateButtonName).count()) === 0,
        'Landing update button must disappear after reloading into the new version',
      )
      console.log('  landing update button appeared only for the waiting version and reloaded cleanly')
    } finally {
      writeFileSync(swPath, originalSw)
      await updateContext.close()
    }

    // 13b. Installed app: normal menu is Play / Settings / Exit; while waiting,
    // Update available joins at the top, applies the update and reloads.
    await waitForMenu()
    const menuBeforeUpdate = (await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button').allInnerTexts()).map(
      normalize,
    )
    assert(
      menuBeforeUpdate.join('|') === 'Play|Settings|Exit',
      `Menu must not show an update button before a change is waiting, got ${menuBeforeUpdate.join(', ')}`,
    )
    try {
      writeFileSync(swPath, `${originalSw}\n// e2e update: app menu\n`)
      await page.evaluate(() => window.dispatchEvent(new Event('focus')))
      await page.getByRole('button', updateButtonName).waitFor({ timeout: 20000 })
      const menuWithUpdate = (await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button').allInnerTexts()).map(
        normalize,
      )
      console.log('  menu buttons with waiting update:', menuWithUpdate.join(', '))
      assert(
        menuWithUpdate.join('|') === 'Update available|Play|Settings|Exit',
        `Menu should add Update available at the top only while waiting, got ${menuWithUpdate.join(', ')}`,
      )
      await checkNoOverflow(page, 'menu with update')
      await shot('14-update-menu.png')

      await Promise.all([
        page.waitForEvent('load', { timeout: 20000 }),
        page.getByRole('button', updateButtonName).click(),
      ])
      await waitForMenu()
      assert(
        (await page.getByRole('button', updateButtonName).count()) === 0,
        'App update button must disappear after reloading into the new version',
      )
      const menuAfterUpdate = (await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button').allInnerTexts()).map(
        normalize,
      )
      assert(
        menuAfterUpdate.join('|') === 'Play|Settings|Exit',
        `Menu should return to Play / Settings / Exit after updating, got ${menuAfterUpdate.join(', ')}`,
      )
      console.log('  app menu update button appeared only for the waiting version and reloaded cleanly')
    } finally {
      writeFileSync(swPath, originalSw)
    }

    // ------------------------------------------------------------------
    // 14. Mobile layout (390 x 844)
    // ------------------------------------------------------------------
    console.log('14. Mobile layout')
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    })
    await mobileContext.addInitScript(fakeStandaloneDisplay)
    const mobile = await mobileContext.newPage()
    activePage = mobile
    mobile.on('pageerror', (error) => errors.push(`mobile pageerror: ${error.message}`))
    mobile.on('console', (message) => {
      if (message.type() === 'error') errors.push(`mobile console: ${message.text()}`)
    })
    await mobile.goto(URL, { waitUntil: 'domcontentloaded' })
    await mobile.getByRole('navigation', { name: 'Main menu' }).waitFor()
    assert((await mobile.getByText(/ready offline/i).count()) === 0, 'Mobile menu must not show the removed Ready offline badge')
    await checkNoOverflow(mobile, 'mobile menu')
    await shot('15-mobile-menu.png', mobile)

    await mobile.getByRole('button', { name: /^Play/ }).click()
    await mobile.getByRole('heading', { name: 'How would you like to play?' }).waitFor()
    await checkNoOverflow(mobile, 'mobile mode chooser')
    await shot('16-mobile-modes.png', mobile)

    await mobile.getByRole('button', { name: /Single Player/ }).click()
    await mobile.getByRole('heading', { name: 'Choose your opponent.' }).waitFor()
    await mobile.getByText('Stockfish is ready').waitFor({ timeout: 30000 })
    await checkNoOverflow(mobile, 'mobile single-player setup')
    await shot('17-mobile-setup-single.png', mobile)

    await mobile.getByRole('button', { name: 'Back', exact: true }).click()
    await mobile.getByRole('heading', { name: 'How would you like to play?' }).waitFor()
    await mobile.getByRole('button', { name: /Local Multiplayer/ }).click()
    await mobile.getByRole('heading', { name: 'One board. Two players.' }).waitFor()
    await checkNoOverflow(mobile, 'mobile local setup')
    await mobile.getByRole('group', { name: 'Time control presets' }).getByRole('button', { name: /^1 \+ 0/ }).click()
    await mobile.getByRole('button', { name: 'Start game', exact: true }).click()
    await mobile.getByRole('grid', { name: 'Chess board' }).waitFor()
    const mobileMove = async (from, to) => {
      await mobile.getByRole('gridcell', { name: squarePattern(from) }).click()
      await mobile.getByRole('gridcell', { name: squarePattern(to) }).click()
    }
    await mobileMove('e2', 'e4')
    await mobile.waitForFunction(moveHistoryDone, 1)
    await mobileMove('e7', 'e5')
    await mobile.waitForFunction(moveHistoryDone, 2)
    await checkSquareBoard(mobile, 'mobile board')
    await checkNoOverflow(mobile, 'mobile game screen')
    await shot('18-mobile-game.png', mobile)
    await mobile.getByRole('button', { name: 'Resign', exact: true }).click()
    const mobileResign = mobile.getByRole('dialog')
    await mobileResign.getByRole('heading', { name: 'Who resigns?' }).waitFor()
    await mobileResign.getByRole('button', { name: 'Black', exact: true }).click()
    const mobileResult = mobile.getByRole('dialog')
    await mobileResult.getByRole('heading', { name: 'White wins', exact: true }).waitFor({ timeout: 10000 })
    await mobileResult.getByRole('button', { name: 'Analyze game', exact: true }).click()
    const mobileAnalysis = mobile.getByRole('dialog')
    await mobileAnalysis.getByRole('heading', { name: 'Game analysis', exact: true }).waitFor()
    await mobileAnalysis.getByText('Analysis complete', { exact: true }).waitFor({ timeout: 60000 })
    await checkSquareBoard(mobileAnalysis, 'mobile analysis board')
    await checkNoOverflow(mobile, 'mobile analysis')
    await shot('18-mobile-analysis.png', mobile)
    await mobileAnalysis.getByRole('button', { name: 'Back to result', exact: true }).click()
    await mobileResult.getByRole('heading', { name: 'White wins', exact: true }).waitFor()
    await mobileResult.getByRole('button', { name: 'Main menu', exact: true }).click()
    await mobile.getByRole('navigation', { name: 'Main menu' }).waitFor()

    await mobile.getByRole('button', { name: /^Settings/ }).click()
    await mobile.getByRole('heading', { name: 'Settings', exact: true }).waitFor()
    const mobileSettingsText = normalize(await mobile.locator('main').innerText())
    for (const removed of ['Make it yours', 'Just the essentials', 'Tactile audio for button clicks']) {
      assert(!includesCI(mobileSettingsText, removed), `Mobile settings must not show the removed text: ${removed}`)
    }
    await checkSwitchGeometry(mobile.getByRole('switch', { name: 'Sound effects' }), 'mobile sound switch (on)')
    await checkSwitchGeometry(mobile.getByRole('switch', { name: 'Fullscreen' }), 'mobile fullscreen switch (off)')
    await checkNoOverflow(mobile, 'mobile settings')
    await shot('19-mobile-settings.png', mobile)
    await mobile.getByRole('button', { name: /Main menu/ }).click()
    await mobile.getByRole('navigation', { name: 'Main menu' }).waitFor()
    await mobileContext.close()

    if (errors.length > 0) {
      console.log('Browser errors recorded:')
      for (const error of errors) console.log('  -', error)
    }
    assert(errors.length === 0, `Recorded ${errors.length} browser error(s)`)
    console.log(`E2E CHECK PASSED. Screenshots: ${SHOT_DIR}`)
  } catch (error) {
    failed = true
    console.error('E2E CHECK FAILED:', error)
    if (activePage) {
      try {
        console.error('URL at failure:', activePage.url())
        console.error('Visible text at failure:\n' + normalize(await activePage.locator('body').innerText()).slice(0, 1600))
        const buttons = await activePage.getByRole('button').allInnerTexts()
        console.error('Buttons at failure:', buttons.map(normalize))
      } catch {
        // page may already be closed
      }
    }
    if (errors.length > 0) console.error('Browser errors:', errors)
    if (serverLog.trim()) console.error('Preview server log:\n' + serverLog)
  } finally {
    if (browser) await browser.close().catch(() => {})
    if (server.pid) {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/pid', String(server.pid), '/t', '/f'], { stdio: 'ignore' })
      } else {
        server.kill('SIGTERM')
      }
    }
  }

  if (failed) process.exitCode = 1
}

await main()
