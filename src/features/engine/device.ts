/** Conservative defaults for phones and low-memory laptops. */
export interface DeviceProfile {
  lowPower: boolean
  depth: number
  /** Depth for classifying moves. Lower on weak devices, so that a class arrives within seconds. */
  judgeDepth: number
  hash: number
  /** Engines that may work on one review together. More only make it faster, never different. */
  reviewWorkers: number
}

const MAX_REVIEW_WORKERS = 4

interface DeviceHints {
  deviceMemory?: number
  hardwareConcurrency?: number
  maxTouchPoints?: number
  userAgent?: string
  userAgentData?: { mobile?: boolean }
}

export function deviceProfile(nav: DeviceHints = typeof navigator === 'undefined' ? {} : (navigator as DeviceHints)): DeviceProfile {
  const cores = nav.hardwareConcurrency ?? 8
  const memory = nav.deviceMemory ?? 8
  const lowPower = memory <= 4 || cores <= 4
  // Half of the cores stay free for the page, the live engine and everything else that runs.
  const reviewWorkers = isHandheld(nav) || memory <= 2 ? 1 : Math.min(MAX_REVIEW_WORKERS, memory <= 4 ? 2 : MAX_REVIEW_WORKERS, Math.max(1, Math.floor(cores / 2)))
  return lowPower ? { lowPower, depth: 14, judgeDepth: 12, hash: 16, reviewWorkers } : { lowPower, depth: 18, judgeDepth: 14, hash: 32, reviewWorkers }
}

/** Phones and tablets. Safari and Firefox do not report memory, and an iPad calls itself a Mac. */
function isHandheld({ userAgent = '', userAgentData, maxTouchPoints = 0 }: DeviceHints): boolean {
  return Boolean(userAgentData?.mobile) || /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
}
