import { useCallback } from 'react'
import { useStore } from '@/contexts/AccountContext'
import type { TrainingSession } from '@/types'
import { newId } from '@/utils'

export function useTrainingLog() {
  const store = useStore()
  return useCallback(
    (kind: TrainingSession['kind'], refId: string, success: boolean) => {
      const at = Date.now()
      return store.put('sessions', { id: newId('session'), updatedAt: at, kind, refId, success, at })
    },
    [store],
  )
}
