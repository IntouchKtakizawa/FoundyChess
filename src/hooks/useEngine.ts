import { useSyncExternalStore } from 'react'
import { engine } from '@/features/engine/service'

export const useEnginePhase = () => useSyncExternalStore(engine.subscribe, engine.getPhase)
