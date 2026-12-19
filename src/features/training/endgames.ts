import type { Side } from '@/types'

export type EndgameGroup = 'mates' | 'pawns' | 'rooks' | 'queens' | 'defence'

export const ENDGAME_GROUPS: Record<EndgameGroup, string> = {
  mates: 'Basic checkmates',
  pawns: 'Pawn endings',
  rooks: 'Rook endings',
  queens: 'Queen endings',
  defence: 'Holding a draw',
}

export interface Endgame {
  id: string
  group: EndgameGroup
  name: string
  fen: string
  /** The side the player takes. */
  side: Side
  goal: 'win' | 'draw'
  /** `queen` ends the lesson once a pawn has promoted and the new piece is safe. */
  until: 'mate' | 'queen' | 'hold'
  idea: string
}

/**
 * Every result here was checked against the Lichess/Syzygy tablebases with
 * `npm run check:endgames`. Positions are standard theory, set up from scratch.
 */
export const ENDGAMES: readonly Endgame[] = [
  { id: 'mate-queen', group: 'mates', name: 'King and queen', fen: '4k3/8/8/8/8/8/8/3QK3 w - - 0 1', side: 'w', goal: 'win', until: 'mate', idea: 'Use the queen to shrink the box around the king, then walk your own king up to support the mate. Watch for stalemate when the king reaches a corner.' },
  { id: 'mate-rook', group: 'mates', name: 'King and rook', fen: '8/8/8/4k3/8/8/8/4K2R w - - 0 1', side: 'w', goal: 'win', until: 'mate', idea: 'Cut the king off with the rook. When the kings face each other, check from the side to push it back one rank. If the rook is attacked, swing it to the far side.' },
  { id: 'mate-bishops', group: 'mates', name: 'Two bishops', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', side: 'w', goal: 'win', until: 'mate', idea: 'Keep the bishops on neighboring diagonals so they form a wall, bring the king close, and drive the enemy king into any corner.' },
  { id: 'mate-bishop-knight', group: 'mates', name: 'Bishop and knight', fen: '8/8/8/4k3/8/8/8/2B1K1N1 w - - 0 1', side: 'w', goal: 'win', until: 'mate', idea: 'Mate is only possible in a corner of the bishop’s color. First push the king to the edge, then use the knight to drive it along the edge to the right corner. You have fifty moves.' },

  { id: 'pawn-sixth', group: 'pawns', name: 'King in front of the pawn', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', side: 'w', goal: 'win', until: 'queen', idea: 'With the king on the sixth rank ahead of its pawn, the win is there whoever moves. Step to the side and let the pawn through.' },
  { id: 'pawn-key-squares', group: 'pawns', name: 'Key squares', fen: '8/8/3k4/8/8/3K4/3P4/8 w - - 0 1', side: 'w', goal: 'win', until: 'queen', idea: 'The king leads and the pawn follows. Gain the opposition, and keep a spare pawn move for the moment you need to pass the turn.' },
  { id: 'pawn-two-connected', group: 'pawns', name: 'Two connected pawns', fen: '8/8/8/3k4/8/3P4/2P5/4K3 w - - 0 1', side: 'w', goal: 'win', until: 'queen', idea: 'Connected pawns guard each other while your king walks forward. Advance only when the king is ready to help.' },
  { id: 'pawn-race', group: 'pawns', name: 'The square of the pawn', fen: '8/6p1/8/P7/8/8/1k4K1/8 w - - 0 1', side: 'w', goal: 'win', until: 'queen', idea: 'Draw a square from the pawn to its last rank. A king outside that square cannot catch it. Count before you run.' },
  { id: 'pawn-outside', group: 'pawns', name: 'The outside passed pawn', fen: '8/5k2/5p2/8/P4P2/5K2/8/8 w - - 0 1', side: 'w', goal: 'win', until: 'queen', idea: 'The far pawn is a decoy. While the enemy king deals with it, your king collects the pawn on the other side.' },
  { id: 'pawn-breakthrough', group: 'pawns', name: 'The breakthrough', fen: '7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1', side: 'w', goal: 'win', until: 'queen', idea: 'Three pawns face three, and yours are closer to promotion. Sacrifice two of them to clear the way for the third.' },

  { id: 'rook-lucena', group: 'rooks', name: 'The Lucena position', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', side: 'w', goal: 'win', until: 'queen', idea: 'Your king is stuck in front of its pawn. Drive the enemy king one file further away, then bring the rook to the fourth rank to build a bridge against checks.' },
  { id: 'rook-against-pawn', group: 'rooks', name: 'Rook against pawn', fen: '8/8/8/8/8/2kp4/8/3R2K1 w - - 0 1', side: 'w', goal: 'win', until: 'mate', idea: 'A rook alone cannot beat a supported pawn. Bring the king over at once, then win the pawn and mate.' },
  { id: 'queen-center-pawn', group: 'queens', name: 'Queen against a center pawn', fen: 'Q7/8/8/8/8/3k4/3p4/6K1 w - - 0 1', side: 'w', goal: 'win', until: 'mate', idea: 'Zigzag closer with checks and pins until the enemy king must step in front of its pawn. That gives your king one free move. Repeat.' },
  { id: 'queen-rook-pawn', group: 'queens', name: 'Queen against a rook pawn', fen: 'Q7/8/8/8/8/1k6/p7/6K1 w - - 0 1', side: 'w', goal: 'win', until: 'mate', idea: 'A rook pawn on its last step usually holds by stalemate. Here one precise queen move stops it from promoting.' },
  { id: 'queen-against-rook', group: 'queens', name: 'Queen against rook', fen: '8/8/8/4k3/8/8/1r6/3QK3 w - - 0 1', side: 'w', goal: 'win', until: 'mate', idea: 'Bring your king close, push the defender to the edge, and look for a fork or a position where any move loses the rook. This one is hard.' },

  { id: 'hold-opposition', group: 'defence', name: 'Hold with the opposition', fen: '4k3/8/8/4K3/4P3/8/8/8 b - - 0 1', side: 'b', goal: 'draw', until: 'hold', idea: 'Stay in front of the pawn and meet the enemy king face to face. When you must retreat, go straight back.' },
  { id: 'hold-rook-pawn', group: 'defence', name: 'Stop a rook pawn', fen: '8/8/8/8/1k6/8/P7/1K6 b - - 0 1', side: 'b', goal: 'draw', until: 'hold', idea: 'Against a pawn on the edge, reaching the corner in front of it is enough. If the enemy king blocks itself in, that is a draw as well.' },
  { id: 'hold-wrong-bishop', group: 'defence', name: 'The wrong bishop', fen: '7k/8/8/5K1P/8/8/4B3/8 b - - 0 1', side: 'b', goal: 'draw', until: 'hold', idea: 'The bishop cannot control the corner where the pawn promotes. Keep your king there and nothing can move it out.' },
  { id: 'hold-reti', group: 'defence', name: 'Réti’s idea', fen: '7K/8/k1P5/7p/8/8/8/8 w - - 0 1', side: 'w', goal: 'draw', until: 'hold', idea: 'You cannot catch the pawn by running straight at it, and you cannot save your own pawn directly. Move along the diagonal and do both at once.' },
  { id: 'hold-philidor', group: 'defence', name: 'The Philidor position', fen: '3k4/7R/r7/3KP3/8/8/8/8 b - - 0 1', side: 'b', goal: 'draw', until: 'hold', idea: 'Keep your rook on the sixth rank so that the enemy king cannot advance. Once the pawn steps onto that rank, drop your rook to the far end and check from behind.' },
  { id: 'hold-bishop-pawn', group: 'defence', name: 'Bishop pawn against queen', fen: '8/2P5/1K6/8/8/8/8/k5q1 w - - 0 1', side: 'w', goal: 'draw', until: 'hold', idea: 'A bishop pawn one step from promotion can hold against a queen. Head for the corner, where taking the pawn would be stalemate.' },
]

/** Own moves to survive before a held draw counts as a success. */
export const HOLD_MOVES = 12

export const endgameById = (id: string | null) => ENDGAMES.find((item) => item.id === id) ?? null
