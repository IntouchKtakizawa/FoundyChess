import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useRef, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import { IconButton } from "@/components/ui";
import { formatTimeControl, SPEED_LABELS } from "@/features/chess/library";
import {
  type GameFacts,
  type Sort,
  type SortColumn,
} from "@/features/games/filter";
import type { StoredGame } from "@/types";
import { cx, formatDate } from "@/utils";

const RESULT = {
  win: { word: "Won", tone: "text-pos" },
  draw: { word: "Drawn", tone: "text-muted" },
  loss: { word: "Lost", tone: "text-neg" },
} as const;

/** `first` is the direction a first click sorts in: the end of the scale people look for. */
const COLUMNS: {
  column: SortColumn;
  label: string;
  first: "asc" | "desc";
  className?: string;
  numeric?: boolean;
  title?: string;
}[] = [
  { column: "date", label: "Date", first: "desc" },
  { column: "opponent", label: "Opponent", first: "asc" },
  { column: "rating", label: "Rating", first: "desc", numeric: true, title: "Rating of the opponent" },
  { column: "result", label: "Result", first: "desc" },
  { column: "opening", label: "Opening", first: "asc" },
  { column: "control", label: "Control", first: "asc", className: "max-xl:hidden" },
  { column: "accuracy", label: "Accuracy", first: "desc", numeric: true, title: "Your accuracy in the review" },
  { column: "errors", label: "Errors", first: "desc", numeric: true, className: "max-xl:hidden", title: "Your inaccuracies, mistakes, missed opportunities and blunders" },
  { column: "moves", label: "Moves", first: "desc", numeric: true, className: "max-lg:hidden" },
];

const gameLink = (id: string) => `/analysis?game=${encodeURIComponent(id)}`;

export function GameTable({
  rows,
  sort,
  onSort,
  selected,
  onSelect,
  allCount,
  allSelected,
  onSelectAll,
  onDelete,
}: {
  rows: readonly GameFacts[];
  sort: Sort;
  onSort: (sort: Sort) => void;
  selected: ReadonlySet<string>;
  onSelect: (ids: readonly string[], on: boolean) => void;
  /** Every game the filters leave, also those not listed yet. */
  allCount: number;
  allSelected: boolean;
  onSelectAll: (on: boolean) => void;
  onDelete: (game: StoredGame) => void;
}) {
  const navigate = useNavigate();
  const last = useRef<number | null>(null);

  /** With Shift held, everything from the row clicked before follows this one. */
  const choose = (event: MouseEvent<HTMLInputElement>, index: number) => {
    const on = event.currentTarget.checked;
    const from = event.shiftKey && last.current !== null ? last.current : index;
    const [a, b] = [Math.min(from, index), Math.max(from, index)];
    last.current = index;
    onSelect(rows.slice(a, b + 1).map((row) => row.game.id), on);
  };

  return (
    <div className="scroll-thin overflow-x-auto">
      <table className="game-table">
        <caption className="sr-only">
          Your games. The column headings sort the table.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="w-9">
              <label className="game-check">
                <input
                  type="checkbox"
                  aria-label={`Select all ${allCount} games shown by the filters`}
                  className="size-4 accent-accent"
                  checked={allSelected}
                  ref={(node) => {
                    if (node) node.indeterminate = !allSelected && selected.size > 0;
                  }}
                  onChange={(event) => onSelectAll(event.target.checked)}
                />
              </label>
            </th>
            {COLUMNS.map((item) => {
              const active = sort.column === item.column;
              const Arrow = sort.descending ? ArrowDown : ArrowUp;
              return (
                <th
                  key={item.column}
                  scope="col"
                  aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}
                  className={cx(item.numeric && "text-right", item.className)}
                >
                  <button
                    type="button"
                    title={item.title}
                    className={cx(
                      "game-sort",
                      // The arrow goes to the left, so that the heading ends where its numbers end.
                      item.numeric && "flex-row-reverse",
                      active && "text-text",
                    )}
                    onClick={() =>
                      onSort({
                        column: item.column,
                        descending: active ? !sort.descending : item.first === "desc",
                      })
                    }
                  >
                    {item.label}
                    <Arrow size={12} aria-hidden className={active ? undefined : "invisible"} />
                  </button>
                </th>
              );
            })}
            <th scope="col" className="w-10">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const { game } = row;
            const names = `${game.white} vs ${game.black}`;
            const opponent = game.userSide === "w" ? game.black : game.userSide === "b" ? game.white : null;
            const result = row.result ? RESULT[row.result] : null;
            const checked = selected.has(game.id);
            return (
              <tr
                key={game.id}
                data-selected={checked || undefined}
                onClick={(event) => {
                  // A larger target for the mouse. The link in the row serves everyone else.
                  if ((event.target as Element).closest("a, button, label, input") || window.getSelection()?.toString()) return;
                  void navigate(gameLink(game.id));
                }}
              >
                <td>
                  <label className="game-check">
                    <input
                      type="checkbox"
                      aria-label={`Select ${names}`}
                      className="size-4 accent-accent"
                      checked={checked}
                      onClick={(event) => choose(event, index)}
                      // The click handler does the work: only it knows about the Shift key.
                      onChange={() => {}}
                    />
                  </label>
                </td>
                <td className="text-muted">
                  {game.playedAt ? formatDate(game.playedAt) : <span title="The PGN has no date">–</span>}
                </td>
                <td className="game-name">
                  <Link to={gameLink(game.id)} className="font-semibold hover:text-accent-text hover:underline">
                    {opponent ?? names}
                  </Link>
                  {game.userSide && (
                    <span className="ml-1.5 text-[0.75rem] text-muted">
                      as {game.userSide === "w" ? "White" : "Black"}
                    </span>
                  )}
                </td>
                <td className="text-right">{row.opponentRating ?? "–"}</td>
                <td className={cx("font-semibold", result?.tone ?? "text-muted")}>
                  {result?.word ?? (game.result === "*" ? "Open" : game.result === "1/2-1/2" ? "½–½" : game.result.replace("-", "–"))}
                </td>
                <td className="game-opening" title={game.opening?.name}>
                  {game.opening ? (
                    <>
                      <span className="mr-1.5 text-[0.75rem] text-muted">{game.opening.eco}</span>
                      {game.opening.name}
                    </>
                  ) : (
                    "–"
                  )}
                </td>
                <td className="text-muted max-xl:hidden">
                  {game.speed === "untimed" ? "–" : `${SPEED_LABELS[game.speed]} ${game.speed === "correspondence" ? "" : formatTimeControl(game.timeControl)}`}
                </td>
                <td className="text-right">
                  {row.accuracy !== null ? (
                    <span className="font-semibold">{row.accuracy.toFixed(1)}</span>
                  ) : (
                    <span className="text-muted" title={row.review ? "No accuracy for you in this review" : "Not reviewed"}>
                      –
                    </span>
                  )}
                </td>
                <td className="text-right max-xl:hidden">{row.errors ?? "–"}</td>
                <td className="text-right max-lg:hidden">{row.moves}</td>
                <td>
                  <IconButton
                    label={`Delete ${names}`}
                    icon={Trash2}
                    className="game-delete"
                    onClick={() => onDelete(game)}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
