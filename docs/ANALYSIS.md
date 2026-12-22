# How FoundyChess judges moves

This is FoundyChess's own method. It is not the method of Chess.com, Lichess or any other site, and its numbers cannot be compared with theirs. Live analysis and the game review use the same code: [`judge.ts`](../src/features/analysis/judge.ts) collects the facts of a move and [`method.ts`](../src/features/analysis/method.ts) turns them into a class. Every threshold is in [`config.ts`](../src/features/analysis/config.ts). Reviews carry a `METHOD_VERSION`, which must be raised when a change would alter existing results. This page describes version 3; the changes are listed at the end.

## 1. Search

A review searches every position of the main line with Stockfish to a fixed depth with two lines (MultiPV 2):

| Review | Depth |
| --- | --- |
| Quick | 10 |
| Standard | 13 |
| Deep | 16 |

A fixed depth, and not a fixed time, makes the result the same on a fast and a slow device. Live analysis is described in section 6.

Every position is searched with an empty hash table and one thread. The result then depends on the position and the depth alone, and not on which engine searched it or what that engine did before. It also keeps "hard to find" honest: brilliant and great ask how late the engine settled on a move, and a table filled by the position before would let it settle at once. It costs more work than keeping the table: 18% more searched positions at depth 13 and 37% more at depth 10, measured on two games. In return, it allows several engines to share one review: each takes the next position that is left. One engine and four engines give the same review to the last digit, which `tests/integration/review.test.ts` checks with the real Stockfish. The number of engines comes from [`device.ts`](../src/features/engine/device.ts): half of the processor cores, at most four, at most two with 4 GB of memory, and one on phones and tablets.

These engines are separate from the live one. They start with a review and are shut down after it. If one fails, its position is searched again once on a new engine. After a second failure the review ends with an error, and an engine that says nothing for three minutes counts as failed.

When a position has been repeated, Stockfish also gets the moves that led to it, because a third repetition is a draw that the position alone does not show.

## 2. Expected score

Centipawns are a poor measure of damage: losing one pawn matters in an equal position and hardly matters when a queen ahead. Each evaluation is therefore turned into an expected score between 0 (loss) and 1 (win):

```
expected = 1 / (1 + exp(-0.0035 × centipawns))
```

One pawn is worth 0.59, three pawns 0.74. A forced mate is worth 1 or 0. The constant is a modeling choice, not a measured win rate.

## 3. Loss

`loss = expected score before the move − expected score after it`, from the side of the player who moved, never below zero, and zero when the move is the engine's first choice.

The centipawn loss is stored as well. It is empty when either side of the comparison is a forced mate, because a mate has no centipawn value.

## 4. Classes

The first rule that applies decides:

1. **Book**: every position of the game so far is a named opening position, and the move loses at most 0.10. Book says nothing about the quality of a move beyond that. A named opening that loses more is judged like any other move.
2. **Brilliant**: all of these hold.
   - It is the engine's choice, at least three moves were legal, and it is not a recapture.
   - It offers at least two pawns of material, net, that the opponent can take. Pieces left hanging elsewhere count. Three things do not: material that every legal move would have lost; a piece whose capture lets the player take at least as much on another square at once, because that is a trade; and more than a pawn for a pawn that promotes and is taken.
   - It was hard to find: the engine settled on it at depth 7 or later, or at depth 3 or later with a second-best move at least 0.10 worse.
   - The player stands at 0.50 or better afterwards.
   - It was needed: the second-best move was at least 0.03 worse, and worth less than 0.90.
   - The search of the position after the move confirms it: it comes out at most 0.10 worse than the search before the move.
