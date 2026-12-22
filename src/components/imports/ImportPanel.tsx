import {
  Check,
  Download,
  ExternalLink,
  FileUp,
  Link2,
  Search,
  Unplug,
} from "lucide-react";
import {
  useCallback,
  useId,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  Button,
  buttonClass,
  Notice,
  OutcomeBar,
  ProgressBar,
  ResultStrip,
  Select,
  Skeleton,
} from "@/components/ui";
import { SourcePicker, SOURCES, StepHeading, type Tab } from "./SourcePicker";
import { Avatar, PlatformBadge } from "@/components/ui/Avatar";
import { BoardStrip } from "@/components/ui/ChessArt";
import { opponentOf, userRating } from "@/features/games/view";
import { results } from "@/features/stats/aggregate";
import { useCollection, useStore } from "@/contexts/AccountContext";
import { useToast } from "@/contexts/ToastContext";
import {
  formatTimeControl,
  playedAt,
  toStoredGame,
  userResult,
} from "@/features/chess/library";
import { parsePgnBatch } from "@/features/chess/pgn";
import { checkFen, START_FEN } from "@/features/chess/position";
import { mainline } from "@/features/chess/tree";
import { useBook } from "@/hooks/useBook";
import {
  fetchArchive,
  fetchArchives,
  type ArchiveMonth,
} from "@/features/imports/chesscom";
import { ImportError } from "@/features/imports/http";
import { saveAccount, savedAccounts } from "@/features/imports/accounts";
import {
  fetchLichessGame,
  fetchLichessGames,
  lichessGameId,
  sideOf,
} from "@/features/imports/lichess";
import {
  authorizeUrl,
  completeLichessSignIn,
  disconnectLichess,
  lichessToken,
} from "@/features/imports/lichessAuth";
import { importGames } from "@/features/imports/save";
import type { RemoteGame } from "@/features/imports/types";
import { cx, errorMessage, formatDate, plural } from "@/utils";

export function ImportPanel({
  compact = false,
  onImported,
}: {
  compact?: boolean;
  onImported?: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const panelId = useId();
  const [tab, setTab] = useState<Tab>(
    SOURCES.find((source) => source.value === params.get("from"))?.value ?? "lichess",
  );
  const [connected, setConnected] = useState(() => Boolean(lichessToken()));
  const [signInError, setSignInError] = useState<string | null>(null);
  const notify = useToast();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current || !params.has("state")) return;
    handled.current = true;
    completeLichessSignIn(params)
      .then((done) => {
        if (!done) return;
        setConnected(true);
        notify("Lichess connected");
      })
      .catch((error: unknown) => setSignInError(errorMessage(error)))
      .finally(() => setParams({}, { replace: true }));
  }, [notify, params, setParams]);

  return (
    <div data-testid="import-panel">
      <StepHeading step={1}>Where are your games?</StepHeading>
      <SourcePicker panelId={panelId} value={tab} onChange={setTab} compact={compact} />
      {signInError && (
        <div className="mb-4">
          <Notice tone="error">{signInError}</Notice>
        </div>
      )}
      <div role="tabpanel" id={panelId} aria-labelledby={panelId + tab} key={tab} className="page-in">
        <StepHeading step={2} hint={STEP2[tab].hint}>
          {STEP2[tab].title}
        </StepHeading>
        {tab === "lichess" && (
          <LichessImport
            compact={compact}
            onImported={onImported}
            connected={connected}
            onDisconnect={() =>
              void disconnectLichess().then(() => setConnected(false))
            }
          />
        )}
        {tab === "chesscom" && (
          <ChessComImport compact={compact} onImported={onImported} />
        )}
        {tab === "pgn" && <PgnImport compact={compact} />}
        {tab === "fen" && <FenImport />}
      </div>
    </div>
  );
}

const STEP2: Record<Tab, { title: string; hint: string }> = {
  lichess: {
    title: "Find your Lichess games",
    hint: "Open one game by link, or list a player's recent games.",
  },
  chesscom: {
    title: "Find your Chess.com games",
    hint: "Public data only. Pick a month to see its games.",
  },
  pgn: {
    title: "Paste or upload a PGN",
    hint: "Games are saved to your library, then ready to analyse.",
  },
  fen: {
    title: "Open a single position",
    hint: "Paste a FEN to analyse it or play on from it.",
  },
};

/** Runs one request at a time and cancels it when the form is used again or left. */
function useRequest() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ImportError | Error | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const run = useCallback(
    async <T,>(
      task: (signal: AbortSignal) => Promise<T>,
    ): Promise<T | null> => {
      controller.current?.abort();
      const own = new AbortController();
      controller.current = own;
      setBusy(true);
      setError(null);
      try {
        return await task(own.signal);
      } catch (reason) {
        if (!own.signal.aborted)
          setError(
            reason instanceof Error
              ? reason
              : new Error("Something went wrong."),
          );
        return null;
      } finally {
        if (controller.current === own) setBusy(false);
      }
    },
    [],
  );
  return { busy, error, run };
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && (
        <span className="mt-1 block text-[0.8125rem] text-muted">{hint}</span>
      )}
    </label>
  );
}

