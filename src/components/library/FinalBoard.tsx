import { useMemo } from "react";
import { PIECES } from "@/components/board/pieces";
import { useSettings } from "@/contexts/SettingsContext";
import { BOARD_THEMES } from "@/contexts/settings";
import { parsePgn } from "@/features/chess/pgn";
import { START_FEN } from "@/features/chess/position";
import { mainline } from "@/features/chess/tree";
import type { Side, StoredGame } from "@/types";
import { cx } from "@/utils";

const cache = new Map<string, string>();

/** The position after the last move of a game. Parsed once per game and remembered. */
export function finalFen(game: StoredGame): string {
  const key = `${game.id}:${game.pgn.length}`;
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

/** A still board for cards: coloured by the board theme chosen in Settings, pieces in the chosen set. Decorative; the card text carries the meaning. */
export function FinalBoard({
  fen,
  orientation = "w",
  className,
}: {
  fen: string;
  orientation?: Side;
  className?: string;
}) {
  const { settings } = useSettings();
  const theme = BOARD_THEMES[settings.board];
  const set = PIECES[settings.pieces];
  const pieces = useMemo(() => {
    const out: { key: string; file: number; rank: number; piece: string }[] =
      [];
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