3. **Great**: the engine's choice, at least 0.10 better than the second-best move (which was worth less than 0.90), settled at depth 3 or later, with at least three legal moves, in a position that was not lost (above 0.10), and confirmed by the search after it like a brilliant move. A recapture, winning two or more pawns of material outright, or simply making a queen is never great. Promoting to another piece can be.
4. **Forced mates**, see below.
5. **Missed Opportunity**: the opponent's last move gave away at least 0.10, this move gave away at least 0.10 of it again, and the player is still at 0.40 or better. If the player stands worse than that, the move is a mistake or a blunder.
6. The size of the loss:

| Class | Rule |
| --- | --- |
| Best | Loss up to 0.005 |
| Excellent | Loss up to 0.02 |
| Good | Loss up to 0.05 |
| Inaccuracy | Loss up to 0.10 |
| Mistake | Loss up to 0.20 |
| Blunder | Loss above 0.20 |

A sacrifice alone, or the engine's first choice alone, is therefore never brilliant. An only legal move is at most best.

### Forced mates

Expected score is 1 for every mate, so mates are compared by who mates and how fast.

- Checkmate is always best.
- Keeping a forced mate is best when it is the fastest, excellent when it takes up to three moves longer, and good otherwise.
- Letting go of a mate in three or fewer is a missed opportunity if the player is still at 0.40 or better. A longer mate is judged by the loss.
- Allowing a forced mate is at least an inaccuracy, and a mistake or a blunder when the loss says so.
- When the mate against the player cannot be avoided, delaying it as long as possible is best. Anything shorter is good, because nothing was at stake.

## 5. Accuracy, 0 to 100

Each move scores `100 × exp(-4 × loss)`: no loss gives 100, a loss of 0.05 gives 82, 0.10 gives 67, 0.25 gives 37.

Game accuracy is the weighted mean of these values, with

```
weight = 0.25 + 0.75 × 4e(1 − e) + 2 × min(gap, 0.5)
```

`e` is the expected score before the move and `gap` is the distance to the second-best move. Decisions in balanced positions, and decisions where the alternatives were worse, count more than moves in a decided game. The same game, depth and engine always give the same number.

## 6. Live analysis

[`session.ts`](../src/features/analysis/session.ts) holds one `AnalysisState` for the board. The evaluation bar, the badge, the move list, the arrow and the commentary all read it, so they cannot disagree. It contains the position id, status, previous and current evaluation, best move, continuation, depth, and the judgement of the last move with its class, centipawn loss and expected-score loss.

A position is identified by its pieces, side to move, castling and en passant rights, the fifty-move counter, and the positions that were repeated on the way. Results are cached under that identity, so returning to a position is instant.

After a move has been committed to the board, and never while a piece is being dragged:

1. The new position is searched to depth 14 (12 on weak devices) with cleared hash, then the position before it if it is not known yet.
2. The move is classified from these two results, which have the same depth.
3. Both positions are searched to the depth set by the user. The class is then checked once more with the deeper results and can change at this point.

The evaluation bar always shows White's share. It keeps the last reliable evaluation, dimmed, until the new position has been searched to depth 10. While the search goes on it moves at most every 1.5 seconds, and only for a deeper result. Only a forced mate fills the bar.

Moving on cancels the search. Every result is checked against the position it was asked for, so a late answer can reach the cache but never the wrong position on screen.

With a time limit per position, a search can end before depth 8. The move is then not classified, and the page says so.

### Reviewing many games

[`queue.ts`](../src/features/analysis/queue.ts) reviews the games shown in the library one after the other, newest first, while the user does something else. It uses the same code, engines and settings as a review started by hand, so the results are the same.

- Only one review runs at a time. One started by hand goes first. The queue keeps what it has evaluated and goes on afterwards.
- Each review is saved as soon as it is finished. Closing the page loses the game in work and no more.
- A game whose moves are edited meanwhile is reviewed again from the start, and saving other moves on the board removes the review of the old ones.
- Left out are games without a result, games without moves, and games that have a review of the same or greater depth made with the current method. A review made with an older method is renewed, but never by a less deep one.
- A game that fails is noted with the reason, and the queue goes on. After three engine failures in a row it pauses.
- The time left is the time per position measured in this run, multiplied by the positions left. Pauses and waiting are not counted, and nothing is stated before 20 positions have been timed.

