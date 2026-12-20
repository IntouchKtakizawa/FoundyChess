/** Conservative defaults for phones and low-memory laptops. */
export interface DeviceProfile {
  lowPower: boolean
  depth: number
  /** Depth for classifying moves. Lower on weak devices, so that a class arrives within seconds. */
  judgeDepth: number
  hash: number
}

export function deviceProfile(
  nav: { deviceMemory?: number; hardwareConcurrency?: number } = typeof navigator === 'undefined' ? {} : (navigator as Navigator & { deviceMemory?: number }),
): DeviceProfile {
  const lowPower = (nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4
  return lowPower ? { lowPower, depth: 14, judgeDepth: 12, hash: 16 } : { lowPower, depth: 18, judgeDepth: 14, hash: 32 }
}
