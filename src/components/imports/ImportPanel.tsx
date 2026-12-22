import { FileUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button, buttonClass, Notice } from "@/components/ui";
import { SOURCES, SourcePicker, StepHeading, type Tab } from "./SourcePicker";
import { ChessComImport } from "./ChessComImport";
import { LichessImport } from "./LichessImport";
import { Field } from "./shared";
import { useStore } from "@/contexts/AccountContext";
import { useToast } from "@/contexts/ToastContext";
import { parsePgnBatch } from "@/features/chess/pgn";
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
  const [report, setReport] = useState<{
    added: number;
    duplicates: number;
    errors: { index: number; message: string }[];
    /** Set when the text held one game that was already stored. */
    only?: string;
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
        only:
          result.ids.length === 1 && !batch.errors.length
            ? result.ids[0]
            : undefined,
      });
    } catch (error) {
      notify(errorMessage(error), { tone: "error" });
    } finally {
      setBusy(false);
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
