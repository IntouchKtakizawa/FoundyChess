import { useId, useMemo, useState, type InputHTMLAttributes } from "react";
import { Select } from "@/components/ui";
import { SOURCE_LABELS, SPEED_LABELS } from "@/features/chess/library";
import {
  ENDING_LABELS,
  rangeFields,
  rangeValue,
  setTerm,
  termValue,
} from "@/features/games/filter";
import { openingFamily } from "@/features/stats/aggregate";
import type { StoredGame } from "@/types";
import { cx } from "@/utils";

type Options = readonly (readonly [value: string, label: string])[];

const SOURCES: Options = Object.entries(SOURCE_LABELS);
const SPEEDS: Options = Object.entries(SPEED_LABELS);
const ENDINGS: Options = Object.entries(ENDING_LABELS);
const SIDES: Options = [
  ["white", "White"],
  ["black", "Black"],
];
const STATES: Options = [
  ["reviewed", "Reviewed"],
  ["unreviewed", "Not reviewed"],
  ["unconverted", "Winning position not won"],
  ["unfinished", "Unfinished"],
];
const CLASSES: Options = [
  ["brilliant", "A brilliant move"],
  ["great", "A great move"],
  ["blunder", "A blunder"],
  ["mistake", "A mistake"],
  ["missed", "A missed opportunity"],
];

/** An input that keeps what is being typed, and takes over a value changed elsewhere. */
function Draft({
  label,
  value,
  onCommit,
  className,
  ...rest
}: {
  label: string;
  value: string;
  onCommit: (value: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value !== draft.trim()) setDraft(value);
  }
  return (
    <input
      {...rest}
      aria-label={label}
      value={draft}
      onChange={(event) => {
        setDraft(event.target.value);
        onCommit(event.target.value);
      }}
      className={cx("field min-h-10 min-w-0 text-sm", className)}
    />
  );
}

const caption = "mb-1 block text-sm text-muted";

/** The same filters as in the search text, as ordinary controls. Every change is written into that text. */
export function FilterPanel({
  text,
  onChange,
  games,
}: {
  text: string;
  onChange: (value: string) => void;
  games: readonly StoredGame[];
}) {
  const list = useId();
  const families = useMemo(
    () =>
      [
        ...new Set(
          games.flatMap((game) =>
            game.opening ? [openingFamily(game.opening.name)] : [],
          ),
        ),
      ].sort(),
    [games],
  );
  const set = (key: string) => (value: string) =>
    onChange(setTerm(text, key, value));

  const choice = (key: string, label: string, any: string, options: Options) => {
    const value = termValue(text, key).toLowerCase();
    const listed = !value || options.some(([option]) => option === value);
    return (
      <Select
        label={label}
        value={listed ? value : "typed"}
        onChange={(event) => set(key)(event.target.value)}
      >
        <option value="">{any}</option>
        {!listed && (
          <option value="typed" disabled>
            {value}
          </option>
        )}
        {options.map(([option, name]) => (
          <option key={option} value={option}>
            {name}
          </option>
        ))}
      </Select>
    );
  };
  const words = (key: string, label: string, placeholder: string, extra?: object) => (
    <div>
      <span aria-hidden className={caption}>
        {label}
      </span>
      <Draft
        label={label}
        value={termValue(text, key)}
        onCommit={set(key)}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        {...extra}
      />
    </div>
  );
  const range = (key: string, label: string, hint?: string) => {
    const { min, max } = rangeFields(termValue(text, key));
    return (
      <div role="group" aria-label={label}>
        <span aria-hidden className={caption} title={hint}>
          {label}
        </span>
        <div className="flex items-center gap-1.5">
          <Draft
            type="number"
            inputMode="numeric"
            label={`${label}, lowest`}
            placeholder="from"
            value={min}
            onCommit={(value) => set(key)(rangeValue(value, max))}
          />
          <Draft
            type="number"
            inputMode="numeric"
            label={`${label}, highest`}
            placeholder="to"
            value={max}
            onCommit={(value) => set(key)(rangeValue(min, value))}
          />
        </div>
      </div>
    );
  };
  const day = (key: string, label: string) => {
    const value = termValue(text, key);
    return (
      <label className="block">
        <span className={caption}>{label}</span>
        <input
          type="date"
          value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ""}
          onChange={(event) => set(key)(event.target.value)}
          className="field min-h-10 min-w-0 text-sm"
        />
      </label>
    );
  };

  return (
    <section
      aria-label="Filters"
      className="mt-2.5 rounded-lg border border-line bg-surface p-3"
    >
      <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 min-[24rem]:grid-cols-2 md:grid-cols-4 xl:grid-cols-6">
        {words("vs", "Opponent", "Name")}
        {words("opening", "Opening", "Name", { list })}
        {words("eco", "ECO code", "B90, B9 or B90-B99")}
        {choice("side", "Your colour", "Either", SIDES)}
        {choice("speed", "Time control", "All time controls", SPEEDS)}
        {choice("site", "Source", "All sources", SOURCES)}
        {range("opp", "Opponent rating")}
        {range("diff", "Rating difference", "Opponent's rating minus yours")}
        {range("acc", "Your accuracy")}
        {range("moves", "Number of moves")}
        {day("from", "Played from")}
        {day("until", "Played to")}
        {choice("is", "Review state", "Any", STATES)}
        {choice("has", "Contains", "Any moves", CLASSES)}
        {choice("ending", "Ended by", "Any ending", ENDINGS)}
      </div>
      <datalist id={list}>
        {families.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <p className="mt-2.5 text-[0.8125rem] text-muted">
        Rating difference is the opponent's rating minus yours. Accuracy and
        contents need a review, and dates leave out games without one. How a
        game ended comes from its PGN; Lichess does not say whether a game that
        ended normally was resigned.
      </p>
    </section>
  );
}
