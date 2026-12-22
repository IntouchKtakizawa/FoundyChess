import { ArrowRight, Dumbbell } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { Link } from "react-router";
import { Avatar } from "@/components/ui/Avatar";
import { FinalBoard, finalFen } from "@/components/library/FinalBoard";
import { isError } from "@/features/analysis/method";
import { heat } from "@/components/analysis/GameTrace";
import {
  formatTimeControl,
  SOURCE_LABELS,
  userResult,
} from "@/features/chess/library";
import { moveCount, opponentOf } from "@/features/games/view";
import type { StoredGame, StoredReview } from "@/types";
import { cx, plural } from "@/utils";

const RESULT = {
  win: {
    word: "Won",
    bar: "bg-pos",
    text: "text-pos",
    chip: "bg-pos text-black light:text-white",
  },
  draw: {
    word: "Drawn",
    bar: "bg-line-strong",
    text: "text-muted",
    chip: "bg-raised text-text",
  },
  loss: {
    word: "Lost",
    bar: "bg-neg",
    text: "text-neg",
    chip: "bg-neg text-black light:text-white",
  },
} as const;

const short = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const shortDate = (time: number) =>
  time !== 0 && Number.isFinite(time) ? short.format(time) : null;

const accuracyOf = (game: StoredGame, review?: StoredReview): number | null =>
  review && game.userSide
    ? game.userSide === "w"
      ? review.whiteAccuracy
      : review.blackAccuracy
    : null;

/**
 * One game. `detailed` is a board card for the grid: the final position is the cover art, the result is a
 * coloured tab on it. The compact form is a single row with a small board. The whole card is the link, so
 * the delete button sits outside it.
 */