function ConnectLichess() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      icon={ExternalLink}
      busy={busy}
      onClick={async () => {
        setBusy(true);
        window.location.assign(await authorizeUrl());
      }}
    >
      Connect Lichess
    </Button>
  );
}

function LichessImport({
  connected,
  onDisconnect,
  compact,
  onImported,
}: {
  connected: boolean;
  onDisconnect: () => void;
  compact: boolean;
  onImported?: () => void;
}) {
  const [username, setUsername] = useState(() => savedAccounts().lichess ?? "");
  const [link, setLink] = useState("");
  const [max, setMax] = useState(30);
  const [found, setFound] = useState<{
    games: RemoteGame[];
    skipped: number;
  } | null>(null);
  const list = useRequest();
  const single = useRequest();
  const store = useStore();
  const navigate = useNavigate();

  const submitLink = async (event: FormEvent) => {
    event.preventDefault();
    const game = await single.run(async (signal) => {
      const id = lichessGameId(link);
      if (!id)
        throw new ImportError(
          "format",
          "This does not look like a Lichess game link.",
        );
      return fetchLichessGame(id, lichessToken(), signal);
    });
    if (!game) return;
    const { added } = await importGames(store, [game]);
    void navigate(
      `/analysis?game=${encodeURIComponent(added[0]?.id ?? `lichess-${game.externalId}`)}`,
    );
  };

  return (
    <div className="space-y-5">
      <div className={cx("grid gap-4", !compact && "lg:grid-cols-2")}>
        <form
          className="panel space-y-3 p-4"
          onSubmit={(event) => void submitLink(event)}
        >
          <Field label="One game by link" hint="Works without an account.">
            <input
              value={link}
              onChange={(event) => setLink(event.target.value)}
              placeholder="https://lichess.org/787zsVup"
              className="field text-sm"
              autoComplete="off"
            />
          </Field>
          {single.error && <Notice tone="error">{single.error.message}</Notice>}
          <Button
            type="submit"
            icon={Link2}
            busy={single.busy}
            disabled={!link.trim()}
          >
            Open game
          </Button>
        </form>
        {connected ? (
          <form
            className="panel space-y-3 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              setFound(null);
              void list
                .run((signal) =>
                  fetchLichessGames(username.trim(), {
                    max,
                    token: lichessToken(),
                    signal,
                  }),
                )
                .then((result) => {
                  if (result) saveAccount("lichess", username);
                  setFound(result);
                });
            }}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
              <Field label="Games of a player">
                <input
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="Lichess username"
                  className="field min-h-10 text-sm"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                />
              </Field>
              <Select
                label="How many"
                value={max}
                onChange={(event) => setMax(Number(event.target.value))}
              >
                {[10, 30, 100].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </Select>
            </div>
            {list.error && <Notice tone="error">{list.error.message}</Notice>}
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                variant="primary"
                busy={list.busy}
                disabled={!username.trim()}
              >
                Find games
              </Button>
              <Button variant="ghost" icon={Unplug} onClick={onDisconnect}>
                Disconnect Lichess
              </Button>
            </div>
          </form>
        ) : (
          <div className="panel space-y-3 p-4">
            <p className="text-sm font-medium">Games of a player</p>
            <p className="text-sm text-muted">
              Lichess lists a player's games only to signed-in users. You sign
              in on lichess.org, FoundyChess never sees your password, and it
              asks for no permissions beyond public data.
            </p>
            <ConnectLichess />
          </div>
        )}
      </div>
      {list.busy && <GamesSkeleton />}
      {found && (
        <GamePicker
          {...found}
          player={username.trim()}
          compact={compact}
          onImported={onImported}
        />
      )}
    </div>
  );
}

