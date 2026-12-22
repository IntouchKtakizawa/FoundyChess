import type { ReviewDepth } from '@/types'

export const REVIEW_PRESETS: Record<ReviewDepth, { label: string; depth: number; hint: string }> = {
  quick: { label: 'Quick', depth: 10, hint: 'Depth 10. Finds clear mistakes.' },
  standard: { label: 'Standard', depth: 13, hint: 'Depth 13. A good balance.' },
  deep: { label: 'Deep', depth: 16, hint: 'Depth 16. Slower, most reliable.' },
}
