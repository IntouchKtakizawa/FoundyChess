import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { buttonClass, Card } from '@/components/ui'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import { byStrength, frequentOpponents, OPPONENT_MINIMUM, opponentPools, surprises, type StrengthRow, type Surprise } from '@/features/stats/opponents'
import { formatDate, plural } from '@/utils'
import { Facts, gameLink, Method, NotEnough, ResultBar, signed, TableBox, textLink } from './common'
import { percent, type Data } from './model'

/** Actual score as a bar and the expected score as a mark on the same 0 to 100% track. */
function ScoreTrack({ row }: { row: StrengthRow }) {
  return (
    <span aria-hidden className="relative block h-2.5 w-full min-w-28 rounded bg-well">
      {row.score !== null && <span className="absolute inset-y-0 left-0 rounded bg-accent" style={{ width: `${row.score * 100}%` }} />}
      {row.expected !== null && <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-text outline-2 outline-surface" style={{ left: `${row.expected * 100}%` }} />}
    </span>
  )
}

function BandTable({ data }: { data: Data }) {
  const { total, bands, unrated } = useMemo(() => byStrength(data.own, data.map), [data])
  if (total.games < OPPONENT_MINIMUM.games) {
    return (
      <Card title="Score by opponent strength">
        <NotEnough>
          Needs {OPPONENT_MINIMUM.games} finished games in which both ratings are known; this selection has {total.games}.{' '}
          <Link to="/import" className={textLink}>
            Import rated games
          </Link>
        </NotEnough>
      </Card>
    )
  }
  const cells = (row: StrengthRow, enough: boolean) => (
    <>
      <td>{row.games}</td>
      <td className="max-sm:hidden">
        {row.win} / {row.draw} / {row.loss}
      </td>
      <td className="w-[28%] max-md:hidden">{enough && <ScoreTrack row={row} />}</td>
      <td>{enough ? percent(row.score) : '–'}</td>
      <td>{enough ? percent(row.expected) : '–'}</td>
      <td>{enough ? signed(row.surplus!, 1) : '–'}</td>
      <td>{row.reviewed >= OPPONENT_MINIMUM.bandReviews && row.accuracy !== null ? row.accuracy.toFixed(1) : '–'}</td>
    </>
  )
  return (
    <Card title="Score by opponent strength">
      <TableBox label="Score by opponent strength">
        <thead>
          <tr>
            <th>
              Opponent<span className="max-sm:hidden">&apos;s rating against yours</span>
            </th>
            <th>Games</th>
            <th className="max-sm:hidden">W / D / L</th>
            <th className="max-md:hidden">
              <span className="flex items-center gap-3 font-normal">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="h-2 w-3 rounded-xs bg-accent" /> Actual
                </span>
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="h-3 w-0.5 bg-text" /> Expected
                </span>
              </span>
            </th>
            <th>Score</th>
            <th>Expected</th>
            <th>
              <span className="sm:hidden">+/−</span>
              <span className="max-sm:hidden">Points vs expected</span>
            </th>
            <th>Accuracy</th>
          </tr>
        </thead>
        <tbody>
          {[...bands].reverse().map((row) => (
            <tr key={row.id}>
              <td>{row.label}</td>
              {cells(row, row.games >= OPPONENT_MINIMUM.bandGames)}
            </tr>
          ))}
          <tr className="font-semibold">
            <td>All</td>
            {cells(total, true)}
          </tr>
        </tbody>
      </TableBox>
      <p className="mt-2 text-[0.8125rem] text-muted">
        Expected is a model, not a measurement: the Elo formula applied to the two ratings of each game. A dash means fewer than {OPPONENT_MINIMUM.bandGames} games, or fewer than {OPPONENT_MINIMUM.bandReviews} reviewed games for accuracy.
        {unrated > 0 && ` ${plural(unrated, 'finished game')} without both ratings ${unrated === 1 ? 'is' : 'are'} left out.`}
      </p>
      <Method title="How the expected score works">
        <p>Expected score of one game = 1 / (1 + 10^((opponent&apos;s rating − yours) / 400)). The table shows the mean over the same games as your actual score. Points vs expected is your points minus the sum of those expectations.</p>
        <p>Lichess rates with Glicko-2 and Chess.com with Glicko, which also weigh how certain a rating is, so their own forecasts differ a little. Over a few dozen games, several points above or below expected can be luck.</p>
        <p>The two ratings are compared only inside one game, where they share a scale. That is why games from different sites can be counted in one table, while the ratings themselves cannot.</p>
      </Method>
    </Card>
  )
}

function SurpriseList({ title, rows, empty }: { title: string; rows: Surprise[]; empty: string }) {
  return (
    <div className="min-w-0">
      <h3 className="border-b border-line-strong pb-1.5 text-sm font-semibold">{title}</h3>
      {rows.length ? (
        <ul>
          {rows.map((row) => (
            <li key={row.game.id} className="border-b border-line last:border-0">
              <Link to={gameLink(row.game.id)} className="flex items-center gap-3 py-2 text-sm hover:text-accent-text pointer-coarse:min-h-11">
                <span className="w-11 shrink-0 font-semibold tabular-nums">{signed(row.gap)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">
                    {row.opponent} ({row.rating})
                  </span>
                  <span className="block text-[0.75rem] text-muted">
                    You {row.own}, {SOURCE_LABELS[row.game.source]} {SPEED_LABELS[row.game.speed].toLowerCase()}, {formatDate(row.game.playedAt)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-2 text-sm text-muted">{empty}</p>
      )}
    </div>
  )
}

function OpponentTable({ data }: { data: Data }) {
  const rows = useMemo(() => frequentOpponents(data.own), [data])
  const [all, setAll] = useState(false)
  return (
    <Card title="Most frequent opponents">
      {rows.length ? (
        <>
          <TableBox label="Most frequent opponents">
            <thead>
              <tr>
                <th>Player</th>
                <th>Games</th>
                <th>W / D / L</th>
                <th className="w-28 max-sm:hidden">Results</th>
                <th>Score</th>
                <th className="max-sm:hidden">Last met</th>
              </tr>
            </thead>
            <tbody>
              {(all ? rows : rows.slice(0, 15)).map((row) => (
                <tr key={row.key}>
                  <td>
                    <span className="inline-block max-w-32 truncate align-bottom sm:max-w-44" title={row.name}>
                      {row.name}
                    </span>{' '}
                    <span className="text-[0.75rem] text-muted">{SOURCE_LABELS[row.source]}</span>
                  </td>
                  <td>{row.games}</td>
                  <td>
                    {row.win} / {row.draw} / {row.loss}
                  </td>
                  <td className="max-sm:hidden">
                    <ResultBar row={row} thin />
                  </td>
                  <td>{percent(row.score)}</td>
                  <td className="max-sm:hidden">{formatDate(row.last)}</td>
                </tr>
              ))}
            </tbody>
          </TableBox>
          {rows.length > 15 && (
            <button type="button" className={buttonClass('ghost', 'sm', 'mt-1')} onClick={() => setAll((value) => !value)}>
              {all ? 'Show fewer' : `Show all ${rows.length}`}
            </button>
          )}
          <p className="mt-2 text-[0.8125rem] text-muted">Players you met at least twice. The same name on two sites is listed twice, because it may be two people. A handful of games says little about who is stronger.</p>
        </>
      ) : (
        <NotEnough>Nobody in this selection was met twice.</NotEnough>
      )}
    </Card>
  )
}

function Pools({ data }: { data: Data }) {
  const pools = useMemo(() => opponentPools(data.own), [data])
  if (!pools.length) return <NotEnough>No game from Lichess or Chess.com with both ratings in this selection.</NotEnough>
  return (
    <TableBox label="Average opponent rating by site and time control">
      <thead>
        <tr>
          <th>Pool</th>
          <th>Games</th>
          <th>You</th>
          <th>Opponents</th>
          <th>Strongest met</th>
        </tr>
      </thead>
      <tbody>
        {pools.map((pool) => {
          const enough = pool.games >= OPPONENT_MINIMUM.bandGames
          return (
            <tr key={pool.source + pool.speed}>
              <td>
                {SOURCE_LABELS[pool.source]} {SPEED_LABELS[pool.speed].toLowerCase()}
              </td>
              <td>{pool.games}</td>
              <td>{enough ? Math.round(pool.own) : '–'}</td>
              <td>{enough ? Math.round(pool.opponent) : '–'}</td>
              <td>{pool.highest}</td>
            </tr>
          )
        })}
      </tbody>
    </TableBox>
  )
}

export function OpponentsTab({ data }: { data: Data }) {
  const { total } = useMemo(() => byStrength(data.own, data.map), [data])
  const { wins, losses } = useMemo(() => surprises(data.own), [data])
  const enough = total.games >= OPPONENT_MINIMUM.games
  return (
    <>
      <BandTable data={data} />
      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
        <OpponentTable data={data} />
        <div className="space-y-3">
        <Card title="Upsets">
          <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <SurpriseList title="Best wins" rows={wins} empty="No win against a higher-rated player in this selection." />
            <SurpriseList title="Heaviest losses" rows={losses} empty="No loss to a lower-rated player in this selection." />
          </div>
          <p className="mt-2 text-[0.8125rem] text-muted">Ordered by the difference between the two ratings stored in the game (opponent minus you). The ratings themselves cannot be compared between sites or time controls.</p>
        </Card>
        <Card title="Average opponent rating">
          {enough && (
            <Facts
              className="mb-3"
              items={[
                { label: 'Opponent minus you, average', value: signed(total.gap!), note: plural(total.games, 'finished game') },
                { label: 'Points vs expected', value: signed(total.surplus!, 1), note: 'Elo model' },
              ]}
            />
          )}
          <Pools data={data} />
          <p className="mt-2 text-[0.8125rem] text-muted">Average rating within one site and one time control. There is no overall average, because the scales differ.</p>
        </Card>
        </div>
      </div>
    </>
  )
}