## 7. Commentary

[`commentary.ts`](../src/features/analysis/commentary.ts) explains each judged move with fixed rules: why it got its class, what it does on the board, material won, lost or offered, the opponent's best reply, the better move, and how the position changed. It only states what the engine reported or what [`boardFacts.ts`](../src/features/analysis/boardFacts.ts) verified by generating legal moves. It uses no language model.

## 8. The game report

[`summary.ts`](../src/features/analysis/summary.ts) works these out from a stored review each time it is shown. Nothing new is saved and no class or accuracy changes, so reviews made earlier get them too. A value the game is too short to support is shown as a dash or as unavailable, never as a number. A "choice" below means a move with more than one legal alternative.

| Measure | How it is worked out | Needs |
| --- | --- | --- |
| Accuracy | Section 5, over all moves of a side. | One choice |
| Phase accuracy | The same weighted mean, over the moves of one phase. **Endgame**: neither side has more than 13 points of pieces besides king and pawns. **Opening**: otherwise the first 12 moves of each side (24 half-moves, counted from the game’s real move number, so a set-up position at move 30 is never an opening). **Middlegame**: the rest. Reports and Training use the same split. | 3 choices in the phase |
| Consistency | `100 − standard deviation` of the accuracy of each choice, unweighted, rounded, within 0 to 100. It says how even the play was, not how good: steadily poor play also scores high. | 8 choices |
| Class distribution | Number of moves in each class per side. | |
| Critical moments | Up to six moves, in game order: inaccuracies and worse by their loss, brilliant and great moves by `0.6 × gap + 0.05`, keeping those of 0.08 or more. Stored with the review. | |
| Largest swings | The five biggest changes of White's expected score from one position to the next, of 0.10 or more, either way. Each position is searched on its own, so a swing can fall on a best move when the search saw further one move later. | |
| Missed opportunities | Moves marked as a missed chance, moves that let a mate in three or fewer go, and inaccuracies or worse that let a longer mate go. The eight costliest, in game order. A sound move that skips a long mate is not listed. | |
| Strongest moves | Up to five: brilliant, then great, then best moves whose second choice was 0.05 to 0.10 worse. Forced moves and recaptures do not count, and a best move with a larger gap was refused Great as obvious, so it is left out. | |
| Opening | The name from the opening book for the whole main line, the number of half-moves that stayed in named theory, the first move outside it, and the evaluation after the last move of the opening phase. | |

### What to work on

Up to three items per side, only for the side you played when the game says which. Each needs a move that shows it, in this order:

1. A missed forced mate that counts as a missed opportunity (see the table above).
2. An inaccuracy or worse allowed a forced mate.
3. Inaccuracies or worse left two or more pawns of material to be taken. Reviews made with method 1 did not store this, so they never get this item.
4. A missed opportunity other than a missed mate.
5. The weakest measured phase is at least 10 accuracy points behind the strongest.
6. If none of these apply but there were errors, the largest one to replay.

If nothing applies, the report says that nothing points to a particular weakness.

## 9. Statistics over many games

Only games in which your side is known are counted. Below its minimum a figure is a dash.

