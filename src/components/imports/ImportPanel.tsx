import { FileUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button, buttonClass, Notice, ProgressBar } from "@/components/ui";
import { SOURCES, SourcePicker, StepHeading, type Tab } from "./SourcePicker";
import { ChessComImport } from "./ChessComImport";
import { LichessImport } from "./LichessImport";
import { Field } from "./shared";
import { useStore } from "@/contexts/AccountContext";
import { useToast } from "@/contexts/ToastContext";
import {
  decodePgn,
  FILE_LIMIT,
  readPgnFile,
  type PgnFileReport,
} from "@/features/chess/pgn";
import { checkFen } from "@/features/chess/position";
import { sideOf } from "@/features/imports/lichess";
import {
  completeLichessSignIn,
  disconnectLichess,
  lichessToken,
} from "@/features/imports/lichessAuth";
import { importGames } from "@/features/imports/save";
import { errorMessage, plural } from "@/utils";

export function ImportPanel({
  compact = false,
  onImported,
}: {
  compact?: boolean;
  onImported?: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(
    () =>
      SOURCES.find((item) => item.value === params.get("from"))?.value ??
      "lichess",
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
      <SourcePicker value={tab} onChange={setTab} compact={compact} panelId="import-tabpanel" />
      {signInError && (
        <div className="mb-4">
          <Notice tone="error">{signInError}</Notice>
        </div>
      )}
      <StepHeading step={2} hint={STEP2[tab].hint}>
        {STEP2[tab].title}
      </StepHeading>
      <div
        role="tabpanel"
        id="import-tabpanel"
        aria-labelledby={`import-tabpanel${tab}`}
      >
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
        {tab === "pgn" && <PgnImport />}
        {tab === "fen" && <FenImport />}
      </div>
    </div>
  );
}

const STEP2: Record<Tab, { title: string; hint: string }> = {
  lichess: {
    title: "Find your Lichess games",
    hint: "Open one game by link, or search a player's games.",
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

function PgnImport() {
  const store = useStore();
  const notify = useToast();
  const navigate = useNavigate();
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [report, setReport] = useState<
    | (PgnFileReport & {
        added: number;
        duplicates: number;
        stopped: boolean;
        /** Set when the text held one game that was already stored. */
        only?: string;
      })
    | null
  >(null);

  const run = async (source: string) => {
    setBusy(true);
    setReport(null);
    try {
      const controller = new AbortController();
      request.current = controller;
      let added = 0;
      let duplicates = 0;
      let first: string | undefined;
      const read = await readPgnFile(source, {
        signal: controller.signal,
        onProgress: (done, total) => setProgress({ done, total }),
        onGames: async (trees) => {
          const result = await importGames(
            store,
            trees.map((tree) => ({
              source: "pgn" as const,
              tree,
              userSide: sideOf(
                name.trim() || null,
                tree.headers.White ?? "",
                tree.headers.Black ?? "",
              ),
            })),
          );
          added += result.added.length;
          duplicates += result.duplicates;
          first ??= result.ids[0];
        },
      });
      const single = read.total === 1 && !read.errors.length;
      if (single && added && first) {
        notify("Game added to your library");
        if (mounted.current)
          void navigate(`/analysis?game=${encodeURIComponent(first)}`);
        return;
      }
      setReport({
        ...read,
        added,
        duplicates,
        stopped: controller.signal.aborted,
        only: single ? first : undefined,
      });
      // The report is on the page that started the import. Elsewhere, say it briefly.
      if (!mounted.current) notify(`${plural(added, "game")} added to your library`);
    } catch (error) {
      notify(errorMessage(error), { tone: "error" });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };
  return (
    <form
      className="panel grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
      onSubmit={(event) => {
        event.preventDefault();
        void run(text);
      }}
    >
      <Field
        label="PGN text"
        hint={`One game or a whole file, up to ${FILE_LIMIT.toLocaleString("en")} games at a time. Comments, clocks, glyphs and variations are kept.`}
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
              if (!chosen) return;
              try {
                await run(decodePgn(await chosen.arrayBuffer()));
              } catch {
                notify("This file could not be read. Choose it again.", {
                  tone: "error",
                });
              }
            }}
          />
        </div>
        {busy && progress && progress.total > 1 && (
          <div className="space-y-2">
            <ProgressBar
              value={progress.done / progress.total}
              label="Reading games"
            />
            <div className="flex items-center justify-between gap-3">
              <p className="text-[0.8125rem] text-muted tabular-nums">
                {progress.done.toLocaleString("en")} of{" "}
                {plural(progress.total, "game")} read
              </p>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => request.current?.abort()}
              >
                Stop
              </Button>
            </div>
          </div>
        )}
      </div>
      {report && (
        <div className="lg:col-span-2">
          <Notice
            tone={report.errors.length ? "error" : "info"}
            action={
              report.only ? (
                <Link
                  to={`/analysis?game=${encodeURIComponent(report.only)}`}
                  className={buttonClass("secondary", "sm")}
                >
                  Analyze game
                </Link>
              ) : report.added > 0 ? (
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
            {report.stopped && (
              <p>
                Stopped after {plural(report.read, "game")} of {report.total}.
                Import the file again to go on: games already here are skipped.
              </p>
            )}
            {!report.stopped && report.total > report.read && (
              <p>
                The file holds {plural(report.total, "game")}. Only the first{" "}
                {report.read.toLocaleString("en")} were read. Split the file to
                import the rest.
              </p>
            )}
            {report.withEvals > 0 && (
              <p>
                {plural(report.withEvals, "game")} came with engine evaluations
                from the file. They stay in the PGN and are not used as a
                FoundyChess review.
              </p>
            )}
            {report.errors.length > 0 && (
              <>
                <p className="mt-1.5 font-medium">
                  {plural(report.errors.length, "game")} could not be read:
                </p>
                <BrokenGames errors={report.errors.slice(0, 5)} />
                {report.errors.length > 5 && (
                  <details>
                    <summary className="min-h-9 cursor-pointer content-center font-medium pointer-coarse:min-h-11">
                      Show the other {report.errors.length - 5}
                    </summary>
                    <BrokenGames errors={report.errors.slice(5)} />
                  </details>
                )}
              </>
            )}
          </Notice>
        </div>
      )}
    </form>
  );
}

function BrokenGames({ errors }: { errors: PgnFileReport["errors"] }) {
  return (
    <ul className="scroll-thin max-h-60 overflow-y-auto">
      {errors.map((item) => (
        <li key={item.index} className="py-0.5">
          Game {item.index}
          {item.title && ` (${item.title})`}: {item.message}
        </li>
      ))}
    </ul>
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
