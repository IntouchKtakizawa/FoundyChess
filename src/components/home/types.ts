import type { LucideIcon } from 'lucide-react'
import type { Hue } from '@/components/ui'

/** One thing worth doing next, with a rough time estimate that comes from how much is waiting. */
export interface Step {
  id: string
  to: string
  title: string
  note: string
  /** Rough estimate, left out where the time depends on the device. */
  minutes?: number
  icon: LucideIcon
  hue: Hue
}
