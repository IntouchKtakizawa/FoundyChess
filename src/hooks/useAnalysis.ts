import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { PositionCache } from '@/features/analysis/cache'
import { ANALYSIS_CONFIG } from '@/features/analysis/config'
import { AnalysisSession, type AnalysisOptions, type AnalysisState, type AnalysisTarget } from '@/features/analysis/session'
import { engine } from '@/features/engine/service'

/** Kept while the app is open, so leaving the page does not throw results away. */
const cache = new PositionCache(ANALYSIS_CONFIG.live.cacheSize)

/** Connects one board to the shared analysis state. See `AnalysisState` for what it offers. */
export function useAnalysis(target: AnalysisTarget, options: AnalysisOptions): AnalysisState & { session: AnalysisSession } {
  const [session] = useState(() => new AnalysisSession((request, onUpdate, signal) => engine.search(request, onUpdate, signal), { cache }))
  const state = useSyncExternalStore(session.subscribe, session.getState)
  const { path, game, review, known, inBook } = target
  const { enabled, depth, seconds, lines, hash, judgeDepth } = options
  useEffect(() => {
    session.update({ path, game, review, known, inBook }, { enabled, depth, seconds, lines, hash, judgeDepth })
  }, [session, path, game, review, known, inBook, enabled, depth, seconds, lines, hash, judgeDepth])
  useEffect(() => () => session.stop(), [session])
  return useMemo(() => ({ ...state, session }), [session, state])
}
