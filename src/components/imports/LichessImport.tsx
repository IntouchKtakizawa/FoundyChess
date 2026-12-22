import { ExternalLink, Link2, Unplug } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Button, Notice, Select } from "@/components/ui";
import { PlatformBadge } from "@/components/ui/Avatar";
import { useStore } from "@/contexts/AccountContext";
import { useToast } from "@/contexts/ToastContext";
import { SPEED_LABELS } from "@/features/chess/library";
import { dayRange } from "@/features/games/view";
import { saveAccount, savedAccounts } from "@/features/imports/accounts";
import { cacheKey, MINUTE, remembered } from "@/features/imports/cache";
import { ImportError } from "@/features/imports/http";
import {
  fetchLichessGame,
  fetchLichessGames,
  fetchLichessProfile,
  lichessGameId,
  LICHESS_SPEEDS,
  type LichessFilters,
  type LichessPage,
  type LichessProfile,
} from "@/features/imports/lichess";
import { authorizeUrl, lichessToken } from "@/features/imports/lichessAuth";
import { importGames } from "@/features/imports/save";
import type { RemoteGame } from "@/features/imports/types";
import type { Side, Speed } from "@/types";
import { cx, errorMessage, plural } from "@/utils";
import { GamePicker } from "./GamePicker";
import { CooldownNote, Field, GamesSkeleton } from "./shared";
import { useCooldown, useRequest } from "./useRequest";

interface FilterForm {
  speed: Speed | "";
  rated: "" | "yes" | "no";
  side: Side | "";
  from: string;
  to: string;
}

const NO_FILTERS: FilterForm = {
  speed: "",
  rated: "",
  side: "",
  from: "",
  to: "",
};

/** What was asked for, kept apart from the form so that typing does not relabel the results. */
interface Search {
  key: number;
  player: string;
  max: number;
  filters: LichessFilters;
  filtered: boolean;
  profile: LichessProfile | null;
  games: RemoteGame[];
  skipped: number;
  next: number | null;
}

function ConnectLichess() {
  const [busy, setBusy] = useState(false);
  const notify = useToast();
  return (
    <Button
      variant="ghost"
      icon={ExternalLink}
      busy={busy}
      onClick={async () => {
        setBusy(true);
        try {
          window.location.assign(await authorizeUrl());
        } catch (error) {
          setBusy(false);
          notify(errorMessage(error), { tone: "error" });
        }
      }}
    >
      Connect Lichess
    </Button>
  );
}

const toQuery = (form: FilterForm): LichessFilters => ({
  ...(form.speed ? { speed: form.speed } : {}),
  ...(form.rated ? { rated: form.rated === "yes" } : {}),
  ...(form.side ? { side: form.side } : {}),
  ...dayRange(form.from, form.to),
});

