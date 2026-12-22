import { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "@/contexts/AccountContext";
import { useToast } from "@/contexts/ToastContext";
import { SOURCE_LABELS } from "@/features/chess/library";
import { savedAccounts, type Platform } from "@/features/imports/accounts";
import { cooldownLeft } from "@/features/imports/cooldown";
import { ImportError } from "@/features/imports/http";
import { lichessToken } from "@/features/imports/lichessAuth";
import { syncChessCom, syncLichess } from "@/features/imports/sync";
import { errorMessage, plural } from "@/utils";

export interface SyncFailure {
  site: Platform;
  message: string;
  signIn: boolean;
}

/**
 * Gets the games played since the last time, for the accounts used before, one site after the other.
 * Games are stored while they arrive. A site that fails does not cost the other's games.
 */
export function useGameSync() {
  const store = useStore();
  const notify = useToast();
  const [running, setRunning] = useState<{ site: Platform; added: number } | null>(null);
  const [failures, setFailures] = useState<SyncFailure[]>([]);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(async () => {
    if (controller.current && !controller.current.signal.aborted) return;
    const own = new AbortController();
    controller.current = own;
    const { signal } = own;
    const accounts = savedAccounts();
    const failed: SyncFailure[] = [];
    let total = 0;
    let more = false;
    setFailures([]);
    for (const site of ["chesscom", "lichess"] as const) {
      const username = accounts[site];
      if (!username || signal.aborted) continue;
      const left = cooldownLeft(site);
      if (left) {
        failed.push({ site, signIn: false, message: `${SOURCE_LABELS[site]} is limiting requests. Try again in ${plural(left, "second")}.` });
        continue;
      }
      setRunning({ site, added: total });
      const before = total;
      try {
        const report = await (site === "lichess" ? syncLichess : syncChessCom)(store, username, {
          token: lichessToken(),
          signal,
          onProgress: (added) => {
            total = before + added;
            if (!signal.aborted) setRunning({ site, added: total });
          },
        });
        if (!report.complete) more = true;
      } catch (error) {
        if (!signal.aborted) failed.push({ site, message: errorMessage(error), signIn: error instanceof ImportError && error.code === "sign-in" });
      }
    }
    if (controller.current === own) controller.current = null;
    setRunning(null);
    setFailures(failed);
    if (total) notify(`${plural(total, "new game")} added${signal.aborted ? ", then stopped" : more ? ". There are more: get new games again" : ""}`);
    else if (!failed.length && !signal.aborted) notify("No new games");
  }, [notify, store]);

  return { running, failures, run, stop: () => controller.current?.abort(), dismiss: () => setFailures([]) };
}
