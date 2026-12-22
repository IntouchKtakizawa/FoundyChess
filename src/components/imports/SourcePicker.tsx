import {
  ClipboardPaste,
  Crown,
  Grid3x3,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { KeyboardEvent } from "react";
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

/** The four sources as tabs: arrow keys move between them, the chosen one opens its form below. */
export function SourcePicker({
  value,
  onChange,
  compact,
}: {
  value: Tab;
  onChange: (value: Tab) => void;
  compact: boolean;
}) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = SOURCES.findIndex((item) => item.value === value);
    const next = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: SOURCES.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const item = SOURCES[(next + SOURCES.length) % SOURCES.length]!;
    onChange(item.value);
    event.currentTarget
      .querySelector<HTMLElement>(`#import-tab-${item.value}`)
      ?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label="Where are your games?"
      onKeyDown={move}
      className={cx(
        "mb-5 grid grid-cols-2 gap-2",
        !compact && "lg:grid-cols-4",
      )}
    >
      {SOURCES.map((item) => {
        const active = value === item.value;
        const Icon = item.icon;
        return (
          <button
            key={item.value}
            id={`import-tab-${item.value}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls="import-tabpanel"
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.value)}
            className={cx(
              "flex min-h-14 min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors",
              active
                ? "ring-accent bg-raised"
                : "border-line bg-surface hover:border-line-strong",
            )}
          >
            <Icon
              size={18}
              aria-hidden
              className={cx(
                "shrink-0",
                active ? "text-accent-text" : "text-muted",
              )}
            />
            <span className="min-w-0 leading-tight">
              <span className="block text-[0.9375rem] font-semibold">
                {item.label}
              </span>
              <span className="mt-0.5 block text-[0.75rem] text-muted">
                {item.note}
              </span>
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
