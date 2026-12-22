import {
  Download,
  FileText,
  Filter,
  Import,
  LayoutGrid,
  LayoutList,
  Library,
  Play,
  RefreshCw,
  Search,
  Table2,
  Trash2,
} from "lucide-react";
import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  Button,
  buttonClass,
  ConfirmModal,
  EmptyState,
  IconButton,
  Notice,
  PageHeader,
  Select,
  Skeleton,
} from "@/components/ui";
import { EmptyArt } from "@/components/ui/ChessArt";
import { BatchReview } from "@/components/library/BatchReview";
import { FilterPanel } from "@/components/library/FilterPanel";
import { GameTable } from "@/components/library/GameTable";
import { LibraryHeader } from "@/components/library/LibraryHeader";
import { ActiveFilters, SearchField } from "@/components/library/SearchField";
import { useGameSync } from "@/components/library/useGameSync";
import {
  useLayout,
  useLibraryView,
  type Layout,
} from "@/components/library/useLibraryView";
import { DayHeading, GameCard } from "@/components/games/GameCard";
import { ImportDrawer } from "@/components/imports/ImportDrawer";
import { useCooldown } from "@/components/imports/useRequest";
import { useCollection, useStore } from "@/contexts/AccountContext";
import { useToast } from "@/contexts/ToastContext";
import { SOURCE_LABELS } from "@/features/chess/library";
import { downloadText, exportPgn } from "@/features/games/export";
import {
  factsOf,
  matches,
  parseQuery,
  PRESETS,
  readSort,
  setTerm,
  SORT_CHOICES,
  sortFacts,
  sortKey,
  termValue,
  type GameFacts,
} from "@/features/games/filter";
import { groupByDay, summarisePlayer } from "@/features/games/view";
import { savedAccounts } from "@/features/imports/accounts";
import { results, reviewByGame } from "@/features/stats/aggregate";
import type { GameSource, Speed, StoredGame, StoredReview } from "@/types";
import { cx, errorMessage, plural } from "@/utils";

/** Rows shown at once. Cards draw a whole board each, so fewer of them. */
const PAGE: Record<Layout, number> = { table: 50, compact: 50, detailed: 24 };

const LAYOUTS: { value: Layout; label: string; icon: typeof Table2 }[] = [
  { value: "table", label: "Table", icon: Table2 },
  { value: "compact", label: "Compact list", icon: LayoutList },
  { value: "detailed", label: "Detailed cards", icon: LayoutGrid },
];

const OUTCOMES = [
  { value: "", label: "All" },
  { value: "win", label: "Won" },
  { value: "draw", label: "Drawn" },
  { value: "loss", label: "Lost" },
];

const NO_ONE: ReadonlySet<string> = new Set();

function dayTally(items: readonly StoredGame[]) {
  const { win, draw, loss } = results(items);
  return { wins: win, draws: draw, losses: loss };
}

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
});

/** In the card grid one heading per month reads better than one per day. Input is already sorted by date. */
function groupByMonth(items: readonly StoredGame[]) {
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

function LibrarySkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading your games</span>
      <Skeleton className="mb-6 h-14 w-48" />
      <Skeleton className="mb-5 h-24" />
      <Skeleton className="mb-3 h-12" />
      <div className="space-y-px">
        {Array.from({ length: 10 }, (_, index) => (
          <Skeleton key={index} className="h-9 rounded-none" />
        ))}
      </div>
    </div>
  );
}

export default function LibraryPage() {
  const games = useCollection("games");
  const reviews = useCollection("reviews");
  return games && reviews ? (
    <GameLibrary games={games} reviews={reviews} />
  ) : (
    <LibrarySkeleton />
  );
}

