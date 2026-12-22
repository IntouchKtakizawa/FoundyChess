import { ArrowRight, Check, Download, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import {
  Button,
  Notice,
  OutcomeBar,
  ProgressBar,
  ResultStrip,
  Select,
} from "@/components/ui";
import { Avatar, PlatformBadge } from "@/components/ui/Avatar";
import { useCollection, useStore } from "@/contexts/AccountContext";
import { useToast } from "@/contexts/ToastContext";
import {
  formatTimeControl,
  playedAt,
  SPEED_LABELS,
  toStoredGame,
  userResult,
} from "@/features/chess/library";
import { START_FEN } from "@/features/chess/position";
import { mainline } from "@/features/chess/tree";
import { opponentOf, userRating } from "@/features/games/view";
import { sideOf } from "@/features/imports/lichess";
import { importGames } from "@/features/imports/save";
import type { RemoteGame } from "@/features/imports/types";
import { results } from "@/features/stats/aggregate";
import { useBook } from "@/hooks/useBook";
import type { Side, Speed, StoredGame } from "@/types";
import { cx, errorMessage, formatDate, plural } from "@/utils";

const PICKER_PAGE = 50;
const BATCH = 25;
type ResultFilter = "all" | "win" | "draw" | "loss";

/** The games a search found: filter them, open one in analysis, or add several to the library. */
export function GamePicker({
  games,
  skipped,
  player,
  compact,
  onImported,
  showRating = true,
  localFilters = false,
  more,
}: {
  games: RemoteGame[];
  skipped: number;
  player: string;
  compact: boolean;
  onImported?: () => void;
  showRating?: boolean;
  /** Colour, time control and rated filters, for sources that cannot filter on their side. */
  localFilters?: boolean;
  /** Controls for fetching further games. */
  more?: ReactNode;
}) {
  const store = useStore();
  const library = useCollection("games");
  const { book } = useBook();
  const notify = useToast();
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ResultFilter>("all");
  const [limit, setLimit] = useState(PICKER_PAGE);
  const [side, setSide] = useState<Side | "">("");
  const [speed, setSpeed] = useState<Speed | "">("");
  const [rated, setRated] = useState<"" | "yes" | "no">("");
  const [opening, setOpening] = useState<number | null>(null);
  const [seen, setSeen] = useState(games.length);
  // Older games that arrive are shown at once, not behind "Show more".
  if (games.length !== seen) {
    setSeen(games.length);
    setLimit((value) => value + games.length - seen);
  }
  const navigate = useNavigate();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Games arrive in parts, and each is worked out once rather than again with every part.
  const prepared = useMemo(() => {
    const done = new Map<RemoteGame, StoredGame>();
    return (game: RemoteGame) => {
      const known = done.get(game);
      if (known) return known;
      const fens = book ? mainline(game.tree).map((node) => node.fen) : [];
      const stored = toStoredGame(game.tree, {
        ...game,
        opening: fens[0] === START_FEN ? book?.classify(fens) : null,
        userSide:
          game.userSide ??
          sideOf(
            player,
            game.tree.headers.White ?? "",
            game.tree.headers.Black ?? "",
          ),
      });
      done.set(game, stored);
      return stored;
    };
  }, [book, player]);
  const rows = useMemo(() => {
    const ids = new Set(library?.map((game) => game.id));
    return games.map((game, index) => {
      const stored = prepared(game);
      return {
        index,
        game,
        stored,
        known: ids.has(stored.id),
        result: userResult(stored),
      };
    });
  }, [games, library, prepared]);
  const shown = useMemo(() => {
    const text = query.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (filter === "all" || row.result === filter) &&
        (!side || row.stored.userSide === side) &&
        (!speed || row.stored.speed === speed) &&
        (!rated || row.game.rated === (rated === "yes")) &&
        (!text ||
          `${row.stored.white} ${row.stored.black} ${row.stored.opening?.name ?? ""}`
            .toLowerCase()
            .includes(text)),
    );
  }, [rows, query, filter, side, speed, rated]);
  const fresh = shown.filter((row) => !row.known).map((row) => row.index);
  const selected = [...chosen]
    .filter((index) => !rows[index]!.known)
    .sort((a, b) => a - b);
  const knownCount = rows.filter((row) => row.known).length;

  if (!games.length)
    return (
      <section
        aria-label="Found games"
        data-testid="game-picker"
        className="space-y-3"
      >
        <Notice>
          No standard chess games were found here.
          {skipped > 0 &&
            ` ${plural(skipped, "game")} in other variants or formats left out.`}
        </Notice>
        {more}
      </section>
    );

  const save = async () => {
    setBusy(true);
    setProgress(0);
    try {
      let added = 0;
      let duplicates = 0;
      for (let start = 0; start < selected.length; start += BATCH) {
        const result = await importGames(
          store,
          selected.slice(start, start + BATCH).map((index) => games[index]!),
        );
        added += result.added.length;
        duplicates += result.duplicates;
        setProgress(Math.min(1, (start + BATCH) / selected.length));
      }
      setChosen(new Set());
      notify(
        `${plural(added, "game")} added to your library${duplicates ? `, ${duplicates} already there` : ""}`,
      );
      onImported?.();
    } catch (error) {
      notify(errorMessage(error), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  const analyze = async (index: number) => {
    setOpening(index);
    try {
      const { ids } = await importGames(store, [games[index]!]);
      if (!mounted.current) return;
      onImported?.();
      void navigate(`/analysis?game=${encodeURIComponent(ids[0]!)}`);
    } catch (error) {
      setOpening(null);
      notify(errorMessage(error), { tone: "error" });
    }
  };
  const filters: { value: ResultFilter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "win", label: "Won" },
    { value: "draw", label: "Drawn" },
    { value: "loss", label: "Lost" },
  ];
  const canFilter = rows.some((row) => row.result);
  const mine = rows.filter((row) => row.stored.userSide);
  const tally = results(mine.map((row) => row.stored));
  const strip = mine
    .flatMap((row) => row.result ?? [])
    .slice(0, 20)
    .reverse();
  const latestRating = mine[0] ? userRating(mine[0].stored) : null;
  const source = rows[0]?.stored.source;
  return (
    <section
      aria-label="Found games"
      data-testid="game-picker"
      className="space-y-3"
    >
      {mine.length > 0 && (
        <div className="panel p-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <Avatar name={player || "Player"} size={52} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-lg leading-tight font-bold">
                <span className="truncate">{player}</span>
                {source && <PlatformBadge source={source} />}
              </p>
              <p className="text-[0.8125rem] text-muted">
                {tally.games
                  ? `${tally.win}W ${tally.draw}D ${tally.loss}L in these games`
                  : "No finished games"}
              </p>
            </div>
            <dl className="flex gap-6">
              {showRating && latestRating !== null && (
                <div>
                  <dt className="text-[0.6875rem] tracking-wide text-muted uppercase">
                    Rating
                  </dt>
                  <dd className="stat-num text-2xl">{latestRating}</dd>
                </div>
              )}
              <div>
                <dt className="text-[0.6875rem] tracking-wide text-muted uppercase">
                  Win rate
                </dt>
                <dd className="stat-num text-2xl text-pos">
                  {tally.games
                    ? `${Math.round((tally.win / tally.games) * 100)}%`
                    : "–"}
                </dd>
              </div>
            </dl>
          </div>
          {strip.length > 0 && (
            <div className="mt-3">
              <ResultStrip results={strip} />
              <OutcomeBar
                win={tally.win}
                draw={tally.draw}
                loss={tally.loss}
                className="mt-2"
              />
            </div>
          )}
        </div>
      )}
      <p className="text-sm text-muted" data-testid="picker-summary">
        <span className="font-semibold text-text">
          {plural(games.length, "game")}
        </span>{" "}
        found, {knownCount} already in your library, {games.length - knownCount}{" "}
        new
        {skipped > 0 &&
          `. ${plural(skipped, "game")} left out: variants or unreadable.`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-40 flex-1">
          <span className="sr-only">Search these games</span>
          <Search
            size={15}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setLimit(PICKER_PAGE);
            }}
            placeholder="Search player or opening"
            className="field min-h-10 pl-9 text-sm"
          />
        </label>
        {canFilter && (
          <div role="group" aria-label="Result" className="flex gap-1.5">
            {filters.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={filter === item.value}
                onClick={() => {
                  setFilter(item.value);
                  setLimit(PICKER_PAGE);
                }}
                className={cx(
                  "tactile min-h-10 rounded-lg border px-3 text-[0.8125rem]",
                  filter === item.value
                    ? "ring-accent bg-raised font-semibold"
                    : "border-line bg-surface text-muted hover:text-text",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {localFilters && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Select
            label="Your colour"
            value={side}
            onChange={(event) => {
              setSide(event.target.value as Side | "");
              setLimit(PICKER_PAGE);
            }}
          >
            <option value="">Either</option>
            <option value="w">White</option>
            <option value="b">Black</option>
          </Select>
          <Select
            label="Time control"
            value={speed}
            onChange={(event) => {
              setSpeed(event.target.value as Speed | "");
              setLimit(PICKER_PAGE);
            }}
          >
            <option value="">Any</option>
            {Object.entries(SPEED_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Select
            label="Rated"
            value={rated}
            onChange={(event) => {
              setRated(event.target.value as "" | "yes" | "no");
              setLimit(PICKER_PAGE);
            }}
          >
            <option value="">Any</option>
            <option value="yes">Rated only</option>
            <option value="no">Casual only</option>
          </Select>
        </div>
      )}
      {shown.length ? (
        <ul
          className={cx(
            "scroll-thin grid content-start gap-1.5 overflow-y-auto pr-1",
            compact ? "max-h-[26rem]" : "max-h-[36rem]",
          )}
        >
          {shown
            .slice(0, limit)
            .map(({ index, game, stored, known, result }) => {
              const { headers } = game.tree;
              const opponent = opponentOf(stored);
              const checked = chosen.has(index);
              return (
                <li
                  key={game.externalId ?? index}
                  className={cx(
                    "flex items-center overflow-hidden rounded-xl border bg-surface pr-1.5",
                    checked && "ring-accent",
                  )}
                >
                  <label
                    className={cx(
                      "flex min-w-0 flex-1 items-center gap-2 self-stretch pr-2 transition-colors sm:gap-3",
                      !known && "cursor-pointer hover:bg-raised",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cx(
                        "w-1.5 self-stretch",
                        result === "win"
                          ? "bg-pos"
                          : result === "loss"
                            ? "bg-neg"
                            : "bg-line-strong",
                      )}
                    />
                    {known ? (
                      <Check
                        size={16}
                        className="text-pos"
                        aria-label="Already in your library"
                      />
                    ) : (
                      <input
                        type="checkbox"
                        className="size-4 accent-accent"
                        aria-label={`${headers.White} vs ${headers.Black}`}
                        checked={checked}
                        onChange={(event) =>
                          setChosen((current) => {
                            const next = new Set(current);
                            if (event.target.checked) next.add(index);
                            else next.delete(index);
                            return next;
                          })
                        }
                      />
                    )}
                    {opponent && (
                      <span className="hidden sm:block">
                        <Avatar name={opponent.name} size={32} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1 py-2">
                      <span className="block text-sm font-semibold break-words sm:truncate">
                        {headers.White}{" "}
                        <span className="font-normal text-faint">
                          {headers.WhiteElo}
                        </span>{" "}
                        vs {headers.Black}{" "}
                        <span className="font-normal text-faint">
                          {headers.BlackElo}
                        </span>
                      </span>
                      <span className="line-clamp-2 text-[0.8125rem] text-muted sm:line-clamp-1">
                        {formatDate(playedAt(headers))} ·{" "}
                        {formatTimeControl(headers.TimeControl)} ·{" "}
                        {plural(Math.ceil(stored.plies / 2), "move")}
                        {stored.opening && (
                          <>
                            {" "}
                            ·{" "}
                            <span className="text-accent-text">
                              {stored.opening.eco}
                            </span>{" "}
                            {stored.opening.name}
                          </>
                        )}
                      </span>
                    </span>
                    {known && (
                      <span className="hidden rounded-md bg-raised px-1.5 py-0.5 text-[0.6875rem] text-muted sm:inline">
                        Imported
                      </span>
                    )}
                    <span
                      className={cx(
                        "w-11 shrink-0 rounded-md py-0.5 text-center text-[0.75rem] font-bold uppercase sm:w-14",
                        result === "win"
                          ? "bg-pos/15 text-pos"
                          : result === "loss"
                            ? "bg-neg/15 text-neg"
                            : "bg-raised text-muted",
                      )}
                    >
                      {result === "win"
                        ? "Win"
                        : result === "loss"
                          ? "Loss"
                          : result === "draw"
                            ? "Draw"
                            : headers.Result}
                    </span>
                  </label>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={ArrowRight}
                    className="min-h-10 min-w-10 shrink-0"
                    aria-label={`Analyze ${headers.White} vs ${headers.Black}`}
                    title="Analyze this game"
                    busy={opening === index}
                    disabled={opening !== null}
                    onClick={() => void analyze(index)}
                  >
                    <span className="hidden sm:inline">Analyze</span>
                  </Button>
                </li>
              );
            })}
        </ul>
      ) : (
        <p className="panel p-4 text-sm text-muted">
          No games match this search.
        </p>
      )}
      {shown.length > limit && (
        <Button
          className="w-full"
          onClick={() => setLimit((value) => value + PICKER_PAGE)}
        >
          Show more ({shown.length - limit} left)
        </Button>
      )}
      {more}
      <div
        className={cx(
          "panel sticky z-10 flex flex-wrap items-center justify-between gap-3 border-line-strong bg-raised p-3 shadow-(--shadow)",
          // Clear of the bottom navigation on small screens; the drawer has none.
          compact
            ? "bottom-3"
            : "bottom-[calc(4.25rem+env(safe-area-inset-bottom))] lg:bottom-3",
        )}
      >
        <label className="flex min-h-9 items-center gap-2.5 text-sm font-medium">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={
              fresh.length > 0 && fresh.every((index) => chosen.has(index))
            }
            disabled={!fresh.length}
            onChange={(event) =>
              setChosen(
                new Set(
                  event.target.checked
                    ? [...chosen, ...fresh]
                    : [...chosen].filter((index) => !fresh.includes(index)),
                ),
              )
            }
          />
          Select all {fresh.length} new
        </label>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
          {busy && (
            <div className="min-w-24 flex-1 space-y-1" role="status">
              <ProgressBar value={progress} label="Import progress" />
              <p className="text-[0.75rem] text-muted">
                Importing {selected.length} games
              </p>
            </div>
          )}
          <Button
            variant="primary"
            icon={Download}
            busy={busy}
            disabled={!selected.length}
            onClick={() => void save()}
          >
            Import {selected.length || ""}
          </Button>
        </div>
      </div>
    </section>
  );
}
