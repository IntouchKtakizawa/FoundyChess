import { Card } from '@/components/ui'
import { NotEnough, ResultBar, TableBox } from './common'
import { percent, type Data } from './model'

/** Finished games for a score, and reviewed games for an accuracy. */
const MINIMUM = { games: 5, reviews: 3 } as const

/** Results by colour and by time control in one table. */
export function SplitsCard({ data }: { data: Data }) {
  const groups = [
    { name: 'Colour', rows: data.sides.filter((row) => row.games > 0).map((row) => ({ ...row, key: row.side as string, label: row.side === 'w' ? 'White' : 'Black' })) },
    { name: 'Time control', rows: data.speeds },
  ].filter((group) => group.rows.length)
  return (
    <Card title="By colour and time control">
      {groups.length ? (
        <>
        <TableBox label="Results by colour and time control">
          <thead>
            <tr>
              <th>Group</th>
              <th>Games</th>
              <th className="max-sm:hidden">W / D / L</th>
              <th className="w-28 max-sm:hidden">Results</th>
              <th>Score</th>
              <th>Accuracy</th>
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.name}>
              <tr>
                <th scope="rowgroup" colSpan={6} className="pt-3! text-text!">
                  {group.name}
                </th>
              </tr>
              {group.rows.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}</td>
                  <td>{row.games}</td>
                  <td className="max-sm:hidden">
                    {row.win} / {row.draw} / {row.loss}
                  </td>
                  <td className="max-sm:hidden">
                    <ResultBar row={row} thin />
                  </td>
                  <td>{row.games >= MINIMUM.games ? percent(row.score) : '–'}</td>
                  <td>{row.accuracy !== null && row.reviewed >= MINIMUM.reviews ? row.accuracy.toFixed(1) : '–'}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </TableBox>
        <p className="mt-2 text-[0.8125rem] text-muted">A score needs {MINIMUM.games} finished games, an accuracy {MINIMUM.reviews} reviewed games.</p>
        </>
      ) : (
        <NotEnough>No games in this selection.</NotEnough>
      )}
    </Card>
  )
}
