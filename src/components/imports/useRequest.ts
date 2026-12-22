import { useCallback, useEffect, useRef, useState } from "react";
import type { Platform } from "@/features/imports/accounts";
import { cooldownLeft, noteRateLimit } from "@/features/imports/cooldown";

/** Runs one request at a time and cancels it when the form is used again or left. */
export function useRequest(site: Platform) {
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
          noteRateLimit(site, reason);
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
    [site],
  );
  const cancel = useCallback(() => {
    controller.current?.abort();
    setBusy(false);
  }, []);
  return { busy, error, run, cancel };
}

/** Seconds left of a rate limit, counting down. */
export function useCooldown(site: Platform): number {
  const [tick, setTick] = useState(0);
  const left = cooldownLeft(site);
  useEffect(() => {
    if (!left) return;
    const timer = setTimeout(() => setTick((value) => value + 1), 1000);
    return () => clearTimeout(timer);
  }, [left, tick]);
  return left;
}