export function LichessImport({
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
  const [form, setForm] = useState<FilterForm>(NO_FILTERS);
  const [search, setSearch] = useState<Search | null>(null);
  const searches = useRef(0);
  const list = useRequest();
  const single = useRequest();
  const wait = useCooldown("lichess");
  const store = useStore();
  const notify = useToast();
  const navigate = useNavigate();

  const active = Object.values(form).filter(Boolean).length;
  const backwards = Boolean(form.from && form.to && form.from > form.to);
  const set = <K extends keyof FilterForm>(key: K, value: FilterForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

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
    try {
      const { ids } = await importGames(store, [game]);
      void navigate(`/analysis?game=${encodeURIComponent(ids[0]!)}`);
    } catch (error) {
      notify(errorMessage(error), { tone: "error" });
    }
  };

  const submitSearch = async (event: FormEvent) => {
    event.preventDefault();
    if (wait || backwards) return;
    const player = username.trim();
    const filters = toQuery(form);
    const key = (searches.current += 1);
    setSearch(null);
    const result = await list.run(async (signal) => {
      const token = lichessToken();
      // One request at a time, as Lichess asks. The profile also tells a missing player apart.
      const profile = await remembered(
        cacheKey("lichess", "profile", player.toLowerCase(), Boolean(token)),
        5 * MINUTE,
        () => fetchLichessProfile(player, { token, signal }),
      ).catch((error: unknown) => {
        if (
          signal.aborted ||
          (error instanceof ImportError &&
            (error.code === "not-found" || error.code === "rate-limited"))
        )
          throw error;
        return null; // Ratings are extra: the games can still be listed.
      });
      if (profile?.closed)
        throw new ImportError(
          "not-found",
          `The Lichess account "${profile.username}" is closed, so its games are not listed.`,
        );
      const start: Search = {
        key,
        player: profile?.username ?? player,
        max,
        filters,
        filtered: active > 0,
        profile,
        games: [],
        skipped: 0,
        next: null,
      };
      const page = await remembered(
        cacheKey("lichess", "games", player.toLowerCase(), Boolean(token), max, JSON.stringify(filters)),
        2 * MINUTE,
        () =>
          fetchLichessGames(player, {
            max,
            token,
            filters,
            signal,
            onPart: (part) => !signal.aborted && append(part, start),
          }),
      );
      return { ...start, ...page };
    });
    if (!result) return;
    saveAccount("lichess", player);
    setSearch(result);
  };

  /** Adds games to the search they belong to, leaving out those already listed. `start` opens a new list. */
  const append = (part: LichessPage, start: Search) =>
    setSearch((current) => {
      const list = current ?? start;
      if (list.key !== start.key) return current;
      const seen = new Set(list.games.map((game) => game.externalId));
      return {
        ...list,
        games: [
          ...list.games,
          ...part.games.filter((game) => !seen.has(game.externalId)),
        ],
        skipped: list.skipped + part.skipped,
        next: part.next,
      };
    });

  const loadOlder = async () => {
    if (!search || search.next === null || wait) return;
    const { player, max: size, filters, next } = search;
    const page = await list.run((signal) =>
      fetchLichessGames(player, {
        max: size,
        token: lichessToken(),
        filters,
        before: next,
        signal,
        onPart: (part) => !signal.aborted && append(part, search),
      }),
    );
    // The games came in parts. Only now is it known whether there are older ones.
    if (page)
      setSearch((current) =>
        current?.key === search.key ? { ...current, next: page.next } : current,
      );
  };

  const needsSignIn = (error: Error | null) =>
    error instanceof ImportError && error.code === "sign-in";

  const older = search && (
    <div className="space-y-2">
      {list.error && <Notice tone="error">{list.error.message}</Notice>}
      {needsSignIn(list.error) && <ConnectLichess />}
      <CooldownNote seconds={wait} />
      {list.busy && (
        <p role="status" className="text-center text-[0.8125rem] text-muted">
          Games are still arriving. Those listed can be used already.
        </p>
      )}
      {search.next !== null ? (
        <Button
          className="w-full"
          busy={list.busy}
          disabled={wait > 0}
          onClick={() => void loadOlder()}
        >
          Load older games
        </Button>
      ) : (
        search.games.length > 0 && (
          <p className="text-center text-[0.8125rem] text-muted">
            No older games{search.filtered ? " match these filters" : ""}.
          </p>
        )
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div
        className={cx(
          "grid items-start gap-5",
          !compact && "lg:grid-cols-2",
        )}
      >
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
            disabled={!link.trim() || wait > 0}
          >
            Open game
          </Button>
        </form>
        <form
          className="panel space-y-3 p-4"
          onSubmit={(event) => void submitSearch(event)}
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
          <details className="rounded-lg border border-line px-3">
            <summary className="min-h-10 cursor-pointer content-center text-sm font-medium">
              Filters{active ? ` (${active})` : ""}
            </summary>
            <div className="grid gap-3 pb-3 min-[22rem]:grid-cols-2">
              <Select
                label="Time control"
                value={form.speed}
                onChange={(event) =>
                  set("speed", event.target.value as FilterForm["speed"])
                }
              >
                <option value="">Any</option>
                {LICHESS_SPEEDS.map((speed) => (
                  <option key={speed} value={speed}>
                    {SPEED_LABELS[speed]}
                  </option>
                ))}
              </Select>
              <Select
                label="Rated"
                value={form.rated}
                onChange={(event) =>
                  set("rated", event.target.value as FilterForm["rated"])
                }
              >
                <option value="">Any</option>
                <option value="yes">Rated only</option>
                <option value="no">Casual only</option>
              </Select>
              <Select
                label="Player's colour"
                value={form.side}
                onChange={(event) =>
                  set("side", event.target.value as FilterForm["side"])
                }
              >
                <option value="">Either</option>
                <option value="w">White</option>
                <option value="b">Black</option>
              </Select>
              {(["from", "to"] as const).map((key) => (
                <Field key={key} label={key === "from" ? "From" : "To"}>
                  <input
                    type="date"
                    value={form[key]}
                    min="2013-01-01"
                    onChange={(event) => set(key, event.target.value)}
                    className="field min-h-10 min-w-0 text-sm"
                  />
                </Field>
              ))}
              {active > 0 && (
                <Button variant="ghost" onClick={() => setForm(NO_FILTERS)}>
                  Clear filters
                </Button>
              )}
            </div>
          </details>
          {backwards && (
            <Notice tone="error">The start date is after the end date.</Notice>
          )}
          {!search && list.error && (
            <Notice tone="error">{list.error.message}</Notice>
          )}
          {!search && <CooldownNote seconds={wait} />}
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="primary"
              busy={list.busy && !search}
              disabled={!username.trim() || wait > 0 || backwards}
            >
              Find games
            </Button>
            {list.busy && (
              <Button variant="ghost" onClick={list.cancel}>
                Cancel
              </Button>
            )}
            {connected ? (
              <>
                <Button variant="ghost" icon={Unplug} onClick={onDisconnect}>
                  Disconnect Lichess
                </Button>
                {!search && needsSignIn(list.error) && <ConnectLichess />}
              </>
            ) : (
              <ConnectLichess />
            )}
          </div>
          {!connected && (
            <p className="text-[0.8125rem] text-muted">
              Lichess may list a player's games only to connected accounts. You
              sign in on lichess.org, and FoundyChess never sees your password.
              One game by its link works without that.
            </p>
          )}
        </form>
      </div>
      {list.busy && !search && <GamesSkeleton />}
      {search && (
        <div className="space-y-3">
          {search.profile && <Ratings profile={search.profile} />}
          {search.games.length || search.skipped || search.next !== null ? (
            <GamePicker
              key={search.key}
              games={search.games}
              skipped={search.skipped}
              player={search.player}
              compact={compact}
              onImported={onImported}
              showRating={!search.profile?.ratings.length}
              more={older}
            />
          ) : (
            <Notice>
              {search.filtered
                ? `No games by ${search.player} match these filters.`
                : `${search.player} has no games on Lichess.`}
            </Notice>
          )}
        </div>
      )}
    </div>
  );
}

function Ratings({ profile }: { profile: LichessProfile }) {
  return (
    <section
      aria-label="Current Lichess ratings"
      className="panel space-y-3 p-4"
    >
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        {profile.title && (
          <span className="text-accent-text">{profile.title}</span>
        )}
        <span className="min-w-0 truncate">{profile.username}</span>
        <PlatformBadge source="lichess" />
      </p>
      {profile.ratings.length ? (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {profile.ratings.map((item) => (
            <div key={item.speed}>
              <dt className="text-[0.75rem] text-muted">
                {SPEED_LABELS[item.speed]}
              </dt>
              <dd className="font-mono text-lg font-semibold">
                {item.rating}
                {item.provisional && (
                  <abbr title="Provisional rating" className="no-underline">
                    ?
                  </abbr>
                )}
              </dd>
              <dd className="text-[0.75rem] text-muted">
                {plural(item.games, "game")}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted">No ratings yet.</p>
      )}
    </section>
  );
}
