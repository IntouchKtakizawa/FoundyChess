import { useState } from "react";
import { Button, Notice, Select } from "@/components/ui";
import { saveAccount, savedAccounts } from "@/features/imports/accounts";
import {
  fetchArchive,
  fetchArchives,
  type ArchiveMonth,
} from "@/features/imports/chesscom";
import type { RemoteGame } from "@/features/imports/types";
import { GamePicker } from "./GamePicker";
import { CooldownNote, Field, GamesSkeleton } from "./shared";
import { useCooldown, useRequest } from "./useRequest";

export function ChessComImport({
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
  const { busy, error, run } = useRequest("chesscom");
  const wait = useCooldown("chesscom");

  const openMonth = (next: ArchiveMonth, name: string) => {
    setMonth(next.url);
    setFound(null);
    void run((signal) => fetchArchive(next, name, signal)).then((result) => {
      if (result) setFound(result);
    });
  };
  const chosen = months?.find((item) => item.url === month);

  return (
    <div className="space-y-5">
      <form
        className="panel max-w-xl space-y-3 p-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (wait) return;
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
          disabled={!username.trim() || wait > 0}
        >
          Find games
        </Button>
      </form>
      {error && (
        <Notice
          tone="error"
          action={
            chosen && !busy ? (
              <Button
                size="sm"
                disabled={wait > 0}
                onClick={() => openMonth(chosen, player)}
              >
                Try again
              </Button>
            ) : undefined
          }
        >
          {error.message}
        </Notice>
      )}
      <CooldownNote seconds={wait} />
      {months && !months.length && (
        <Notice>{player} has no finished games on Chess.com.</Notice>
      )}
      {months && months.length > 0 && (
        <Select
          label="Month"
          value={month}
          disabled={busy || wait > 0}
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
          localFilters
        />
      )}
    </div>
  );
}