function ChessComImport({
  compact,
  onImported,
}: {
  compact: boolean;
  onImported?: () => void;
}) {
  const [username, setUsername] = useState(
    () => savedAccounts().chesscom ?? "",
  );
  const [player, setPlayer] = useState("");
  const [months, setMonths] = useState<ArchiveMonth[] | null>(null);
  const [month, setMonth] = useState("");
  const [found, setFound] = useState<{
    games: RemoteGame[];
    skipped: number;
  } | null>(null);
  const { busy, error, run } = useRequest();

  const openMonth = (next: ArchiveMonth, name: string) => {
    setMonth(next.url);
    setFound(null);
    void run((signal) => fetchArchive(next, name, signal)).then(setFound);
  };
  return (
    <div className="space-y-5">
      <form
        className="panel max-w-xl space-y-3 p-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const name = username.trim();
          setMonths(null);
          setFound(null);
          const archives = await run((signal) => fetchArchives(name, signal));
          if (!archives) return;
          setPlayer(name);
          saveAccount("chesscom", name);
          setMonths(archives);
          if (archives[0]) openMonth(archives[0], name);
        }}
      >
        <Field
          label="Chess.com username"
          hint="Uses the public Chess.com data API. No sign-in is needed."
        >
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="field text-sm"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </Field>
        <Button
          type="submit"
          variant="primary"
          busy={busy && !months}
          disabled={!username.trim()}
        >
          Find games
        </Button>
      </form>
      {error && <Notice tone="error">{error.message}</Notice>}
      {months && !months.length && (
        <Notice>{player} has no finished games on Chess.com.</Notice>
      )}
      {months && months.length > 0 && (
        <Select
          label="Month"
          value={month}
          disabled={busy}
          className="max-w-56"
          onChange={(event) =>
            openMonth(
              months.find((item) => item.url === event.target.value)!,
              player,
            )
          }
        >
          {months.map((item) => (
            <option key={item.url} value={item.url}>
              {item.label}
            </option>
          ))}
        </Select>
      )}
      {busy && months && <GamesSkeleton />}
      {found && (
        <GamePicker
          key={month}
          {...found}
          player={player}
          compact={compact}
          onImported={onImported}
        />
      )}
    </div>
  );
}

function GamesSkeleton() {
  return (
    <div role="status" className="space-y-2">
      <span className="sr-only">Loading games</span>
      {[0, 1, 2, 3, 4].map((item) => (
        <Skeleton key={item} className="h-14 rounded-xl" />
      ))}
    </div>
  );
}

const PICKER_PAGE = 50;
const BATCH = 25;
type ResultFilter = "all" | "win" | "draw" | "loss";

