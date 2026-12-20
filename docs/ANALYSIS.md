# How FoundyChess reviews a game

This is FoundyChess's own method. It is not the method of Chess.com, Lichess or any other site, and its numbers cannot be compared with theirs. The code is in [`method.ts`](../src/features/analysis/method.ts) and [`review.ts`](../src/features/analysis/review.ts). Results carry a `METHOD_VERSION`, which must be raised when a change would alter existing results.

## 1. Search

Every position of the main line is searched by Stockfish to a fixed depth with two lines (MultiPV 2):

| Review | Depth |
| --- | --- |
| Quick | 10 |
| Standard | 13 |
| Deep | 16 |

A fixed depth, and not a fixed time, makes the result the same on a fast and a slow device. The hash is cleared before a review for the same reason.

## 2. Expected score

Centipawns are a poor measure of damage: losing one pawn matters in an equal position and hardly matters when a queen ahead. Each evaluation is therefore turned into an expected score between 0 (loss) and 1 (win):

```
expected = 1 / (1 + exp(-0.0035 × centipawns))
```

One pawn is worth 0.59, three pawns 0.74. A forced mate is worth 1 or 0. The constant is a modeling choice, not a measured win rate.

## 3. Loss

`loss = expected score before the move − expected score after it`, from the side of the player who moved, never below zero, and zero when the move is the engine's first choice.

## 4. Classes

| Class | Rule |
| --- | --- |
| Best | Loss up to 0.005 |
| Excellent | Loss up to 0.02 |
| Good | Loss up to 0.05 |
| Inaccuracy | Loss up to 0.10 |
| Mistake | Loss up to 0.20 |
| Blunder | Loss above 0.20 |

Two classes reward moves that are hard to find. Neither is given when there was only one legal move or when the move simply recaptures.

- **Great**: the engine's choice, at least 0.10 better than the second-best move, not visible at once (the engine settled on it at depth 3 or later), in a position that was not already lost (expected score above 0.10).
- **Brilliant**: the engine's choice, gives up at least two pawns of material that the opponent can take, hard to find (settled at depth 7 or later, or at least 0.10 better than the second-best move), leaves the player at 0.50 or better, and was needed (the second-best move was worth less than 0.90).

Missing a forced mate in three or fewer counts as at least an inaccuracy, even if the position stays winning.

## 5. Accuracy, 0 to 100

Each move scores `100 × exp(-4 × loss)`: no loss gives 100, a loss of 0.05 gives 82, 0.10 gives 67, 0.25 gives 37.

Game accuracy is the weighted mean of these values, with

```
weight = 0.25 + 0.75 × 4e(1 − e) + 2 × min(gap, 0.5)
```

`e` is the expected score before the move and `gap` is the distance to the second-best move. Decisions in balanced positions, and decisions where the alternatives were worse, count more than moves in a decided game. The same game, depth and engine always give the same number.

## Limits

- A deeper search can change a judgment, above all for sacrifices and closed positions.
- Accuracy describes one game. It is not a rating and does not estimate one.
- Threefold repetition and the fifty-move rule count as a draw only when the game ended there. If the players went on, the position is judged like any other.
- Opening moves found in the opening book are marked as theory, but still judged by the engine.

## How classes are presented

`src/features/analysis/display.ts` maps each stored move to what the screen shows.
It does not change review results, accuracy or `METHOD_VERSION`.

- **Book**: an opening-theory move (`isTheory`) that is not brilliant, great or an error.
- **Missed Opportunity**: `missedOpportunity` on an inaccuracy or mistake. A missed blunder stays a blunder.

Statistics and mistake training keep using the stored classes.
