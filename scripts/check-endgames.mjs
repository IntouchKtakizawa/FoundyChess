// Confirms every curated endgame against the public tablebase. Run after editing the list.
import { ENDGAMES } from '../src/features/training/endgames.ts'

let wrong = 0
for (const item of ENDGAMES) {
  const response = await fetch(`https://tablebase.lichess.org/standard?fen=${encodeURIComponent(item.fen)}`)
  const { category } = await response.json()
  const expected = item.goal === 'draw' ? ['draw'] : ['win', 'maybe-win', 'syzygy-win']
  const mover = item.fen.split(' ')[1]
  const ok = mover === item.side && expected.includes(category)
  if (!ok) wrong += 1
  console.log(`${ok ? 'ok   ' : 'WRONG'} ${item.id}: ${category}`)
  await new Promise((resolve) => setTimeout(resolve, 150))
}
process.exit(wrong ? 1 : 0)
