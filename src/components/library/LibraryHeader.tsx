import type { GameSource } from "@/types";
import { SOURCE_LABELS } from "@/features/chess/library";
import { Avatar, PlatformBadge } from "@/components/ui/Avatar";
import {
  Hero,
  OutcomeBar,
  ProgressBar,
  Ring,
  ResultStrip,
} from "@/components/ui";
import { SPEED_LABELS } from "@/features/chess/library";
import type { PlayerSummary } from "@/features/games/view";
import type { Speed } from "@/types";
import { cx, plural } from "@/utils";

interface Props {
  summary: PlayerSummary;
  record: { games: number; win: number; draw: number; loss: number };
  strip: ("win" | "draw" | "loss")[];
  total: number;
  reviewed: number;
  speed: Speed | "";
  source: GameSource | "";
  onPool: (source: GameSource | "", speed: Speed | "") => void;
}

/** The player's card at the top of the library. Every figure comes from the stored games. */
export function LibraryHeader({
  summary,
  record,
  strip,
  total,
  reviewed,
  speed,
  source,
  onPool,
}: Props) {
  const rate = record.games ? record.win / record.games : null;
  return (
    <Hero className="mb-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 max-sm:[&>ul]:order-last max-sm:[&>ul]:w-full">
        {summary.name ? (
          <Avatar
            name={summary.name}
            size={64}
            className="max-sm:order-first"
          />
        ) : null}
        <div className="min-w-0 flex-1 basis-40">
          <p className="eyebrow text-accent-text">
            {summary.name ? "Your record" : "Your library"}
          </p>
          <p className="display flex items-center gap-2.5 text-2xl leading-tight">
            <span className="truncate">
              {summary.name ?? plural(total, "game")}
            </span>
            {summary.source && <PlatformBadge source={summary.source} />}
          </p>
          <p className="mt-1 font-mono text-[0.8125rem] text-muted">
            {summary.name
              ? record.games
                ? `${record.win}W ${record.draw}D ${record.loss}L${speed ? ` · ${SPEED_LABELS[speed].toLowerCase()}` : ""}`
                : "No finished games"
              : "No game names you as a player yet"}
          </p>
        </div>
        {summary.ratings.length > 0 && (
          <ul
            aria-label="Ratings by time control"
            className="flex flex-wrap gap-2.5"
          >
            {summary.ratings.slice(0, 4).map((item, index) => (
              <li key={`${item.source}:${item.speed}`}>
                <button
                  type="button"
                  aria-pressed={speed === item.speed && source === item.source}
                  onClick={() =>
                    speed === item.speed && source === item.source
                      ? onPool("", "")
                      : onPool(item.source, item.speed)
                  }
                  className={cx(
                    "tactile min-h-16 min-w-28 rounded-xl border px-3.5 py-2 text-left",
                    speed === item.speed && source === item.source
                      ? "ring-accent bg-raised"
                      : "border-line bg-surface/80 hover:border-line-strong",
                  )}
                >
                  <span className="eyebrow block">
                    {SOURCE_LABELS[item.source]} {SPEED_LABELS[item.speed]}
                  </span>
                  <span
                    className={cx(
                      "stat-num text-[1.75rem] leading-none",
                      index === 0 && "heat-text",
                    )}
                  >
                    {item.rating}
                  </span>
                  {item.change !== 0 && (
                    <span
                      className={cx(
                        "ml-1.5 font-mono text-[0.75rem]",
                        item.change > 0 ? "text-pos" : "text-neg",
                      )}
                    >
                      {item.change > 0 ? "+" : ""}
                      {item.change}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        {rate !== null && (
          <Ring value={rate} size={84} stroke={9} label="Win rate" tone="pos">
            {Math.round(rate * 100)}%
          </Ring>
        )}
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-end">
        <div>
          {strip.length > 0 ? (
            <>
              <ResultStrip results={strip} />
              <OutcomeBar
                win={record.win}
                draw={record.draw}
                loss={record.loss}
                className="mt-2"
              />
            </>
          ) : null}
        </div>
        <div>
          <p className="mb-1.5 flex justify-between text-[0.8125rem] text-muted">
            <span>Reviewed</span>
            <span className="font-mono text-text">
              {reviewed} of {total}
            </span>
          </p>
          <ProgressBar
            value={total ? reviewed / total : 0}
            label="Games reviewed"
          />
        </div>
      </div>
    </Hero>
  );
}
