/**
 * Every number that decides how a move is judged. docs/ANALYSIS.md explains them.
 *
 * "Expected score" runs from 0 (certain loss) to 1 (certain win) for the player who moved.
 * Functions that judge moves take a config, so other values can be tried without code changes.
 * Raise METHOD_VERSION in method.ts when a change here alters existing results.
 */
export interface AnalysisConfig {
  /** Largest loss of expected score for each ordinary class. More than `mistake` is a blunder. */
  loss: { best: number; excellent: number; good: number; inaccuracy: number; mistake: number }
  book: {
    /** Named openings that lose more than this are judged like any other move. */
    maxLoss: number
  }
  great: {
    /** The second-best move must be this much worse. */
    minGap: number
    /** The engine needed at least this depth to settle on the move. */
    minSettledDepth: number
    /** Nothing is great in a position that is lost anyway. */
    minExpected: number
    /** With a second move this good, the choice did not matter. */
    maxSecond: number
    minLegalMoves: number
    /** Winning this much material outright, or making a queen, is not hard to see. */
    obviousGain: number
    /** The search after the move may come out worse than the one before it by this much. */
    maxDoubt: number
  }
  brilliant: {
    /** Net pawns of material that the opponent may take. */
    minOffered: number
    /** Hard to find: settled at this depth or later, or better than the second move by `minGap`. */
    minSettledDepth: number
    minGap: number
    /** Never below `seenDepth`, even with a large gap. */
    seenDepth: number
    minExpected: number
    /** With a second move this good, the sacrifice was a choice of style in a won game. */
    maxSecond: number
    /** Always required: with an equally good second move the sacrifice was not needed. */
    minNeed: number
    /** The search after the move may come out worse than the one before it by this much. */
    maxDoubt: number
    minLegalMoves: number
  }
  missed: {
    /** The opponent's last move must have given away at least this much. */
    opponentLoss: number
    minLoss: number
    /** A move that also spoils the position is a mistake or a blunder, not a missed chance. */
    minExpectedAfter: number
    /** Forced mates up to this length count as chances. */
    mateWithin: number
  }
  mate: {
    /** Extra moves that still count as excellent when a forced mate is kept. */
    excellentDelay: number
  }
  live: {
    /** First evaluation that may move the bar. */
    stableDepth: number
    /** Both positions around a move are searched to this depth before it is classified. */
    judgeDepth: number
    /** A search stopped by the time limit below this depth does not classify a move. */
    minJudgeDepth: number
    /** Lines searched even when fewer are displayed. Needed to compare alternatives. */
    minLines: number
    /** While a search deepens, the bar moves at most this often. */
    barIntervalMs: number
    /** Positions kept in memory. */
    cacheSize: number
  }
}

export const ANALYSIS_CONFIG: AnalysisConfig = {
  loss: { best: 0.005, excellent: 0.02, good: 0.05, inaccuracy: 0.1, mistake: 0.2 },
  book: { maxLoss: 0.1 },
  great: { minGap: 0.1, minSettledDepth: 3, minExpected: 0.1, maxSecond: 0.9, minLegalMoves: 3, obviousGain: 2, maxDoubt: 0.1 },
  brilliant: { minOffered: 2, minSettledDepth: 7, minGap: 0.1, seenDepth: 3, minExpected: 0.5, maxSecond: 0.9, minNeed: 0.03, maxDoubt: 0.1, minLegalMoves: 3 },
  missed: { opponentLoss: 0.1, minLoss: 0.1, minExpectedAfter: 0.4, mateWithin: 3 },
  mate: { excellentDelay: 3 },
  live: { stableDepth: 10, judgeDepth: 14, minJudgeDepth: 8, minLines: 2, barIntervalMs: 1500, cacheSize: 600 },
}