function GamePicker({
  games,
  skipped,
  player,
  compact,
  onImported,
}: {
  games: RemoteGame[];
  skipped: number;
  player: string;
  compact: boolean;
  onImported?: () => void;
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
  const rows = useMemo(() => {
    const ids = new Set(library?.map((game) => game.id));
    return games.map((game, index) => {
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
      return {
        index,
        game,
        stored,
        known: ids.has(stored.id),
        result: userResult(stored),
      };
    });
  }, [book, games, library, player]);
  const shown = useMemo(() => {
    const text = query.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (filter === "all" || row.result === filter) &&
        (!text ||
          `${row.stored.white} ${row.stored.black} ${row.stored.opening?.name ?? ""}`
            .toLowerCase()
            .includes(text)),
    );
  }, [rows, query, filter]);
  const open = shown.filter((row) => !row.known).map((row) => row.index);
  const selected = [...chosen]
    .filter((index) => !rows[index]!.known)
    .sort((a, b) => a - b);
  const knownCount = rows.filter((row) => row.known).length;

  if (!games.length)
    return (
      <Notice>
        No standard chess games were found here.
        {skipped > 0 &&
          ` ${plural(skipped, "game")} in other variants or formats left out.`}
      </Notice>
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
        <div className="panel relative overflow-hidden p-4">
          <BoardStrip
            className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-1/3 opacity-30 [mask-image:linear-gradient(90deg,transparent,black)] sm:block"
            cols={10}
            rows={4}
          />
          <div className="relative flex flex-wrap items-center gap-x-4 gap-y-3">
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
              {latestRating !== null && (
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
            <div className="relative mt-3">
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
                <li key={game.externalId ?? index}>
                  <label
                    className={cx(
                      "flex items-center gap-3 overflow-hidden rounded-xl border bg-surface pr-3 transition-[border-color,transform,background-color] duration-150",
                      known
                        ? "opacity-70"
                        : "cursor-pointer hover:-translate-y-px hover:bg-raised",
                      checked && "ring-accent",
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
                    {opponent && <Avatar name={opponent.name} size={32} />}
                    <span className="min-w-0 flex-1 py-2">
                      <span className="block truncate text-sm font-semibold">
                        {headers.White}{" "}
                        <span className="font-normal text-faint">
                          {headers.WhiteElo}
                        </span>{" "}
                        vs {headers.Black}{" "}
                        <span className="font-normal text-faint">
                          {headers.BlackElo}
                        </span>
                      </span>
                      <span className="block truncate text-[0.8125rem] text-muted">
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
                      <span className="rounded-md bg-raised px-1.5 py-0.5 text-[0.6875rem] text-muted">
                        Imported
                      </span>
                    )}
                    <span
                      className={cx(
                        "w-14 rounded-md py-0.5 text-center text-[0.75rem] font-bold uppercase",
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
      <div className="panel sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 border-line-strong bg-raised p-3 shadow-(--shadow)">
        <label className="flex min-h-9 items-center gap-2.5 text-sm font-medium">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={
              open.length > 0 && open.every((index) => chosen.has(index))
            }
            disabled={!open.length}
            onChange={(event) =>
              setChosen(
                new Set(
                  event.target.checked
                    ? [...chosen, ...open]
                    : [...chosen].filter((index) => !open.includes(index)),
                ),
              )
            }
          />
          Select all {open.length} new
        </label>
        <div className="flex min-w-0 flex-1 basis-52 flex-wrap items-center justify-end gap-3">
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

function PgnImport({ compact }: { compact: boolean }) {
  const store = useStore();
  const notify = useToast();
  const navigate = useNavigate();
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{
    added: number;
    duplicates: number;
    errors: { index: number; message: string }[];
  } | null>(null);

  const run = async (source: string) => {
    setBusy(true);
    setReport(null);
    try {
      const batch = parsePgnBatch(source);
      const result = await importGames(
        store,
        batch.games.map((tree) => ({
          source: "pgn" as const,
          tree,
          userSide: sideOf(
            name.trim() || null,
            tree.headers.White ?? "",
            tree.headers.Black ?? "",
          ),
        })),
      );
      if (batch.games.length === 1 && !batch.errors.length && result.added[0]) {
        notify("Game added to your library");
        return void navigate(
          `/analysis?game=${encodeURIComponent(result.added[0].id)}`,
        );
      }
      setReport({
        added: result.added.length,
        duplicates: result.duplicates,
        errors: batch.errors,
      });
    } catch (error) {
      notify(errorMessage(error), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className={cx("panel grid gap-4 p-4 sm:p-5", !compact && "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]")}
      onSubmit={(event) => {
        event.preventDefault();
        void run(text);
      }}
    >
      <Field
        label="PGN text"
        hint="One game or a whole file, up to 500 games. Comments, clocks and variations are kept."
      >
        <textarea
          rows={10}
          value={text}
          onChange={(event) => setText(event.target.value)}
          spellCheck={false}
          placeholder={'[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 Nc6'}
          className="field resize-y font-mono text-[0.8125rem]"
        />
      </Field>
      <div className="space-y-4 lg:self-start">
        <Field
          label="Your name in these games (optional)"
          hint="As written in the PGN. Needed to count these games in your statistics and training."
        >
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="field text-sm"
            autoComplete="off"
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            busy={busy}
            disabled={!text.trim()}
          >
            Import
          </Button>
          <Button
            icon={FileUp}
            disabled={busy}
            onClick={() => file.current?.click()}
          >
            Choose PGN file
          </Button>
          <input
            ref={file}
            type="file"
            accept=".pgn,.txt"
            aria-label="PGN file"
            className="hidden"
            onChange={async (event) => {
              const chosen = event.target.files?.[0];
              event.target.value = "";
              if (chosen) await run(await chosen.text());
            }}
          />
        </div>
      </div>
      {report && (
        <div className="col-span-full">
          <Notice
            tone={report.errors.length ? "error" : "info"}
            action={
              report.added > 0 ? (
                <Link to="/library" className={buttonClass("secondary", "sm")}>
                  Open games
                </Link>
              ) : undefined
            }
          >
            <p>
              {plural(report.added, "game")} added
              {report.duplicates > 0 &&
                `, ${report.duplicates} already in your library`}
              .
            </p>
            {report.errors.slice(0, 5).map((item) => (
              <p key={item.index}>
                Game {item.index}: {item.message}
              </p>
            ))}
            {report.errors.length > 5 && (
              <p>{report.errors.length - 5} more games could not be read.</p>
            )}
          </Notice>
        </div>
      )}
    </form>
  );
}

function FenImport() {
  const navigate = useNavigate();
  const [fen, setFen] = useState("");
  const [error, setError] = useState<string | null>(null);
  const open = (path: "analysis" | "play") => {
    const check = checkFen(fen);
    if (!check.ok) return setError(check.error);
    void navigate(`/${path}?fen=${encodeURIComponent(check.fen)}`);
  };
  return (
    <form
      className="panel space-y-3 p-4 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        open("analysis");
      }}
    >
      <Field label="FEN">
        <input
          aria-invalid={Boolean(error)}
          value={fen}
          onChange={(event) => {
            setFen(event.target.value);
            setError(null);
          }}
          spellCheck={false}
          autoComplete="off"
          placeholder="8/8/4k3/8/4P3/4K3/8/8 w - - 0 1"
          className="field font-mono text-sm"
        />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={!fen.trim()}>
          Analyze
        </Button>
        <Button disabled={!fen.trim()} onClick={() => open("play")}>
          Play from here
        </Button>
      </div>
    </form>
  );
}
