/**
 * Short synthesized board sounds, so no audio files are shipped. Browsers only let audio start
 * after the user has interacted with the page; until then this stays silent.
 */
export type BoardSound = 'move' | 'capture' | 'check'

/** Pitch in hertz, length in seconds and loudness of each sound. */
const TONES: Record<BoardSound, { pitch: number; length: number; gain: number }> = {
  move: { pitch: 190, length: 0.07, gain: 0.16 },
  capture: { pitch: 130, length: 0.11, gain: 0.24 },
  check: { pitch: 520, length: 0.14, gain: 0.12 },
}

let context: AudioContext | null = null

export function playSound(kind: BoardSound): void {
  if (typeof AudioContext === 'undefined' || !navigator.userActivation?.hasBeenActive) return
  context ??= new AudioContext()
  void context.resume()
  const { pitch, length, gain } = TONES[kind]
  const start = context.currentTime
  const tone = context.createOscillator()
  const volume = context.createGain()
  tone.type = 'triangle'
  tone.frequency.setValueAtTime(pitch, start)
  tone.frequency.exponentialRampToValueAtTime(pitch / 2, start + length)
  volume.gain.setValueAtTime(gain, start)
  volume.gain.exponentialRampToValueAtTime(0.001, start + length)
  tone.connect(volume).connect(context.destination)
  tone.start(start)
  tone.stop(start + length)
}