export function GameCard({
  game,
  review,
  detailed = true,
  actions,
}: {
  game: StoredGame;
  review?: StoredReview;
  detailed?: boolean;
  actions?: ReactNode;
}) {
  const result = userResult(game);
  const style = result ? RESULT[result] : null;
  const opponent = opponentOf(game);
  const accuracy = accuracyOf(game, review);
  const unfinished = game.result === "*";
  const mistakes =
    review && game.userSide
      ? review.moves.filter(
          (move) => move.side === game.userSide && isError(move.classification),
        ).length
      : 0;
  const title = opponent ? opponent.name : `${game.white} vs ${game.black}`;
  const fen = useMemo(() => finalFen(game), [game]);
  const resultText = style
    ? style.word
    : unfinished
      ? "Open"
      : game.result === "1/2-1/2"
        ? "½–½"
        : game.result.replace("-", "–");
  const youPlayed =
    game.userSide === "w" ? "You played White" : "You played Black";
  const meta = [
    shortDate(game.playedAt),
    formatTimeControl(game.timeControl),
    plural(moveCount(game), "move"),
    SOURCE_LABELS[game.source],
  ]
    .filter(Boolean)
    .join(" · ");

  if (!detailed) {
    return (
      <li className="group relative flex items-stretch focus-within:border-accent overflow-hidden rounded-xl border bg-surface transition-[border-color,background-color] duration-150 hover:border-line-strong hover:bg-raised">
        <span
          aria-hidden
          className={cx("w-1.5 shrink-0", style?.bar ?? "bg-line")}
        />
        <Link
          to={`/analysis?game=${encodeURIComponent(game.id)}`}
          className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 after:absolute after:inset-0"
        >
          <FinalBoard
            fen={fen}
            orientation={game.userSide ?? "w"}
            className="size-11 shrink-0 rounded-md"
          />
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-2">
              {game.userSide && (
                <span
                  role="img"
                  aria-label={youPlayed}
                  title={youPlayed}
                  className={cx(
                    "size-3 shrink-0 rounded-full border border-line-strong",
                    game.userSide === "w" ? "bg-white" : "bg-black",
                  )}
                />
              )}
              <span className="truncate text-sm font-semibold">{title}</span>
              {opponent?.rating && (
                <span className="font-mono text-[0.8125rem] text-faint">
                  {opponent.rating}
                </span>
              )}
            </span>
            <span className="hidden truncate text-[0.8125rem] text-muted sm:block">
              {meta}
              {game.opening && ` · ${game.opening.name}`}
            </span>
          </span>
          <span className="hidden w-20 text-right text-[0.8125rem] sm:block">
            {accuracy !== null ? (
              <>
                <span className="font-mono font-semibold">
                  {accuracy.toFixed(1)}
                </span>
                <span className="text-muted"> acc.</span>
              </>
            ) : (
              <span className={review ? "text-muted" : "text-faint"}>
                {review ? "Reviewed" : "Not analysed"}
              </span>
            )}
          </span>
          <span
            className={cx(
              "w-14 text-right text-sm font-semibold",
              style?.text ?? "font-mono text-muted",
            )}
          >
            {resultText}
          </span>
        </Link>
        {actions && (
          <div className="relative z-10 flex items-center pr-1.5">
            {actions}
          </div>
        )}
      </li>
    );
  }

  return (
    <li className="group card-link focus-within:border-accent relative flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-[0_1px_0_rgb(255_255_255/0.04)_inset] transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-line-strong">
      <div className="relative">
        <FinalBoard
          fen={fen}
          orientation={game.userSide ?? "w"}
          className="w-full"
        />
        <span
          className={cx(
            "absolute top-2 left-2 rounded-md px-2 py-0.5 text-[0.75rem] font-extrabold tracking-wide uppercase shadow-[0_2px_0_rgb(0_0_0/0.35)]",
            style?.chip ?? "bg-raised text-text",
          )}
        >
          {resultText}
        </span>
        {accuracy !== null && (
          <span className="absolute bottom-3 left-2 rounded-md bg-black/75 px-2 py-0.5 font-mono text-[0.75rem] font-bold text-white">
            {accuracy.toFixed(0)}% accuracy
          </span>
        )}
        {actions && (
          <div className="absolute top-1.5 right-1.5 z-10 rounded-lg bg-black/60 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
            {actions}
          </div>
        )}
        <span
          aria-hidden
          className={cx(
            "absolute inset-x-0 bottom-0 h-1.5",
            style?.bar ?? "bg-line",
          )}
        />
      </div>
      <Link
        to={`/analysis?game=${encodeURIComponent(game.id)}`}
        className="flex flex-1 flex-col gap-1 px-3.5 pt-3 pb-3.5 after:absolute after:inset-0"
      >
        <span className="flex min-w-0 items-center gap-2">
          {opponent && <Avatar name={opponent.name} size={24} />}
          <span className="truncate text-[0.9375rem] font-bold">{title}</span>
          {opponent?.rating && (
            <span className="font-mono text-[0.8125rem] text-faint">
              {opponent.rating}
            </span>
          )}
          {game.userSide && (
            <span
              role="img"
              aria-label={youPlayed}
              title={youPlayed}
              className={cx(
                "ml-auto size-3 shrink-0 rounded-full border border-line-strong",
                game.userSide === "w" ? "bg-white" : "bg-black",
              )}
            />
          )}
        </span>
        <span className="truncate text-[0.8125rem] text-muted">{meta}</span>
        {game.opening ? (
          <span className="line-clamp-2 text-[0.8125rem] text-accent-text">
            {game.opening.name}
          </span>
        ) : (
          <span aria-hidden className="h-0" />
        )}
        {review && (
          <span
            aria-hidden
            className="mt-1.5 flex h-2.5 gap-px overflow-hidden rounded-sm"
            title="Heat strip: where expected score was lost"
          >
            {review.moves.map((move) => (
              <span
                key={move.ply}
                className="flex-1"
                style={{ background: heat(move.loss) }}
              />
            ))}
          </span>
        )}
        <span className="mt-auto flex items-center justify-between pt-2 text-[0.8125rem]">
          <span
            className={cx(
              "inline-flex items-center gap-1.5",
              review ? "text-pos" : "text-faint",
            )}
          >
            <span
              aria-hidden
              className={cx(
                "size-1.5 rounded-full",
                review ? "bg-pos" : "bg-line-strong",
              )}
            />
            {review ? "Reviewed" : "Not analysed"}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-text group-hover:text-accent-text">
            {review ? "Review" : "Analyse"}
            <ArrowRight size={14} aria-hidden />
          </span>
        </span>
      </Link>
      {detailed && mistakes > 0 && (
        <span className="relative z-10 px-3.5 pb-3.5">
          <Link
            to="/training?section=mistakes"
            className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[0.75rem] font-medium text-accent-text hover:bg-accent/25"
          >
            <Dumbbell size={12} aria-hidden />
            {plural(mistakes, "mistake")} to train
          </Link>
        </span>
      )}
    </li>
  );
}

export function DayHeading({
  children,
  count,
  wins = 0,
  draws = 0,
  losses = 0,
}: {
  children: ReactNode;
  count: number;
  wins?: number;
  draws?: number;
  losses?: number;
}) {
  const finished = wins + draws + losses;
  return (
    <h3 className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] font-semibold text-muted">
      <span className="text-text">{children}</span>
      <span className="font-normal text-faint">{plural(count, "game")}</span>
      {finished > 0 && (
        <span
          className="ml-auto flex items-center gap-2 font-mono text-[0.75rem]"
          title="Your results that day"
        >
          <span className="text-pos">{wins}W</span>
          <span>{draws}D</span>
          <span className="text-neg">{losses}L</span>
          <span className="text-text">
            {Math.round(((wins + draws / 2) / finished) * 100)}%
          </span>
        </span>
      )}
    </h3>
  );
}
