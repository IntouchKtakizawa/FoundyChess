import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Platform } from "@/features/imports/accounts";
import { cooldownLeft, onCooldown } from "@/features/imports/cooldown";

/** Runs one request at a time and cancels it when the form is used again or left. Rate limits are noted where requests are sent. */
export function useRequest() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  /** Resolves to null when the task failed or was cancelled, so a late reply is never shown. */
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
        const value = await task(own.signal);
        return own.signal.aborted ? null : value;
      } catch (reason) {
        if (!own.signal.aborted) {
          setError(
            reason instanceof Error
              ? reason
              : new Error("Something went wrong."),
          );
        }
        return null;
      } finally {
        if (controller.current === own) setBusy(false);
      }
    },
    [],
  );
  const cancel = useCallback(() => {
    controller.current?.abort();
    setBusy(false);
  }, []);
  return { busy, error, run, cancel };
}

/** Seconds left of a rate limit, counting down, whichever part of the app ran into it. */
export function useCooldown(site: Platform): number {
  return useSyncExternalStore(
    useCallback(
      (changed) => {
        let timer: ReturnType<typeof setInterval> | undefined;
        const start = () => {
          clearInterval(timer);
          if (cooldownLeft(site))
            timer = setInterval(() => {
              if (!cooldownLeft(site)) clearInterval(timer);
              changed();
            }, 500);
          changed();
        };
        start();
        const off = onCooldown(start);
        return () => {
          off();
          clearInterval(timer);
        };
      },
      [site],
    ),
    () => cooldownLeft(site),
  );
}
