/** Conservative defaults for phones and low-memory laptops. */
export interface DeviceProfile {
  lowPower: boolean
  depth: number
  hash: number
}

export function deviceProfile(
  nav: { deviceMemory?: number; hardwareConcurrency?: number } = typeof navigator === 'undefined' ? {} : (navigator as Navigator & { deviceMemory?: number }),
): DeviceProfile {
  const lowPower = (nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4
  return lowPower ? { lowPower, depth: 14, hash: 16 } : { lowPower, depth: 18, hash: 32 }
}
