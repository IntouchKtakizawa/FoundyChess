# Coach

## What works today

The coach in the analysis page is [`engineCoach`](../src/features/coach/engineCoach.ts). It turns Stockfish's results into sentences with fixed rules. It uses no language model, no server and no paid service. It only names moves from the engine's lines, and mates in one that were found by checking all legal moves.

The explanation that appears after every move comes from [`commentary.ts`](../src/features/analysis/commentary.ts), see [ANALYSIS.md](ANALYSIS.md).

## Connecting a language model

This is optional and nothing is connected by default. Set `VITE_COACH_ENDPOINT` to the HTTPS address of **your own** server. The server holds the model's API key. Never put that key into a `VITE_` variable, because those are readable by every visitor.

Request:

```json
POST /
{ "version": 1, "question": "why | alternative | sacrifice | plan", "facts": { "fen": "…", "side": "w", "score": {}, "mainLine": ["Nf3"], "move": {} } }
```

`facts` is the `CoachFacts` type in [`types.ts`](../src/features/coach/types.ts): the position, the evaluation and the engine lines, and no personal data.

Response:

```json
{ "text": ["One paragraph.", "Another paragraph."] }
```

The app checks each reply with [`grounding.ts`](../src/features/coach/grounding.ts). If the text names a piece move, capture or promotion that the engine did not supply, or if the server fails, the reply is dropped and the rule-based answer is shown. Plain pawn moves such as "e4" cannot be checked, because the same letters also name squares. Answers are labeled with their origin.

Your server should allow only your site's origin, limit requests per visitor, and limit the length of replies.
