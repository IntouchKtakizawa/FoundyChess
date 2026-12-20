/** Original Shiba Inu head drawn for FoundyChess. */
export function ShibaHead({ wink = false }: { wink?: boolean }) {
  return (
    <svg viewBox="0 0 48 46" aria-hidden className="size-full">
      <path d="M6 22L5 3l14 9zM42 22l1-19-14 9z" fill="#d98a35" stroke="#5a3310" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M9 17L8 8l7 5zM39 17l1-9-7 5z" fill="#f6d7ae" />
      <path d="M24 9C11 9 5 19 5 27c0 10 9 17 19 17s19-7 19-17c0-8-6-18-19-18z" fill="#e8a04a" stroke="#5a3310" strokeWidth="1.6" />
      <path d="M7 29c4-1 8-5 11-5 3 0 3 3 6 3s3-3 6-3c3 0 7 4 11 5-1 8-8 14-17 14S8 37 7 29z" fill="#fbe8cc" />
      <ellipse cx="15.5" cy="19" rx="2.6" ry="1.6" fill="#fbe8cc" />
      <ellipse cx="32.5" cy="19" rx="2.6" ry="1.6" fill="#fbe8cc" />
      <circle cx="16" cy="25" r="2.4" fill="#2a1807" />
      {wink ? <path d="M29 25q3-3 6 0" fill="none" stroke="#2a1807" strokeWidth="1.8" strokeLinecap="round" /> : <circle cx="32" cy="25" r="2.4" fill="#2a1807" />}
      <path d="M20.5 31.5c0-2 7-2 7 0 0 1.6-2.4 3.2-3.5 3.2s-3.500-1.6-3.500-3.2z" fill="#2a1807" />
      <path d="M24 34.5v2.5m-5 .5q2.500 2 5-.5 2.500 2.500 5 .5" fill="none" stroke="#2a1807" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}
