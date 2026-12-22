import type { GameTree } from '@/features/chess/tree'
import type { GameSource, Side } from '@/types'

/** A game from anywhere, parsed and ready to be stored. */
export interface RemoteGame {
  source: GameSource
  externalId?: string
  url?: string
  /** Whether the game counted for rating, when the site says so. */
  rated?: boolean
  tree: GameTree
  userSide: Side | null
}
