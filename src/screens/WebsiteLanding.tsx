import { useEffect, useState } from 'react'
import {
  getInstallState,
  promptInstall,
  subscribeToInstall,
  type InstallState,
  type UpdateState,
} from '../pwa'
import { Button } from '../components/Button'
import { CheckIcon, DownloadIcon, RefreshIcon } from '../components/Icons'
import { PieceIcon } from '../components/PieceIcon'

interface WebsiteLandingProps {
  updateState: UpdateState
  onUpdate: () => void
}

/**
 * Minimal website page shown when Offline Chess is opened in a normal browser
 * tab. It contains only the app's description and the install button, plus an
 * update button while a new version is waiting to be activated.
 */
export function WebsiteLanding({ updateState, onUpdate }: WebsiteLandingProps) {
  const [installState, setInstallState] = useState<InstallState>(() => getInstallState())
  const [busy, setBusy] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => subscribeToInstall(setInstallState), [])

  const handleInstall = async () => {
    if (busy || installState.installed) return
    setNotice('')
    setShowHelp(false)

    if (!installState.canInstall) {
      setShowHelp(true)
      return
    }

    setBusy(true)
    const outcome = await promptInstall()
    setBusy(false)

    if (outcome === 'dismissed') {
      setNotice('Installation was cancelled. You can install Offline Chess whenever you are ready.')
    } else if (outcome === 'unavailable') {
      setShowHelp(true)
    }
  }

  const buttonLabel = busy ? 'Opening installer…' : installState.installed ? 'Installed' : 'Install app'

  return (
    <div className="app-shell menu-stage relative flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -left-44 -top-52 h-[620px] w-[620px] rounded-full opacity-30 blur-[140px]"
          style={{ background: 'var(--accent)' }}
        />
        <div
          className="absolute -bottom-64 -right-32 h-[680px] w-[680px] rounded-full opacity-25 blur-[150px]"
          style={{ background: 'var(--board-dark)' }}
        />
        <div className="menu-checker absolute inset-0 opacity-[0.04]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,rgba(255,255,255,0.06),transparent_55%)]" />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center px-5 pt-6 sm:px-8 sm:pt-8">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent-soft)] shadow-[0_10px_28px_-14px_var(--accent-glow)]">
            <PieceIcon color="w" type="n" className="h-6.5 w-6.5" />
          </span>
          <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-[var(--muted)]">Offline Chess</span>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-12 text-center sm:px-8">
        <span className="flex h-20 w-20 items-center justify-center rounded-[26px] border border-[color-mix(in_srgb,var(--accent)_38%,transparent)] bg-[var(--accent-soft)] shadow-[0_24px_60px_-24px_var(--accent-glow)]">
          <PieceIcon color="w" type="n" className="h-14 w-14" />
        </span>

        <h1 className="mt-7 font-display text-[clamp(3.2rem,10vw,5.5rem)] font-semibold leading-[0.9] tracking-[-0.04em]">
          <span className="block text-[var(--text)]">Offline</span>
          <span className="title-gradient block italic">Chess</span>
        </h1>

        <p className="mt-6 max-w-[34rem] text-[15px] leading-relaxed text-[var(--muted)] sm:text-base">
          Offline Chess is a quiet, installable chess app for focused play. Challenge Stockfish at eleven strength
          levels or share the board with a friend in Local Multiplayer. Everything runs on your device — no account,
          no server, no ads, and no internet connection needed after installation.
        </p>

        <div className="mt-8 flex w-full max-w-[19rem] flex-col gap-3">
          <Button
            variant="primary"
            size="xl"
            fullWidth
            disabled={busy || installState.installed}
            onClick={() => void handleInstall()}
          >
            {installState.installed ? (
              <CheckIcon className="h-5 w-5" />
            ) : (
              <DownloadIcon className="h-5 w-5" />
            )}
            <span>{buttonLabel}</span>
          </Button>
          {updateState.available && (
            <Button
              variant="accent"
              size="lg"
              fullWidth
              disabled={updateState.applying}
              onClick={onUpdate}
            >
              <RefreshIcon
                className={
                  updateState.applying
                    ? 'h-5 w-5 animate-spin text-[var(--accent)] motion-reduce:animate-none'
                    : 'h-5 w-5 text-[var(--accent)]'
                }
              />
              <span>{updateState.applying ? 'Updating…' : 'Update available'}</span>
            </Button>
          )}
        </div>

        <div aria-live="polite" className="mt-4 w-full max-w-md">
          {installState.installed ? (
            <p
              role="status"
              className="rounded-2xl border border-[color-mix(in_srgb,var(--accent)_32%,transparent)] bg-[var(--accent-soft)] px-4 py-3 text-sm leading-relaxed text-[var(--text)]"
            >
              Offline Chess is installed. Open it from your apps or home screen.
            </p>
          ) : notice ? (
            <p role="status" className="text-sm leading-relaxed text-[var(--muted)]">
              {notice}
            </p>
          ) : null}
        </div>

        {showHelp && !installState.installed && (
          <div className="mt-4 w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-4 text-left shadow-[0_24px_60px_-40px_rgba(0,0,0,0.9)] backdrop-blur-sm">
            <p className="text-sm font-semibold text-[var(--text)]">Install from your browser</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
              Open your browser menu and choose “Install Offline Chess” or “Add to Home Screen”. On desktop Chrome or
              Edge, you can also use the install icon in the address bar.
            </p>
          </div>
        )}
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-center justify-center gap-1.5 px-5 pb-6 text-center text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--muted)] opacity-80 sm:px-8">
        <span>No account · No ads · Works offline</span>
        <span className="max-w-full text-[11px] normal-case tracking-normal [overflow-wrap:anywhere]">
          Feedback and concerns:{' '}
          <a
            href="mailto:jorielcelofernandez@gmail.com"
            className="font-semibold text-[var(--accent)] underline decoration-[color-mix(in_srgb,var(--accent)_45%,transparent)] underline-offset-4 transition-colors hover:text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]"
          >
            jorielcelofernandez@gmail.com
          </a>
        </span>
      </footer>
    </div>
  )
}
