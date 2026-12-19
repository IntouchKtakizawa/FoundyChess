export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="shrink-0">
      <path fill="currentColor" d="M7 4.500h4.600v3.300h2.200V4.500h4.400v3.300h2.200V4.500H25v7.200l-2.800 2.300V21H9.800v-7L7 11.700z" />
      <path fill="var(--accent)" d="M6 23.200h20v4.300H6z" />
    </svg>
  )
}

export function Wordmark() {
  return (
    <span className="leading-none">
      <span className="display block text-[1.05rem]">FoundyChess</span>
      <span className="mt-1 block text-[0.6875rem] text-muted">by DevFoundy</span>
    </span>
  )
}
