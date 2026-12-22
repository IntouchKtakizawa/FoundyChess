import {
  Download,
  Filter,
  Import,
  LayoutGrid,
  LayoutList,
  Library,
  Play,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import {
  Button,
  buttonClass,
  EmptyState,
  IconButton,
  Loading,
  PageHeader,
  Select,
} from "@/components/ui";
import { EmptyArt } from "@/components/ui/ChessArt";
import { LibraryHeader } from "@/components/library/LibraryHeader";
import { DayHeading, GameCard } from "@/components/games/GameCard";
import { ImportDrawer } from "@/components/imports/ImportDrawer";
import { useCollection, useStore } from "@/contexts/AccountContext";
import { useToast } from "@/contexts/ToastContext";
import {
  SOURCE_LABELS,
  SPEED_LABELS,
  userResult,
} from "@/features/chess/library";
import {
  dayRange,
  groupByDay,
  SORT_LABELS,
  summarisePlayer,
  type GameSort,
} from "@/features/games/view";
import { fetchArchive, fetchArchives } from "@/features/imports/chesscom";
import { fetchLichessGames } from "@/features/imports/lichess";
import { lichessToken } from "@/features/imports/lichessAuth";
import { savedAccounts, type Platform } from "@/features/imports/accounts";
import { cooldownLeft, noteRateLimit } from "@/features/imports/cooldown";
import { importGames } from "@/features/imports/save";
import type { RemoteGame } from "@/features/imports/types";
import {
  results,
  reviewByGame,
  userAccuracy,
} from "@/features/stats/aggregate";
import type { GameSource, Side, Speed, StoredGame } from "@/types";
import { cx, errorMessage, plural } from "@/utils";

const PAGE = 50;
const VIEW_KEY = "foundychess:games-view";
type View = "detailed" | "compact";

function readView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "compact"
      ? "compact"
      : "detailed";
  } catch {
    return "detailed";
  }
}

function dayTally(items: StoredGame[]) {
  const { win, draw, loss } = results(items.filter((game) => game.userSide));
  return { wins: win, draws: draw, losses: loss };
}

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
});

/** In the card grid one heading per month reads better than one per day. Input is already sorted by date. */
function groupByMonth(items: StoredGame[]) {
  const groups: { heading: string; items: StoredGame[] }[] = [];
  for (const game of items) {
    const heading =
      game.playedAt !== 0 && Number.isFinite(game.playedAt)
        ? monthName.format(game.playedAt)
        : "Unknown date";
    const last = groups.at(-1);
    if (last?.heading === heading) last.items.push(game);
    else groups.push({ heading, items: [game] });
  }
  return groups;
}

