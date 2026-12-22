import type { GameSource } from "@/types";
import { SOURCE_LABELS } from "@/features/chess/library";
import { PlatformBadge } from "@/components/ui/Avatar";
import { OutcomeBar } from "@/components/ui";
import { SPEED_LABELS } from "@/features/chess/library";
import type { PlayerSummary } from "@/features/games/view";
import type { Speed } from "@/types";
import { cx, plural } from "@/utils";

interface Props {
  summary: PlayerSummary;
  record: { games: number; win: number; draw: number; loss: number };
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
  total,
  reviewed,
  speed,
  source,
  onPool,
}: Props) {
  const rate = record.games ? record.win / record.games : null;
  return (
    <section aria-label="Your record" className="panel mb-5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-48">
          <p className="display flex items-center gap-2.5 text-xl leading-tight">
            <span className="truncate">
              {summary.name ?? plural(total, "game")}
            </span>
            {summary.source && <PlatformBadge source={summary.source} />}
          </p>
          <p className="mt-1 text-[0.8125rem] text-muted">
            {summary.name
              ? record.games
                ? `${record.win} won, ${record.draw} drawn, ${record.loss} lost${rate === null ? "" : ` · ${Math.round(rate * 100)}% wins`}${speed ? ` · ${SPEED_LABELS[speed].toLowerCase()}` : ""}`
                : "No finished games"
              : "No game names you as a player yet"}
            {` · ${reviewed} of ${total} reviewed`}
          </p>
        </div>
        {summary.ratings.length > 0 && (
          <ul
            aria-label="Ratings by time control"
            className="flex flex-wrap gap-2.5"
          >
            {summary.ratings.slice(0, 4).map((item) => (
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
                    "min-h-14 min-w-28 rounded-lg border px-3 py-2 text-left transition-colors",
                    speed === item.speed && source === item.source
                      ? "ring-accent bg-raised"
                      : "border-line hover:border-line-strong",
                  )}
                >
                  <span className="block text-xs text-muted">
                    {SOURCE_LABELS[item.source]} {SPEED_LABELS[item.speed]}
                  </span>
                  <span className="stat-num text-xl leading-none">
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
      </div>
      {record.games > 0 && (
        <OutcomeBar
          win={record.win}
          draw={record.draw}
          loss={record.loss}
          className="mt-4"
        />
      )}
    </section>
  );
}
