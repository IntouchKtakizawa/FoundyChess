import type { GameTree } from '@/features/chess/tree'
import type { GameSource, Side } from '@/types'

/** A game from anywhere, parsed and ready to be stored. */
export interface RemoteGame {
  source: GameSource
  externalId?: string
  url?: string
  tree: GameTree
  userSide: Side | null
}