| Figure | How it is worked out | Needs |
| --- | --- | --- |
| Score | (wins + half the draws) / finished games. | 5 games in a group |
| Accuracy | Mean of the game accuracies of section 5. | 3 reviewed games in a group |
| Errors per 100 moves | Inaccuracies, mistakes, missed opportunities and blunders over all your reviewed moves. "Serious" leaves out inaccuracies. | 60 moves in a phase |
| Best or better | Brilliant, great and best moves over all moves that are not book. | |
| Change between two periods | Score, accuracy and errors against the period of equal length before. Called better or worse only beyond the 5% point of Welch's t-test, with whole games as the units. Otherwise "within chance". | 10 finished or 5 reviewed games in both |
| Expected score against an opponent | The Elo formula, `1 / (1 + 10^((theirs − yours) / 400))`, from the ratings stored in the same game. | Both ratings |
| Ratings | As the site wrote them into each game. Sites and time controls are never averaged together. | |
| Won positions | Games in which you reached an expected score of 0.80 after move 10, and how they ended. | 5 games for a rate |
| Time per move | From the clock comments of the PGN, with increments and added stages. The first move, and moves whose time the clocks leave open, are skipped. Seconds are never mixed across time controls. | 5 games |
| Time trouble | Less than a tenth of your starting time left, or lost on time. After a berserk the starting time is the halved one. | |

### The training plan

Each finding is ranked by the expected score its moves gave away per reviewed game. For a weak phase and for time trouble only the part above your own rate elsewhere counts. Findings about mostly the same moves are listed once. Findings without such an estimate (puzzle themes, opening lines due, endgame lessons) come after. It needs 5 reviewed games, and the page lists the other minimums under "How the plan is worked out". An estimate says what the engine saw, not what training will win.

## 10. On the board

The live best move is an arrow in the board's own colour. With the engine off, a reviewed move that lost more than 0.05 shows the better move as a green arrow. The "show best move" setting turns both off. Captured pieces are read from the moves played, so a set-up position starts with none and a promotion is not counted as a capture. The `+n` beside them is the material lead on the board, with the usual piece values.

## Limits

- A deeper search can change a judgment, above all for sacrifices and closed positions.
- Accuracy describes one game. It is not a rating and does not estimate one.
- Threefold repetition and the fifty-move rule count as a draw only when the game ended there. If the players went on, the position is searched like any other.
- A class is an estimate from one engine at one depth. "Hard to find" is measured by how late the engine settled on a move, which is not the same as hard for a person.
- The same move can get another class in a quick review than in live analysis, because the depths differ.
- When a pawn captures on the last rank, the exchange count leaves out the gain from promoting.
- Material is counted with the usual piece values. A sacrifice that pays off only in the long run may be rated as an ordinary best move.

## Reviews made with method 1

Method 1 had no classes for book moves and missed opportunities and stored them as flags. [`display.ts`](../src/features/analysis/display.ts) shows those flags as the matching class. The stored results stay as they are until the game is reviewed again. While the live engine is on, a move from such a review is judged again with the current method.

## Changes in version 3

The class rules were changed after real positions, searched by Stockfish 19 lite, got a class that their own numbers did not support. Examples are kept in `tests/integration/classification.test.ts` and `tests/unit/method.test.ts`. No strong player has checked them. Classes also depend on depth: a deeper review can judge the same move differently.

| Change | What was wrong in version 2 |
| --- | --- |
| Every position is searched with an empty hash table. Before, only the first was. | How late the engine settled on a move, which decides about brilliant and great, also depended on what it had searched before. The live analysis already worked this way. |
| A promotion is credited with the piece it makes. | A new queen that could be taken counted as nine pawns offered, although only a pawn was given. |
| A piece left hanging is not an offer when taking it lets the player take as much elsewhere. | A trade on two squares was called a sacrifice. |
| Making a queen, with nothing else to it, is never great. | Plain promotions were called great. |
| Taking a piece and promoting to a knight, bishop or rook can be great. | It was refused as an obvious capture, even when it was the only winning move. |
| Brilliant needs a second-best move at least 0.03 worse. | A sacrifice was brilliant although the commentary said that another move was about as good. |
| Brilliant and great need the search after the move to confirm them. | The engine's first choice was praised even when the next search no longer believed in it. |

The size of a loss, the accuracy and the other classes work as in version 2. Their numbers can still differ a little, because the searches differ.

Statistics use stored reviews of every version side by side. Version 1 is counted with its flags turned into classes, as described above. Where two periods are compared and their reviews differ in depth or version, the page says so.
