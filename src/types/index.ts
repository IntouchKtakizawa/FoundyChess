export type Side = 'w' | 'b'
export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*'
export type Speed = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'correspondence' | 'untimed'
export type GameSource = 'lichess' | 'chesscom' | 'pgn' | 'local' | 'computer'

/** Engine score, always from White's point of view. */
export type Score = { kind: 'cp'; cp: number } | { kind: 'mate'; moves: number; winner: Side }

export interface OpeningName {
  eco: string
  name: string
}

/** Every persisted record carries these fields so that devices can be merged. */
export interface SyncRecord {
  id: string
  updatedAt: number
  deleted?: boolean
}

export interface StoredGame extends SyncRecord {
  source: GameSource
  externalId?: string
  url?: string
  pgn: string
  white: string
  black: string
  whiteRating?: number
  blackRating?: number
  result: GameResult
  playedAt: number
  timeControl?: string
  /** Whether it counted for rating, when the site it came from said so. */
  rated?: boolean
  speed: Speed
  opening?: OpeningName
  /** Which side the account owner played. Null when nobody was identified. */
  userSide: Side | null
  plies: number
}

export type MoveClass =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'missed'
  | 'blunder'

export interface EngineLine {
  rank: number
  depth: number
  score: Score
  /** Moves in UCI notation. */
  pv: string[]
}

/** What the engine established about one played move. Shared by live analysis and reviews. */
export interface MoveJudgement {
  side: Side
  san: string
  uci: string
  fenBefore: string
  fenAfter: string
  /** Evaluation after the move, White's point of view. */
  score: Score
  bestUci: string | null
  bestSan: string | null
  /** Engine continuation from the position before the move, in SAN. */
  bestLine: string[]
  /** Engine reply to the played move, in SAN. */
  replyLine: string[]
  /** Expected score (0 to 1) lost by the mover. */
  loss: number
  /** Expected-score gap between the best and second-best move. */
  gap: number
  classification: MoveClass
  isTheory: boolean
  isSacrifice: boolean
  missedMateIn: number | null
  missedOpportunity: boolean
  // Reviews stored by method version 1 do not have the fields below.
  /** Evaluation before the move, White's point of view. */
  previousScore?: Score
  /** Centipawns lost by the mover. Null when a forced mate is involved: mates have no centipawn value. */
  cpLoss?: number | null
  /** The only legal move. */
  forced?: boolean
  /** Net pawns of material the opponent may take. */
  offered?: number
  /** Second choice of the engine, when the played move was the first. */
  secondSan?: string | null
  /** Expected score of the mover before and after the move. */
  expectedBefore?: number
  expectedAfter?: number
  /** The smaller search depth of the two positions that were compared. */
  depth?: number
}

export interface ReviewedMove extends MoveJudgement {
  ply: number
  weight: number
  accuracy: number
}

export type ReviewDepth = 'quick' | 'standard' | 'deep'

export interface StoredReview extends SyncRecord {
  gameId: string
  engine: string
  preset: ReviewDepth
  depth: number
  methodVersion: number
  whiteAccuracy: number | null
  blackAccuracy: number | null
  startScore: Score
  moves: ReviewedMove[]
  critical: number[]
}

export interface PuzzleAttempt extends SyncRecord {
  puzzleId: string
  puzzleRating: number
  themes: string[]
  solved: boolean
  usedHint: boolean
  /** Only the first attempt at a puzzle changes the puzzle level. */
  rated: boolean
  levelAfter: number
  mode: 'daily' | 'random' | 'theme' | 'retry'
  attemptedAt: number
}

export interface RepertoireLine extends SyncRecord {
  side: Side
  name: string
  eco?: string
  /** Moves in SAN from the initial position. */
  moves: string[]
  box: number
  dueAt: number
  lastDrilledAt?: number
}

export interface TrainingSession extends SyncRecord {
  kind: 'calculation' | 'endgame' | 'opening' | 'mistake'
  refId: string
  success: boolean
  at: number
}