export default function LibraryPage() {
  const games = useCollection("games");
  const reviews = useCollection("reviews");
  const store = useStore();
  const notify = useToast();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<GameSource | "">("");
  const [speed, setSpeed] = useState<Speed | "">("");
  const [reviewed, setReviewed] = useState<"" | "yes" | "no">("");
  const [side, setSide] = useState<Side | "">("");
  const [outcome, setOutcome] = useState<"" | "win" | "draw" | "loss">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<GameSort>("newest");
  const [view, setView] = useState<View>(readView);
  const [filters, setFilters] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const refreshRequest = useRef<AbortController | null>(null);
  useEffect(() => () => refreshRequest.current?.abort(), []);
  const reviewOf = useMemo(() => reviewByGame(reviews ?? []), [reviews]);
  const summary = useMemo(() => summarisePlayer(games ?? []), [games]);
  const own = useMemo(
    () =>
      (games ?? []).filter(
        (game) =>
          game.userSide &&
          (!speed || game.speed === speed) &&
          (!source || game.source === source),
      ),
    [games, source, speed],
  );
  const record = useMemo(() => results(own), [own]);
  const accounts = savedAccounts();
  const canRefresh = Boolean(accounts.chesscom || accounts.lichess);

  const shown = useMemo(() => {
    const text = query.trim().toLowerCase();
    const { since = -Infinity, until = Infinity } = dayRange(from, to);
    const list = (games ?? []).filter(
      (game) =>
        (!source || game.source === source) &&
        (!speed || game.speed === speed) &&
        (!side || game.userSide === side) &&
        (!outcome || userResult(game) === outcome) &&
        (!reviewed || reviewOf.has(game.id) === (reviewed === "yes")) &&
        game.playedAt >= since &&
        game.playedAt <= until &&
        (!text ||
          `${game.white} ${game.black} ${game.opening?.name ?? ""} ${game.opening?.eco ?? ""}`
            .toLowerCase()
            .includes(text)),
    );
    const accuracy = (game: StoredGame) =>
      userAccuracy(game, reviewOf.get(game.id)) ?? -1;
    return list.sort((a, b) =>
      sort === "oldest"
        ? a.playedAt - b.playedAt
        : sort === "accuracy"
          ? accuracy(b) - accuracy(a) || b.playedAt - a.playedAt
          : sort === "moves"
            ? b.plies - a.plies
            : b.playedAt - a.playedAt,
    );
  }, [
    from,
    games,
    outcome,
    query,
    reviewOf,
    reviewed,
    side,
    sort,
    source,
    speed,
    to,
  ]);
  const activeFilters = [
    source,
    speed,
    reviewed,
    side,
    outcome,
    from,
    to,
  ].filter(Boolean).length;

  if (!games || !reviews) return <Loading />;

  const remove = async (game: StoredGame) => {
    const review = reviewOf.get(game.id);
    await store.remove("games", game.id);
    if (review) await store.remove("reviews", review.id);
    notify("Game deleted", {
      action: {
        label: "Undo",
        run: () => {
          const updatedAt = Date.now();
          void store.put("games", { ...game, updatedAt });
          if (review) void store.put("reviews", { ...review, updatedAt });
        },
      },
    });
  };
  const exportAll = () => {
    const url = URL.createObjectURL(
      new Blob([shown.map((game) => game.pgn).join("\n")], {
        type: "application/x-chess-pgn",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "foundychess-games.pgn";
    link.click();
    URL.revokeObjectURL(url);
  };
  /**
   * Fetches the newest games of the accounts used before, one site at a time. A site that
   * fails does not cost the other's games. Games already stored are skipped by importGames.
   */
  const refresh = async () => {
    const controller = new AbortController();
    refreshRequest.current = controller;
    const { signal } = controller;
    setRefreshing(true);
    const found: RemoteGame[] = [];
    const failures: string[] = [];
    const from = async (site: Platform, load: () => Promise<RemoteGame[]>) => {
      if (signal.aborted || cooldownLeft(site)) {
        if (!signal.aborted)
          failures.push(
            `${SOURCE_LABELS[site]} is limiting requests. Try again shortly.`,
          );
        return;
      }
      try {
        found.push(...(await load()));
      } catch (error) {
        noteRateLimit(site, error);
        failures.push(errorMessage(error));
      }
    };
    const { chesscom, lichess } = accounts;
    if (chesscom)
      await from("chesscom", async () => {
        const [latest] = await fetchArchives(chesscom, signal);
        return latest
          ? (await fetchArchive(latest, chesscom, signal)).games
          : [];
      });
    if (lichess)
      await from("lichess", async () => {
        const page = await fetchLichessGames(lichess, {
          max: 30,
          token: lichessToken(),
          signal,
        });
        return page.games;
      });
    if (signal.aborted) return;
    try {
      const { added, duplicates } = await importGames(store, found);
      if (added.length || !failures.length)
        notify(
          added.length
            ? `${plural(added.length, "new game")} added`
            : `No new games${duplicates ? `, ${duplicates} already in your library` : ""}`,
        );
      if (failures.length) notify(failures.join(" "), { tone: "error" });
    } catch (error) {
      notify(errorMessage(error), { tone: "error" });
    } finally {
      setRefreshing(false);
    }
  };
  const chooseView = (next: View) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // The choice then lasts for this visit only.
    }
  };
  const grouped = sort === "newest" || sort === "oldest";
  const page = shown.slice(0, limit);
  const groups = !grouped
    ? [{ heading: "Games", items: page }]
    : view === "detailed"
      ? groupByMonth(page)
      : groupByDay(page);
  const reviewedCount = reviewOf.size;

  const outcomes: { value: "" | "win" | "draw" | "loss"; label: string }[] = [
    { value: "", label: "All" },
    { value: "win", label: "Won" },
    { value: "draw", label: "Drawn" },
    { value: "loss", label: "Lost" },
  ];

  return (
    <>
      <PageHeader
        title="Games"
        eyebrow="Library"
        icon={Library}
        intro={
          games.length
            ? `${plural(games.length, "game")}, ${reviewedCount} reviewed`
            : undefined
        }
        actions={
          games.length ? (
            <Button
              variant="primary"
              size="lg"
              icon={Import}
              onClick={() => setDrawer(true)}
            >
              Import games
            </Button>
          ) : undefined
        }
      />
      {!games.length ? (
        <EmptyState
          icon={Library}
          title="Your library is empty"
          art={<EmptyArt kind="games" className="h-40 w-auto" />}
          action={
            <>
              <Button
                variant="primary"
                size="lg"
                icon={Import}
                onClick={() => setDrawer(true)}
              >
                Import games
              </Button>
              <Link to="/play" className={buttonClass("secondary", "lg")}>
                <Play size={18} aria-hidden />
                Play a game
              </Link>
            </>
          }
        >
          Games you import, play here or save from the analysis board are listed
          on this page, each with its final position, result and review status.
        </EmptyState>
      ) : (
        <>
          <LibraryHeader
            summary={summary}
            record={record}
            total={games.length}
            reviewed={reviewedCount}
            speed={speed}
            source={source}
            onPool={(site, next) => {
              setSource(site);
              setSpeed(next);
              setLimit(PAGE);
            }}
          />

          <div className="data-tools mb-3">
            <label className="relative min-w-48 flex-[2]">
              <span className="sr-only">Search by player or opening</span>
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
                  setLimit(PAGE);
                }}
                placeholder="Player or opening"
                className="field min-h-11 pl-9 text-sm"
              />
            </label>
            <div role="group" aria-label="Result" className="flex gap-1.5">
              {outcomes.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={outcome === item.value}
                  onClick={() => {
                    setOutcome(item.value);
                    setLimit(PAGE);
                  }}
                  className={cx(
                    "tactile min-h-11 rounded-lg border px-3.5 text-sm",
                    outcome === item.value
                      ? "ring-accent bg-raised font-semibold"
                      : "border-line bg-surface text-muted hover:text-text",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <Select
              label="Sort"
              hideLabel
              value={sort}
              onChange={(event) => setSort(event.target.value as GameSort)}
            >
              {Object.entries(SORT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            <Button
              icon={Filter}
              aria-expanded={filters}
              onClick={() => setFilters((value) => !value)}
            >
              Filters{activeFilters ? ` (${activeFilters})` : ""}
            </Button>
            <div
              role="group"
              aria-label="Layout"
              className="flex rounded-xl bg-well p-0.5"
            >
              <IconButton
                label="Detailed cards"
                icon={LayoutGrid}
                active={view === "detailed"}
                onClick={() => chooseView("detailed")}
              />
              <IconButton
                label="Compact list"
                icon={LayoutList}
                active={view === "compact"}
                onClick={() => chooseView("compact")}
              />
            </div>
            {canRefresh && (
              <Button
                icon={RefreshCw}
                busy={refreshing}
                onClick={() => void refresh()}
              >
                Refresh
              </Button>
            )}
            <Button
              icon={Download}
              disabled={!shown.length}
              onClick={exportAll}
            >
              Export PGN
            </Button>
          </div>
          <p role="status" className="mb-3 text-sm text-muted">
            {shown.length} of {plural(games.length, "game")}
          </p>
          {filters && (
            <div className="panel mb-3 grid gap-3 p-3 sm:grid-cols-3 lg:grid-cols-4">
              <Select
                label="Source"
                value={source}
                onChange={(event) => {
                  setSource(event.target.value as GameSource | "");
                  setLimit(PAGE);
                }}
              >
                <option value="">All sources</option>
                {Object.entries(SOURCE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <Select
                label="Time control"
                value={speed}
                onChange={(event) => {
                  setSpeed(event.target.value as Speed | "");
                  setLimit(PAGE);
                }}
              >
                <option value="">All time controls</option>
                {Object.entries(SPEED_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <Select
                label="Your colour"
                value={side}
                onChange={(event) => {
                  setSide(event.target.value as Side | "");
                  setLimit(PAGE);
                }}
              >
                <option value="">Either</option>
                <option value="w">White</option>
                <option value="b">Black</option>
              </Select>
              <Select
                label="Result"
                value={outcome}
                onChange={(event) => {
                  setOutcome(event.target.value as typeof outcome);
                  setLimit(PAGE);
                }}
              >
                <option value="">Any result</option>
                <option value="win">Won</option>
                <option value="draw">Drawn</option>
                <option value="loss">Lost</option>
              </Select>
              <Select
                label="Review state"
                value={reviewed}
                onChange={(event) => {
                  setReviewed(event.target.value as "" | "yes" | "no");
                  setLimit(PAGE);
                }}
              >
                <option value="">Reviewed or not</option>
                <option value="yes">Reviewed</option>
                <option value="no">Not reviewed</option>
              </Select>
              {(
                [
                  ["Played from", from, setFrom],
                  ["Played to", to, setTo],
                ] as const
              ).map(([label, value, set]) => (
                <label key={label} className="block">
                  <span className="mb-1 block text-sm text-muted">{label}</span>
                  <input
                    type="date"
                    value={value}
                    onChange={(event) => {
                      set(event.target.value);
                      setLimit(PAGE);
                    }}
                    className="field min-h-10 min-w-0 text-sm"
                  />
                </label>
              ))}
            </div>
          )}

          {shown.length ? (
            <div data-testid="game-list">
              {groups.map((group) => (
                <section
                  key={group.heading}
                  aria-label={group.heading}
                  className="mt-6 first:mt-0"
                >
                  {grouped && (
                    <DayHeading
                      count={group.items.length}
                      {...dayTally(group.items)}
                    >
                      {group.heading}
                    </DayHeading>
                  )}
                  <ul
                    className={
                      view === "detailed"
                        ? "stagger grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-3.5"
                        : "grid gap-1.5"
                    }
                  >
                    {group.items.map((game) => (
                      <GameCard
                        key={game.id}
                        game={game}
                        review={reviewOf.get(game.id)}
                        detailed={view === "detailed"}
                        actions={
                          <IconButton
                            label={`Delete ${game.white} vs ${game.black}`}
                            icon={Trash2}
                            onClick={() => void remove(game)}
                          />
                        }
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <div className="panel flex flex-col items-center gap-3 p-8 text-center">
              <Search size={28} aria-hidden className="text-faint" />
              <p className="text-sm text-muted">
                No games match these filters.
              </p>
              <Button
                onClick={() => {
                  setQuery("");
                  setSource("");
                  setSpeed("");
                  setReviewed("");
                  setSide("");
                  setOutcome("");
                  setFrom("");
                  setTo("");
                }}
              >
                Clear search and filters
              </Button>
            </div>
          )}
          {shown.length > limit && (
            <Button
              className="mt-3 w-full"
              onClick={() => setLimit((value) => value + PAGE)}
            >
              Show more ({shown.length - limit} left)
            </Button>
          )}
        </>
      )}
      <ImportDrawer open={drawer} onClose={() => setDrawer(false)} />
    </>
  );
}
