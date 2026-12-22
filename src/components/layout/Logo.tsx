export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="shrink-0">
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <path fill="var(--on-accent)" d="M7 6h4.5v3H14V6h4v3h2.5V6H25v6l-3 2.5.8 6.5H9.2l.8-6.5L7 12Zm1 17h16l1 3H7Z" />
    </svg>
  )
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="leading-none">
      <span className="block text-[1.12rem] font-bold tracking-[-0.04em]">FoundyChess</span>
      {!compact && <span className="mt-1 block text-[0.6875rem] text-muted">by DevFoundy</span>}
    </span>
  )
}
