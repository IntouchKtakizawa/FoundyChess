import { useEffect, useMemo, useState } from "react";
import { PIECES } from "@/components/board/pieces";
import { useSettings } from "@/contexts/SettingsContext";
import { BOARD_THEMES } from "@/contexts/settings";
import { parsePgn } from "@/features/chess/pgn";
import { START_FEN } from "@/features/chess/position";
import { mainline } from "@/features/chess/tree";
import { nextTask } from "@/features/games/slices";
import type { Side, StoredGame, StoredReview } from "@/types";
import { cx } from "@/utils";

const cache = new Map<string, string>();

const keyOf = (game: StoredGame) => `${game.id}:${game.pgn.length}`;

/** The position after the last move of a game. Parsed once per game and remembered. */
function finalFen(game: StoredGame): string {
  const key = keyOf(game);
  const known = cache.get(key);
  if (known) return known;
  let fen = START_FEN;
  try {
    fen = mainline(parsePgn(game.pgn)).at(-1)?.fen ?? START_FEN;
  } catch {
    // An unreadable game shows the starting position.
  }
  cache.set(key, fen);
  return fen;
}

let line = Promise.resolve();

/**
 * The same without holding up the page: reading fifty games takes longer than one frame, so they are
 * read one after the other. Null until then. A complete review already knows the last position.
 */
export function useFinalFen(game: StoredGame, review?: StoredReview): string | null {
  const known =
    cache.get(keyOf(game)) ??
    (review && review.moves.length === game.plies
      ? review.moves.at(-1)?.fenAfter
      : undefined);
  const [read, setRead] = useState<string | null>(null);
  useEffect(() => {
    if (known) return;
    let wanted = true;
    line = line.then(async () => {
      if (!wanted) return;
      setRead(finalFen(game));
      await nextTask();
    });
    return () => {
      wanted = false;
    };
  }, [game, known]);
  return known ?? read;
}

/** A still board for cards: coloured by the board theme chosen in Settings, pieces in the chosen set. Decorative; the card text carries the meaning. */
export function FinalBoard({
  fen,
  orientation = "w",
  className,
}: {
  /** Null while the game is still being read: the board is then empty. */
  fen: string | null;
  orientation?: Side;
  className?: string;
}) {
  const { settings } = useSettings();
  const theme = BOARD_THEMES[settings.board];
  const set = PIECES[settings.pieces];
  const pieces = useMemo(() => {
    const out: { key: string; file: number; rank: number; piece: string }[] =
      [];
    if (!fen) return out;
    fen
      .split(" ")[0]!
      .split("/")
      .forEach((row, rank) => {
        let file = 0;
        for (const char of row) {
          if (/\d/.test(char)) file += Number(char);
          else {
            const white = char === char.toUpperCase();
            out.push({
              key: `${rank}${file}`,
              file,
              rank,
              piece: `${white ? "w" : "b"}${char.toUpperCase()}`,
            });
            file += 1;
          }
        }
      });
    return out;
  }, [fen]);
  const flip = orientation === "b";
  return (
    <div
      aria-hidden
      className={cx("relative aspect-square overflow-hidden", className)}
    >
      <svg
        viewBox="0 0 8 8"
        className="absolute inset-0 size-full"
        shapeRendering="crispEdges"
      >
        <rect width="8" height="8" fill={theme.light} />
        {Array.from(
          { length: 64 },
          (_, i) =>
            ((i % 8) + Math.floor(i / 8)) % 2 === 1 && (
              <rect
                key={i}
                x={i % 8}
                y={Math.floor(i / 8)}
                width="1"
                height="1"
                fill={theme.dark}
              />
            ),
        )}
      </svg>
      {pieces.map(({ key, file, rank, piece }) => {
        const Piece = set[piece];
        return (
          <span
            key={key}
            className="absolute size-[12.5%]"
            style={{
              left: `${(flip ? 7 - file : file) * 12.5}%`,
              top: `${(flip ? 7 - rank : rank) * 12.5}%`,
            }}
          >
            {Piece?.()}
          </span>
        );
      })}
    </div>
  );
}
