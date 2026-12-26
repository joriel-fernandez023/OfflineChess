import type { CSSProperties, ReactNode } from 'react'
import { useState } from 'react'
import {
  DEFAULT_TIME_CONTROL,
  NO_TIMER_CONTROL,
  TIME_PRESETS,
  isUntimed,
  timeControlKey,
  type TimePreset,
} from '../game/timeControls'
import type { TimeControl } from '../game/types'
import { cx } from '../lib/cx'
import { clickSound } from '../settings/sound'
import { ChevronRightIcon, ClockIcon, InfinityIcon } from './Icons'

interface TimeControlPickerProps {
  value: TimeControl
  onChange: (next: TimeControl) => void
}

const CUSTOM = 'custom'

function isPresetKey(key: string): boolean {
  return TIME_PRESETS.some((preset) => preset.id === key)
}

export function TimeControlPicker({ value, onChange }: TimeControlPickerProps) {
  const untimed = isUntimed(value)
  const currentKey = timeControlKey(value)
  const currentIsPreset = isPresetKey(currentKey)
  // Custom mode stays active even when the chosen values happen to match a preset.
  const [customActive, setCustomActive] = useState(() => !currentIsPreset)
  const selection = customActive || !currentIsPreset ? CUSTOM : currentKey

  const choosePreset = (preset: TimePreset) => {
    clickSound()
    setCustomActive(false)
    onChange(
      preset.untimed
        ? { ...NO_TIMER_CONTROL }
        : { minutes: preset.minutes, incrementSeconds: preset.incrementSeconds },
    )
  }

  const chooseCustom = () => {
    clickSound()
    setCustomActive(true)
    // Keep the current clock values as the starting point, or fall back to the
    // default clock when leaving the untimed option.
    onChange(untimed ? { ...DEFAULT_TIME_CONTROL } : { ...value })
  }

  const setMinutes = (minutes: number) => {
    onChange({ ...value, minutes: Math.min(90, Math.max(1, Math.round(minutes))) })
  }

  const setIncrement = (incrementSeconds: number) => {
    onChange({ ...value, incrementSeconds: Math.min(60, Math.max(0, Math.round(incrementSeconds))) })
  }

  const preset = TIME_PRESETS.find((item) => item.id === currentKey)

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--muted)]">Time control</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold leading-none tracking-tight text-[var(--text)]">
              {untimed ? 'No timer' : `${value.minutes} + ${value.incrementSeconds}`}
            </span>
            <span className="text-xs text-[var(--muted)]">
              {untimed
                ? 'Untimed · play at your own pace'
                : preset
                  ? `${preset.category} · minutes + increment`
                  : 'Custom · minutes + increment'}
            </span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)]/60 px-2.5 py-1 text-[11px] text-[var(--muted)]">
          {untimed ? <InfinityIcon className="h-3.5 w-3.5" /> : <ClockIcon className="h-3.5 w-3.5" />}
          {untimed ? 'No clock' : 'Both sides'}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Time control presets">
        {TIME_PRESETS.map((item) => {
          const selected = selection === item.id
          const isUntimedPreset = item.untimed === true
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              onClick={() => choosePreset(item)}
              className={cx(
                'group cursor-pointer rounded-2xl border px-2 py-2.5 text-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.97]',
                isUntimedPreset && 'col-span-2 flex items-center justify-center gap-2 py-2',
                selected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_10px_26px_-18px_var(--accent-glow)]'
                  : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]',
              )}
            >
              {isUntimedPreset ? (
                <>
                  <InfinityIcon
                    className={cx('h-4.5 w-4.5 shrink-0', selected ? 'text-[var(--accent)]' : 'text-[var(--muted)]')}
                  />
                  <span
                    className={cx(
                      'font-mono text-[15px] font-semibold leading-none',
                      selected ? 'text-[var(--accent)]' : 'text-[var(--text)]',
                    )}
                  >
                    No timer
                  </span>
                  <span className="hidden text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--muted)] min-[380px]:inline">
                    Untimed
                  </span>
                </>
              ) : (
                <>
                  <span
                    className={cx(
                      'block font-mono text-[15px] font-semibold leading-none',
                      selected ? 'text-[var(--accent)]' : 'text-[var(--text)]',
                    )}
                  >
                    {item.minutes} + {item.incrementSeconds}
                  </span>
                  <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
                    {item.category}
                  </span>
                </>
              )}
            </button>
          )
        })}

        <button
          type="button"
          aria-pressed={selection === CUSTOM}
          onClick={chooseCustom}
          className={cx(
            'flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-dashed px-2 py-2.5 text-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.97]',
            selection === CUSTOM
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border-strong)] bg-transparent text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]',
          )}
        >
          <span className="text-[12px] font-semibold">Custom</span>
          <ChevronRightIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      {selection === CUSTOM && (
        <div className="mt-3 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/50 p-3.5">
          <NumberAdjuster
            id="custom-minutes"
            label="Minutes per side"
            hint="1–90 min"
            value={value.minutes}
            min={1}
            max={90}
            suffix="min"
            onChange={setMinutes}
          />
          <NumberAdjuster
            id="custom-increment"
            label="Increment per move"
            hint="0–60 sec"
            value={value.incrementSeconds}
            min={0}
            max={60}
            suffix="sec"
            onChange={setIncrement}
          />
        </div>
      )}
    </div>
  )
}

interface NumberAdjusterProps {
  id: string
  label: string
  hint: string
  value: number
  min: number
  max: number
  suffix: string
  onChange: (value: number) => void
}

function NumberAdjuster({ id, label, hint, value, min, max, suffix, onChange }: NumberAdjusterProps) {
  const percent = max === min ? 0 : ((value - min) / (max - min)) * 100

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <label htmlFor={id} className="block text-xs font-semibold text-[var(--text)]">
            {label}
          </label>
          <span className="text-[10px] text-[var(--muted)]">{hint}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <StepButton
            label={`Decrease ${label.toLowerCase()}`}
            disabled={value <= min}
            onClick={() => {
              clickSound()
              onChange(value - 1)
            }}
          >
            −
          </StepButton>
          <div className="flex h-9 min-w-[82px] items-center justify-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-2 font-mono text-sm font-semibold text-[var(--text)]">
            <span>{value}</span>
            <span className="text-[10px] font-normal text-[var(--muted)]">{suffix}</span>
          </div>
          <StepButton
            label={`Increase ${label.toLowerCase()}`}
            disabled={value >= max}
            onClick={() => {
              clickSound()
              onChange(value + 1)
            }}
          >
            +
          </StepButton>
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="chess-range mt-2.5 w-full cursor-pointer"
        style={{ '--range-fill': `${percent}%` } as CSSProperties}
      />
    </div>
  )
}

function StepButton({
  children,
  label,
  disabled,
  onClick,
}: {
  children: ReactNode
  label: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-base font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-35"
    >
      {children}
    </button>
  )
}