function GameLibrary({
  games,
  reviews,
}: {
  games: readonly StoredGame[];
  reviews: readonly StoredReview[];
}) {
  const store = useStore();
  const notify = useToast();
  const { query, setQuery, sort, setSort } = useLibraryView();
  const { layout, wide, setLayout } = useLayout();
  const [filters, setFilters] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(NO_ONE);
  const [removing, setRemoving] = useState<readonly StoredGame[] | null>(null);
  const [exporting, setExporting] = useState(false);
  const sync = useGameSync();

  const reviewOf = useMemo(() => reviewByGame(reviews), [reviews]);
  const summary = useMemo(() => summarisePlayer(games), [games]);
  const facts = useMemo(
    () => games.map((game) => factsOf(game, reviewOf.get(game.id))),
    [games, reviewOf],
  );
  const presets = useMemo(
    () =>
      PRESETS.map((preset) => {
        const parsed = parseQuery(preset.query);
        return {
          ...preset,
          count: facts.filter((item) => matches(item, parsed)).length,
        };
      }).filter((preset) => preset.count > 0),
    [facts],
  );

  // Typing stays quick in a large library: the list follows when there is time.
  const deferred = useDeferredValue(query);
  const parsed = useMemo(() => parseQuery(deferred), [deferred]);
  const order = sortKey(sort);
  const shown = useMemo(
    () =>
      sortFacts(
        facts.filter((item) => matches(item, parsed)),
        readSort(order),
      ),
    [facts, parsed, order],
  );
  const shownGames = useMemo(() => shown.map((item) => item.game), [shown]);

  // Another question starts at the top of the list again.
  const view = `${layout} ${order} ${deferred}`;
  const [paging, setPaging] = useState({ view, limit: PAGE[layout] });
  if (paging.view !== view) setPaging({ view, limit: PAGE[layout] });
  const limit = paging.view === view ? paging.limit : PAGE[layout];

  const site = termValue(query, "site").toLowerCase();
  const speed = termValue(query, "speed").toLowerCase();
  const source = (site === "chess.com" ? "chesscom" : site) as GameSource | "";
  const own = useMemo(
    () =>
      games.filter(
        (game) =>
          game.userSide &&
          (!speed || game.speed === speed) &&
          (!source || game.source === source),
      ),
    [games, source, speed],
  );
  const record = useMemo(() => results(own), [own]);
  const reviewedCount = useMemo(
    () => facts.filter((item) => item.review).length,
    [facts],
  );
  const reviewedShown = shown.some((item) => item.review);

  // Selecting is part of the table. Whatever the filters hide is never acted on.
  const selected = useMemo(
    () =>
      layout === "table" && chosen.size
        ? shownGames.filter((game) => chosen.has(game.id))
        : [],
    [chosen, layout, shownGames],
  );
  const selectedIds = useMemo(
    () => new Set(selected.map((game) => game.id)),
    [selected],
  );
  const select = (ids: readonly string[], on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const accounts = savedAccounts();
  const lichessWait = useCooldown("lichess");
  const chesscomWait = useCooldown("chesscom");
  const waits = [
    accounts.lichess ? lichessWait : null,
    accounts.chesscom ? chesscomWait : null,
  ].filter((wait) => wait !== null);
  const wait = waits.length ? Math.min(...waits) : 0;

  const remove = async (items: readonly StoredGame[]) => {
    const ids = new Set(items.map((game) => game.id));
    const theirs = reviews.filter((review) => ids.has(review.gameId));
    const gone = (record: StoredGame | StoredReview) => ({
      id: record.id,
      updatedAt: Date.now(),
      deleted: true,
    });
    const undo = async () => {
      const updatedAt = Date.now();
      await store.put("games", ...items.map((game) => ({ ...game, updatedAt })));
      await store.put("reviews", ...theirs.map((review) => ({ ...review, updatedAt })));
    };
    const failed = (error: unknown) => notify(errorMessage(error), { tone: "error" });
    try {
      // Reviews first: if the second write fails, no game is gone without a way back.
      // One write for all of them, so that the page is not drawn again after each.
      await store.put("reviews", ...(theirs.map(gone) as StoredReview[]));
      await store.put("games", ...(items.map(gone) as StoredGame[]));
    } catch (error) {
      failed(error);
      return void undo().catch(failed);
    }
    select([...ids], false);
    notify(
      items.length === 1 ? "Game deleted" : `${plural(items.length, "game")} deleted`,
      {
        action: {
          label: "Undo",
          run: () => void undo().catch(failed),
        },
      },
    );
  };

  const save = async (items: readonly StoredGame[], annotated: boolean) => {
    setExporting(true);
    try {
      const text = await exportPgn(items, annotated ? { reviews: reviewOf } : {});
      downloadText(
        annotated ? "foundychess-games-annotated.pgn" : "foundychess-games.pgn",
        text,
      );
    } catch (error) {
      notify(errorMessage(error), { tone: "error" });
    } finally {
      setExporting(false);
    }
  };

  const deleteButton = (game: StoredGame) => (
    <IconButton
      label={`Delete ${game.white} vs ${game.black}`}
      icon={Trash2}
      onClick={() => void remove([game])}
    />
  );
  const result = termValue(query, "result").toLowerCase();

  return (
    <>
      <PageHeader
        title="Games"
        intro={
          games.length
            ? `${plural(games.length, "game")}, ${reviewedCount.toLocaleString("en")} reviewed`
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
          on this page, each with its opponent, result and review status.
        </EmptyState>
      ) : (
        <>
          <LibraryHeader
            summary={summary}
            record={record}
            total={games.length}
            reviewed={reviewedCount}
            speed={speed as Speed | ""}
            source={source}
            onPool={(nextSource, nextSpeed) =>
              setQuery(
                setTerm(setTerm(query, "site", nextSource), "speed", nextSpeed),
              )
            }
          />

          <div className="data-tools">
            <SearchField value={query} onChange={setQuery} />
            <div role="group" aria-label="Result" className="flex gap-1.5">
              {OUTCOMES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={result === item.value}
                  onClick={() => setQuery(setTerm(query, "result", item.value))}
                  className={cx(
                    "tactile min-h-11 rounded-lg border px-3.5 text-sm",
                    result === item.value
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
              value={order}
              onChange={(event) => setSort(readSort(event.target.value))}
            >
              {!SORT_CHOICES.some((item) => item.value === order) && (
                <option value={order}>
                  By {sort.column}
                  {sort.descending ? ", descending" : ""}
                </option>
              )}
              {SORT_CHOICES.map(({ value, label }) => (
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
              Filters{parsed.terms.length ? ` (${parsed.terms.length})` : ""}
            </Button>
            <div
              role="group"
              aria-label="Layout"
              className="flex rounded-xl bg-well p-0.5"
            >
              {LAYOUTS.filter((item) => wide || item.value !== "table").map(
                (item) => (
                  <IconButton
                    key={item.value}
                    label={item.label}
                    icon={item.icon}
                    active={layout === item.value}
                    onClick={() => setLayout(item.value)}
                  />
                ),
              )}
            </div>
            {waits.length > 0 &&
              (sync.running ? (
                <Button onClick={sync.stop}>Stop</Button>
              ) : (
                <Button
                  icon={RefreshCw}
                  disabled={wait > 0}
                  onClick={() => void sync.run()}
                >
                  Get new games{wait ? ` (${wait} s)` : ""}
                  <span className="max-w-40 truncate font-normal text-muted">
                    {[...new Set(Object.values(accounts))].join(", ")}
                  </span>
                </Button>
              ))}
          </div>

          {filters && (
            <FilterPanel text={query} onChange={setQuery} games={games} />
          )}
          {presets.length > 0 && (
            <div
              role="group"
              aria-label="Ready-made filters"
              className="mt-2.5 flex flex-wrap items-center gap-x-1 gap-y-1"
            >
              {presets.map((preset) => {
                const active = query.trim() === preset.query;
                return (
                  <button
                    key={preset.query}
                    type="button"
                    title={preset.about}
                    aria-pressed={active}
                    onClick={() => setQuery(active ? "" : preset.query)}
                    className={cx(
                      "min-h-8 rounded-md px-2 text-[0.8125rem] pointer-coarse:min-h-11",
                      active
                        ? "bg-accent-soft font-semibold text-accent-text"
                        : "text-muted hover:bg-raised hover:text-text",
                    )}
                  >
                    {preset.label}{" "}
                    <span className="tabular-nums">
                      {preset.count.toLocaleString("en")}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <ActiveFilters text={query} query={parsed} onChange={setQuery} />

          {sync.running && (
            <p role="status" className="mt-2.5 text-sm text-muted">
              Getting games from {SOURCE_LABELS[sync.running.site]},{" "}
              {sync.running.added
                ? `${plural(sync.running.added, "new game")} so far`
                : "none new so far"}
              .
            </p>
          )}
          {sync.failures.map((failure) => (
            <div key={failure.site} className="mt-2.5">
              <Notice
                tone="error"
                action={
                  <span className="flex gap-2">
                    {failure.signIn && (
                      <Link
                        to="/import?from=lichess"
                        className={buttonClass("secondary", "sm")}
                      >
                        Connect Lichess
                      </Link>
                    )}
                    <Button size="sm" variant="ghost" onClick={sync.dismiss}>
                      Dismiss
                    </Button>
                  </span>
                }
              >
                {failure.message}
              </Notice>
            </div>
          ))}

          <BatchReview games={selected.length ? selected : shownGames} />
          <div className="library-bar">
            <p role="status" className="text-sm text-muted tabular-nums">
              {selected.length ? (
                <>
                  <span className="font-semibold text-text">
                    {selected.length.toLocaleString("en")} selected
                  </span>{" "}
                  of {shown.length.toLocaleString("en")}
                </>
              ) : (
                `${shown.length.toLocaleString("en")} of ${plural(games.length, "game")}`
              )}
            </p>
            {selected.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setChosen(NO_ONE)}>
                Clear selection
              </Button>
            )}
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                icon={Download}
                disabled={!shown.length || exporting}
                onClick={() =>
                  void save(selected.length ? selected : shownGames, false)
                }
              >
                {selected.length ? "Export selected" : "Export PGN"}
              </Button>
              {(selected.length
                ? selected.some((game) => reviewOf.has(game.id))
                : reviewedShown) && (
                <Button
                  size="sm"
                  icon={FileText}
                  busy={exporting}
                  title="PGN with the evaluations, glyphs and better moves of your reviews. Games without a review are exported as they are."
                  onClick={() =>
                    void save(selected.length ? selected : shownGames, true)
                  }
                >
                  Export annotated
                </Button>
              )}
              {selected.length > 0 && (
                <Button
                  size="sm"
                  variant="danger"
                  icon={Trash2}
                  onClick={() => setRemoving(selected)}
                >
                  Delete selected
                </Button>
              )}
            </div>
          </div>

          {shown.length ? (
            <div data-testid="game-list">
              {layout === "table" ? (
                <GameTable
                  rows={shown.slice(0, limit)}
                  sort={sort}
                  onSort={setSort}
                  selected={selectedIds}
                  onSelect={select}
                  allCount={shown.length}
                  allSelected={selected.length === shown.length}
                  onSelectAll={(on) =>
                    setChosen(on ? new Set(shownGames.map((game) => game.id)) : NO_ONE)
                  }
                  onDelete={(game) => void remove([game])}
                />
              ) : (
                <GameGroups
                  rows={shown.slice(0, limit)}
                  detailed={layout === "detailed"}
                  byDate={sort.column === "date"}
                  actions={deleteButton}
                />
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-line p-8 text-center">
              <Search size={28} aria-hidden className="text-faint" />
              <p className="text-sm text-muted">No games match these filters.</p>
              <Button onClick={() => setQuery("")}>
                Clear search and filters
              </Button>
            </div>
          )}
          {shown.length > limit && (
            <Button
              className="mt-3 w-full"
              onClick={() => setPaging({ view, limit: limit + PAGE[layout] })}
            >
              Show more ({(shown.length - limit).toLocaleString("en")} left)
            </Button>
          )}
        </>
      )}
      <ConfirmModal
        open={removing !== null}
        title={`Delete ${plural(removing?.length ?? 0, "game")}?`}
        confirmLabel="Delete"
        onConfirm={() => removing && void remove(removing)}
        onClose={() => setRemoving(null)}
      >
        Their reviews are deleted as well. You can undo this for a few seconds
        afterwards.
      </ConfirmModal>
      <ImportDrawer open={drawer} onClose={() => setDrawer(false)} />
    </>
  );
}

function GameGroups({
  rows,
  detailed,
  byDate,
  actions,
}: {
  rows: readonly GameFacts[];
  detailed: boolean;
  byDate: boolean;
  actions: (game: StoredGame) => ReactNode;
}) {
  const reviewFor = new Map(rows.map((row) => [row.game.id, row.review]));
  const items = rows.map((row) => row.game);
  const groups = !byDate
    ? [{ heading: "Games", items }]
    : detailed
      ? groupByMonth(items)
      : groupByDay(items);
  return groups.map((group) => (
    <section
      key={group.heading}
      aria-label={group.heading}
      className="mt-6 first:mt-0"
    >
      {byDate && (
        <DayHeading count={group.items.length} {...dayTally(group.items)}>
          {group.heading}
        </DayHeading>
      )}
      <ul
        className={
          detailed
            ? "stagger grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-3.5"
            : "grid gap-1.5"
        }
      >
        {group.items.map((game) => (
          <GameCard
            key={game.id}
            game={game}
            review={reviewFor.get(game.id)}
            detailed={detailed}
            actions={actions(game)}
          />
        ))}
      </ul>
    </section>
  ));
}
