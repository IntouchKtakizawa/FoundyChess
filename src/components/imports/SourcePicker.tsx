import {
  ClipboardPaste,
  Crown,
  Grid3x3,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { cx } from "@/utils";

export type Tab = "lichess" | "chesscom" | "pgn" | "fen";

export const SOURCES: {
  value: Tab;
  label: string;
  note: string;
  icon: LucideIcon;
}[] = [
  {
    value: "lichess",
    label: "Lichess",
    note: "Username or game link",
    icon: Crown,
  },
  {
    value: "chesscom",
    label: "Chess.com",
    note: "Username and month",
    icon: Grid3x3,
  },
  {
    value: "pgn",
    label: "PGN",
    note: "Paste text or a file",
    icon: ClipboardPaste,
  },
  {
    value: "fen",
    label: "FEN",
    note: "One position",
    icon: Zap,
  },
];

/** Use the rendered grid for vertical keyboard travel, including in the drawer. */
export function SourcePicker({
  value, onChange, compact, panelId,
}: {
  value: Tab;
  onChange: (value: Tab) => void;
  compact: boolean;
  panelId: string;
}) {
  return (
    <div
      role="tablist"
      aria-label="Where are your games?"
      className={cx("ui-sources mb-6 grid grid-cols-2 gap-1 rounded-xl border bg-well p-1", !compact && "lg:grid-cols-4")}
    >
      {SOURCES.map((item, index) => {
        const active = value === item.value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            id={panelId + item.value}
            aria-controls={panelId}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(event) => {
              const group = event.currentTarget.parentElement!;
              const columns = getComputedStyle(group).gridTemplateColumns.split(" ").length;
              const count = SOURCES.length;
              const moves: Record<string, number> = {
                ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: count - 1,
              };
              if (columns < count) {
                moves.ArrowUp = index - columns;
                moves.ArrowDown = index + columns;
              }
              const next = moves[event.key];
              if (next === undefined) return;
              event.preventDefault();
              const selected = SOURCES[(next + count) % count]!.value;
              onChange(selected);
              document.getElementById(panelId + selected)?.focus();
            }}
            className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-3 text-left sm:gap-3 sm:px-3"
          >
            <item.icon aria-hidden size={18} className="shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{item.label}</span>
              <span className="mt-0.5 block text-xs text-muted">{item.note}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A numbered heading that tells the user where they are in the three steps. */
export function StepHeading({
  step,
  children,
  hint,
}: {
  step: number;
  children: string;
  hint?: string;
}) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span
        aria-hidden
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft font-mono text-[0.8125rem] font-bold text-accent-text"
      >
        {step}
      </span>
      <div className="min-w-0">
        <h2 className="display text-base">{children}</h2>
        {hint && <p className="text-[0.8125rem] text-muted">{hint}</p>}
      </div>
    </div>
  );
}
