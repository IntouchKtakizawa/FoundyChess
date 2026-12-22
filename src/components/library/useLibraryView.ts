import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "react-router";
import { readView, viewParams, type Sort } from "@/features/games/filter";

/** Browsers allow only so many address changes in a short time, so typing is written after a pause. */
const WRITE_AFTER = 300;

/** Search text and order of the library. Both live in the address, so a view can be bookmarked and Back returns to it. */
export function useLibraryView() {
  const [params, setParams] = useSearchParams();
  const { query: inAddress, sort } = readView(params);
  const [query, setQuery] = useState(inAddress);
  const written = useRef(inAddress);

  const write = useCallback(
    (text: string, order: Sort) => {
      written.current = text.trim();
      setParams(
        (current) => {
          // The import drawer keeps its own values in the address.
          const next = new URLSearchParams(current);
          next.delete("q");
          next.delete("sort");
          for (const [name, value] of viewParams({ query: text, sort: order })) next.set(name, value);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // A link or the Back button changed the address: the field follows.
  useEffect(() => {
    if (inAddress === written.current) return;
    written.current = inAddress;
    setQuery(inAddress);
  }, [inAddress]);
  useEffect(() => {
    if (query.trim() === written.current) return;
    const timer = setTimeout(() => write(query, sort), WRITE_AFTER);
    return () => clearTimeout(timer);
  }, [query, sort, write]);

  return { query, setQuery, sort, setSort: (next: Sort) => write(query, next) };
}

const VIEW_KEY = "foundychess:games-view";
export type Layout = "table" | "compact" | "detailed";

/** The layout chosen on this device, or null when nobody chose one. */
function savedLayout(): Layout | null {
  try {
    const value = localStorage.getItem(VIEW_KEY);
    return value === "table" || value === "compact" || value === "detailed" ? value : null;
  } catch {
    return null;
  }
}

const WIDE = "(min-width: 52rem)";
const media = () => (typeof window.matchMedia === "function" ? window.matchMedia(WIDE) : null);
const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      const list = media();
      list?.addEventListener("change", changed);
      return () => list?.removeEventListener("change", changed);
    },
    () => media()?.matches ?? false,
  );

/** Without a saved choice: the table where it fits, otherwise the list. A saved choice always wins, except that a table is never squeezed onto a phone. */
export function useLayout() {
  const wide = useWide();
  const [saved, setSaved] = useState(savedLayout);
  const wanted = saved ?? "table";
  return {
    wide,
    layout: wanted === "table" && !wide ? ("compact" as const) : wanted,
    setLayout(next: Layout) {
      setSaved(next);
      try {
        localStorage.setItem(VIEW_KEY, next);
      } catch {
        // The choice then lasts for this visit only.
      }
    },
  };
}
