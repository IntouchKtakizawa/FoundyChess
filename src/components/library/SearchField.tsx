import { CircleHelp, Search, X } from "lucide-react";
import { useId, useState } from "react";
import { IconButton } from "@/components/ui";
import { removeWord, SYNTAX, type Query } from "@/features/games/filter";

/** The search text itself, with its syntax one click away. */
export function SearchField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [help, setHelp] = useState(false);
  const id = useId();
  return (
    <div className="library-search">
      <div className="flex items-center gap-1">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search games</span>
          <Search
            size={15}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint"
          />
          <input
            type="search"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="Player, opening, or acc:<70 result:loss"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="field min-h-11 pl-9 text-sm"
          />
        </label>
        <IconButton
          label="Search syntax"
          icon={CircleHelp}
          aria-expanded={help}
          aria-controls={id}
          onClick={() => setHelp((open) => !open)}
        />
      </div>
      {help && (
        <section
          id={id}
          aria-label="Search syntax"
          className="mt-2 rounded-lg border border-line bg-surface p-3 text-[0.8125rem]"
        >
          <p className="mb-2 text-muted">
            Write several terms with spaces between them; a game has to match
            them all. A game that lacks the information, for example one without
            a review or a rating, is never matched by a term that asks for it.
            Click an example to add it.
          </p>
          <dl className="grid gap-x-6 md:grid-cols-2">
            {SYNTAX.map(({ example, meaning }) => (
              <div
                key={example}
                className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-baseline gap-2 border-t border-line py-1.5"
              >
                <dt>
                  <button
                    type="button"
                    onClick={() => onChange(`${value.trim()} ${example}`.trim())}
                    className="min-h-6 rounded font-mono text-[0.75rem] [font-variant-ligatures:none] text-accent-text hover:underline pointer-coarse:min-h-11"
                  >
                    {example}
                  </button>
                </dt>
                <dd className="text-muted">{meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}

/** What the search text means, one chip per term, and what was not understood. */
export function ActiveFilters({
  text,
  query,
  onChange,
}: {
  text: string;
  query: Query;
  onChange: (value: string) => void;
}) {
  if (!query.terms.length && !query.problems.length) return null;
  return (
    <div className="mt-2.5 space-y-2">
      {query.terms.length > 0 && (
        <ul aria-label="Active filters" className="flex flex-wrap gap-1.5">
          {query.terms.map((term, index) => (
            <li key={`${index}:${term.raw}`}>
              <button
                type="button"
                aria-label={`Remove filter: ${term.label}`}
                title={term.raw}
                onClick={() => onChange(removeWord(text, term.raw))}
                className="inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-md border border-line-strong bg-raised px-2 text-[0.8125rem] hover:border-muted pointer-coarse:min-h-11"
              >
                <span className="truncate">{term.label}</span>
                <X size={13} aria-hidden className="shrink-0 text-muted" />
              </button>
            </li>
          ))}
          {query.terms.length > 1 && (
            <li>
              <button
                type="button"
                onClick={() => onChange("")}
                className="min-h-7 rounded-md px-2 text-[0.8125rem] text-muted hover:text-text pointer-coarse:min-h-11"
              >
                Clear all
              </button>
            </li>
          )}
        </ul>
      )}
      {query.problems.length > 0 && (
        <div role="status" aria-label="Search terms not applied" className="text-[0.8125rem] text-muted">
          <ul>
            {query.problems.map((problem, index) => (
              <li key={`${index}:${problem.raw}`}>
                Not applied:{" "}
                <code className="font-mono text-neg">{problem.raw}</code>.{" "}
                {problem.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
