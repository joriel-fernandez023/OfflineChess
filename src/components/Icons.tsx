import type { ReactNode, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

function Svg({ children, className, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className ?? 'h-5 w-5'}
      {...props}
    >
      {children}
    </svg>
  )
}

export function PlayIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M7.4 4.8a1 1 0 0 1 1.52-.85l10.1 6.2a1.2 1.2 0 0 1 0 2.05l-10.1 6.2a1 1 0 0 1-1.52-.86V4.8Z" />
    </svg>
  )
}

export function SettingsIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2.2" />
      <circle cx="9" cy="17" r="2.2" />
      <path d="M4 12h2M10 12h10" />
      <circle cx="8" cy="12" r="2" />
    </Svg>
  )
}

export function ExitIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10 4H6.8A1.8 1.8 0 0 0 5 5.8v12.4A1.8 1.8 0 0 0 6.8 20H10" />
      <path d="M14.5 8.5 18 12l-3.5 3.5M18 12H9" />
    </Svg>
  )
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </Svg>
  )
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m9 5 7 7-7 7" />
    </Svg>
  )
}

export function CloseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m6 6 12 12M18 6 6 18" />
    </Svg>
  )
}

export function CpuIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="6" y="6" width="12" height="12" rx="2.2" />
      <rect x="9.4" y="9.4" width="5.2" height="5.2" rx="1" />
      <path d="M9 2.8v2.4M15 2.8v2.4M9 18.8v2.4M15 18.8v2.4M2.8 9h2.4M2.8 15h2.4M18.8 9h2.4M18.8 15h2.4" />
    </Svg>
  )
}

export function UserIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.8 20.2a7.2 7.2 0 0 1 14.4 0" />
    </Svg>
  )
}

export function UsersIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M2.8 19.5a6.2 6.2 0 0 1 12.4 0" />
      <path d="M16 5.7a3.2 3.2 0 0 1 0 6.1M17.4 14.2a5.4 5.4 0 0 1 3.8 5.3" />
    </Svg>
  )
}

export function SwordsIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 4h3.5l10 10M4 4v3.5M20 4h-3.5l-3 3" />
      <path d="m14.2 14.2 3.2 3.2M17.4 17.4 20 20M20 17.4 17.4 20" />
      <path d="m4.8 15.2 4 4M6.8 13.2l4 4" />
    </Svg>
  )
}

export function ClockIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.6V12l3 1.8" />
    </Svg>
  )
}

export function InfinityIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 12c-1.8-2.9-4.9-4.6-7.1-2.6a3.7 3.7 0 0 0 0 5.2c2.2 2 5.3.3 7.1-2.6Zm0 0c1.8 2.9 4.9 4.6 7.1 2.6a3.7 3.7 0 0 0 0-5.2c-2.2-2-5.3-.3-7.1 2.6Z" />
    </Svg>
  )
}

export function VolumeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 9.6v4.8h3.4l4.1 3.4V6.2L7.4 9.6H4Z" />
      <path d="M15 9a4.2 4.2 0 0 1 0 6M17.7 6.4a7.8 7.8 0 0 1 0 11.2" />
    </Svg>
  )
}

export function VolumeOffIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 9.6v4.8h3.4l4.1 3.4V6.2L7.4 9.6H4Z" />
      <path d="m15.5 9.5 5 5M20.5 9.5l-5 5" />
    </Svg>
  )
}

export function PaletteIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.4a8.6 8.6 0 0 0 0 17.2c1.3 0 2.2-.9 2.2-2 0-.6-.2-1-.5-1.5-.3-.4-.4-.8-.4-1.2 0-1 .8-1.8 1.9-1.8h1.6a3.8 3.8 0 0 0 3.8-3.8c0-3.8-3.8-6.9-8.6-6.9Z" />
      <circle cx="7.8" cy="11.2" r="1" fill="currentColor" stroke="none" />
      <circle cx="10.4" cy="7.4" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="7.7" r="1" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function RotateIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" />
      <path d="M4 4.5V9h4.5" />
    </Svg>
  )
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m15 5-7 7 7 7" />
    </Svg>
  )
}

export function SkipBackIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M19 5v14M15 12 6 5v14l9-7Z" />
    </Svg>
  )
}

export function SkipForwardIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 5v14M9 12l9-7v14l-9-7Z" />
    </Svg>
  )
}

export function DownloadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 4v11M8 11.5l4 4 4-4M5 19.5h14" />
    </Svg>
  )
}

export function RefreshIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4.5V10H14" />
    </Svg>
  )
}

export function FullscreenIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8.5 4.5h-4v4M15.5 4.5h4v4M19.5 15.5v4h-4M8.5 19.5h-4v-4" />
    </Svg>
  )
}

export function ExitFullscreenIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 8.5h4v-4M19.5 8.5h-4v-4M19.5 15.5h-4v4M4.5 15.5h4v4" />
    </Svg>
  )
}

export function AnalysisIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 20h16M4 20V4" />
      <path d="m7 15 4-4 3 2 4-6" />
      <circle cx="18" cy="7" r="1" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function FlagIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 21V4M6 4.5h10.2l-2 3.8 2 3.7H6" />
    </Svg>
  )
}

export function GridIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M12 4v16M4 12h16M8 4v16M16 4v16M4 8h16M4 16h16" strokeWidth={1.1} />
    </Svg>
  )
}

export function SparkIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5c.5 4.9 3.1 7.5 8 8-4.9.5-7.5 3.1-8 8-.5-4.9-3.1-7.5-8-8 4.9-.5 7.5-3.1 8-8Z" />
    </Svg>
  )
}

export function AlertIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.8 21 19.5H3L12 3.8Z" />
      <path d="M12 9.5v4.4M12 16.7v.1" />
    </Svg>
  )
}

export function CheckIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m5 12.5 4.3 4.3L19 6.8" />
    </Svg>
  )
}

export function CrownIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m3.8 8 4.3 4L12 5l3.9 7 4.3-4-1.8 10.2H5.6L3.8 8Z" />
      <path d="M6 20.5h12" />
    </Svg>
  )
}
