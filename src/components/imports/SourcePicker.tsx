import {
  ClipboardPaste,
  Crown,
  Grid3x3,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { BoardStrip } from "@/components/ui/ChessArt";
import { hueStyle, IconTile, type Hue } from "@/components/ui";
import { cx } from "@/utils";

export type Tab = "lichess" | "chesscom" | "pgn" | "fen";

export const SOURCES: {
  value: Tab;
  label: string;
  note: string;
  icon: LucideIcon;
  hue: Hue;
}[] = [
  {
    value: "lichess",
    label: "Lichess",
    note: "Username or game link",
    icon: Crown,
    hue: "analysis",
  },
  {
    value: "chesscom",
    label: "Chess.com",
    note: "Username and month",
    icon: Grid3x3,
    hue: "train",
  },
  {
    value: "pgn",
    label: "PGN",
    note: "Paste text or a file",
    icon: ClipboardPaste,
    hue: "open",
  },
  {
    value: "fen",
    label: "FEN",
    note: "One position",
    icon: Zap,
    hue: "report",
  },
];

/** Four large source cards. They behave as tabs: the chosen one opens its form below. */
export function SourcePicker({
  value,
  onChange,
  compact,
}: {
  value: Tab;
  onChange: (value: Tab) => void;
  compact: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label="Where are your games?"
      className={cx(
        "mb-5 grid gap-3",
        compact ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-4",
      )}
    >
      {SOURCES.map((item) => {
        const active = value === item.value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            style={hueStyle(item.hue)}
            className={cx(
              "tactile group relative flex flex-col overflow-hidden rounded-2xl border text-left",
              active
                ? "ring-accent bg-raised"
                : "border-line bg-surface hover:border-line-strong",
            )}
          >
            <span
              aria-hidden
              className={cx(
                "relative block overflow-hidden bg-[color-mix(in_srgb,var(--hue)_14%,var(--well))]",
                compact ? "h-12" : "h-20 sm:h-24",
              )}
            >
              <BoardStrip
                className={cx(
                  "absolute inset-0 size-full opacity-40 transition-opacity group-hover:opacity-60",
                  active && "opacity-70",
                )}
                cols={10}
                rows={4}
              />
              <span className="absolute inset-0 bg-[linear-gradient(180deg,transparent,var(--surface))]" />
            </span>
            <span className="relative -mt-6 flex items-end gap-3 px-3.5 pb-3.5">
              <IconTile
                icon={item.icon}
                hue={item.hue}
                size={compact ? "md" : "lg"}
                solid
              />
              <span className="min-w-0 leading-tight">
                <span
                  className={cx(
                    "display block text-[0.9375rem]",
                    active && "text-accent-text",
                  )}
                >
                  {item.label}
                </span>
                <span className="mt-0.5 block text-[0.75rem] text-muted">
                  {item.note}
                </span>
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
