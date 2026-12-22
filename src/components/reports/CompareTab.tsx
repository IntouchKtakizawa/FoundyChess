import type { Data } from './model'

/** Two games side by side. */
export function CompareTab({ data }: { data: Data }) {
  return <p>{data.own.length}</p>
}
