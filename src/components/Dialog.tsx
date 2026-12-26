import { useEffect, useRef, type ReactNode } from 'react'
import { cx } from '../lib/cx'

interface DialogProps {
  open: boolean
  onClose?: () => void
  labelledBy?: string
  children: ReactNode
  className?: string
  /** Replaces the panel's default max width so callers do not fight utility ordering. */
  widthClass?: string
  /** Disables closing via backdrop click or Escape. */
  locked?: boolean
}

export function Dialog({ open, onClose, labelledBy, children, className, widthClass = 'max-w-md', locked = false }: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusTarget = panelRef.current?.querySelector<HTMLElement>('[data-autofocus]')
    const id = window.setTimeout(() => {
      ;(focusTarget ?? panelRef.current)?.focus()
    }, 30)

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !locked) {
        event.preventDefault()
        onClose?.()
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]):not([tabindex="-1"]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      if (focusable.length === 0) {
        event.preventDefault()
        panelRef.current.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(id)
      document.removeEventListener('keydown', onKeyDown)
      const previous = restoreFocusRef.current
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true })
    }
  }, [open, onClose, locked])

  if (!open) return null

  return (
    <div
      className="dialog-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[rgba(2,4,8,0.72)] p-4 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !locked) onClose?.()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={cx(
          'dialog-panel my-auto w-full rounded-[28px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--text)] shadow-[0_40px_100px_-30px_rgba(0,0,0,0.8)] outline-none sm:p-7',
          widthClass,
          className,
        )}
      >
        {children}
      </div>
    </div>
  )
}
