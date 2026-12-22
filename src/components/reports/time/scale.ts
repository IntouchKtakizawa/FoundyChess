/** Four or so round steps from zero that cover `top`. */
export function axisFromZero(top: number): { max: number; ticks: number[] } {
  if (!(top > 0)) return { max: 1, ticks: [0, 1] }
  const raw = top / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= raw * 0.999)!
  const steps = Math.ceil(top / step - 1e-9)
  return { max: steps * step, ticks: Array.from({ length: steps + 1 }, (_, index) => Number((index * step).toPrecision(6))) }
}

/** "3.2 s" under a minute, "1:05" above it. */
export function formatSeconds(value: number): string {
  if (value < 59.95) return `${Number.isInteger(value) ? value : value.toFixed(1)} s`
  const whole = Math.round(value)
  const [hours, minutes, seconds] = [Math.floor(whole / 3600), Math.floor((whole % 3600) / 60), String(whole % 60).padStart(2, '0')]
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`
}

/** One decimal, because shares of the starting time per move are small. */
export const formatShare = (value: number) => `${(value * 100).toFixed(1)}%`
