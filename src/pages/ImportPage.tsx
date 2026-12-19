import { Check, ExternalLink, FileUp, Link2, Unplug } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button, buttonClass, Notice, PageHeader, Segmented, Select, Skeleton } from '@/components/ui'
import { useCollection, useStore } from '@/contexts/AccountContext'
import { useToast } from '@/contexts/ToastContext'
import { formatTimeControl, playedAt, toStoredGame } from '@/features/chess/library'
import { parsePgnBatch } from '@/features/chess/pgn'
import { checkFen } from '@/features/chess/position'
import { mainline } from '@/features/chess/tree'
import { fetchArchive, fetchArchives, type ArchiveMonth } from '@/features/imports/chesscom'
import { ImportError } from '@/features/imports/http'
import { fetchLichessGame, fetchLichessGames, lichessGameId, sideOf } from '@/features/imports/lichess'
import { authorizeUrl, completeLichessSignIn, disconnectLichess, lichessToken } from '@/features/imports/lichessAuth'
import { importGames } from '@/features/imports/save'
import type { RemoteGame } from '@/features/imports/types'
import { errorMessage, formatDate, plural } from '@/utils'

type Tab = 'lichess' | 'chesscom' | 'pgn' | 'fen'

export default function ImportPage() {
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>((params.get('from') as Tab | null) ?? 'lichess')
  const [connected, setConnected] = useState(() => Boolean(lichessToken()))
  const [signInError, setSignInError] = useState<string | null>(null)
  const notify = useToast()
  const handled = useRef(false)

  useEffect(() => {
    if (handled.current || !params.has('state')) return
    handled.current = true
    completeLichessSignIn(params)
      .then((done) => {
        if (!done) return
        setConnected(true)
        notify('Lichess connected')
      })
      .catch((error: unknown) => setSignInError(errorMessage(error)))
      .finally(() => setParams({}, { replace: true }))
  }, [notify, params, setParams])

  return (
    <>
      <PageHeader title="Import games" intro="Bring your games in, then review them. Importing the same game twice keeps one copy." />
      <Segmented<Tab>
        label="Where are your games?"
        value={tab}
        onChange={setTab}
        className="mb-5 max-w-lg"
        options={[
          { value: 'lichess', label: 'Lichess' },
          { value: 'chesscom', label: 'Chess.com' },
          { value: 'pgn', label: 'PGN' },
          { value: 'fen', label: 'FEN' },
        ]}
      />
      {signInError && (
        <div className="mb-4">
          <Notice tone="error">{signInError}</Notice>
        </div>
      )}
      {tab === 'lichess' && <LichessImport connected={connected} onDisconnect={() => void disconnectLichess().then(() => setConnected(false))} />}
      {tab === 'chesscom' && <ChessComImport />}
      {tab === 'pgn' && <PgnImport />}
      {tab === 'fen' && <FenImport />}
    </>
  )
}

/** Runs one request at a time and cancels it when the form is used again or left. */
function useRequest() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ImportError | Error | null>(null)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const run = useCallback(async <T,>(task: (signal: AbortSignal) => Promise<T>): Promise<T | null> => {
    controller.current?.abort()
    const own = new AbortController()
    controller.current = own
    setBusy(true)
    setError(null)
    try {
      return await task(own.signal)
    } catch (reason) {
      if (!own.signal.aborted) setError(reason instanceof Error ? reason : new Error('Something went wrong.'))
      return null
    } finally {
      if (controller.current === own) setBusy(false)
    }
  }, [])
  return { busy, error, run }
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.8125rem] text-muted">{hint}</span>}
    </label>
  )
}

function ConnectLichess() {
  const [busy, setBusy] = useState(false)
  return (
    <Button
      icon={ExternalLink}
      busy={busy}
      onClick={async () => {
        setBusy(true)
        window.location.assign(await authorizeUrl())
      }}
    >
      Connect Lichess
    </Button>
  )
}

function LichessImport({ connected, onDisconnect }: { connected: boolean; onDisconnect: () => void }) {
  const [username, setUsername] = useState('')
  const [link, setLink] = useState('')
  const [max, setMax] = useState(30)
  const [found, setFound] = useState<{ games: RemoteGame[]; skipped: number } | null>(null)
  const list = useRequest()
  const single = useRequest()
  const store = useStore()
  const navigate = useNavigate()

  const submitLink = async (event: FormEvent) => {
    event.preventDefault()
    const game = await single.run(async (signal) => {
      const id = lichessGameId(link)
      if (!id) throw new ImportError('format', 'This does not look like a Lichess game link.')
      return fetchLichessGame(id, lichessToken(), signal)
    })
    if (!game) return
    const { added } = await importGames(store, [game])
    void navigate(`/analysis?game=${encodeURIComponent(added[0]?.id ?? `lichess-${game.externalId}`)}`)
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <form className="panel space-y-3 p-4" onSubmit={(event) => void submitLink(event)}>
          <Field label="One game by link" hint="Works without an account.">
            <input value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://lichess.org/787zsVup" className="field text-sm" autoComplete="off" />
          </Field>
          {single.error && <Notice tone="error">{single.error.message}</Notice>}
          <Button type="submit" icon={Link2} busy={single.busy} disabled={!link.trim()}>
            Open game
          </Button>
        </form>
        {connected ? (
          <form
            className="panel space-y-3 p-4"
            onSubmit={(event) => {
              event.preventDefault()
              setFound(null)
              void list.run((signal) => fetchLichessGames(username.trim(), { max, token: lichessToken(), signal })).then(setFound)
            }}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
              <Field label="Games of a player">
                <input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Lichess username" className="field min-h-10 text-sm" autoComplete="off" autoCapitalize="off" spellCheck={false} />
              </Field>
              <Select label="How many" value={max} onChange={(event) => setMax(Number(event.target.value))}>
                {[10, 30, 100].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </Select>
            </div>
            {list.error && <Notice tone="error">{list.error.message}</Notice>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" busy={list.busy} disabled={!username.trim()}>
                Find games
              </Button>
              <Button variant="ghost" icon={Unplug} onClick={onDisconnect}>
                Disconnect Lichess
              </Button>
            </div>
          </form>
        ) : (
          <div className="panel space-y-3 p-4">
            <p className="text-sm font-medium">Games of a player</p>
            <p className="text-sm text-muted">
              Lichess lists a player's games only to signed-in users. You sign in on lichess.org, FoundyChess never sees your password, and it asks for no permissions beyond public data.
            </p>
            <ConnectLichess />
          </div>
        )}
      </div>
      {list.busy && <GamesSkeleton />}
      {found && <GamePicker {...found} />}
    </div>
  )
}

function ChessComImport() {
  const [username, setUsername] = useState('')
  const [player, setPlayer] = useState('')
  const [months, setMonths] = useState<ArchiveMonth[] | null>(null)
  const [month, setMonth] = useState('')
  const [found, setFound] = useState<{ games: RemoteGame[]; skipped: number } | null>(null)
  const { busy, error, run } = useRequest()

  const openMonth = (next: ArchiveMonth, name: string) => {
    setMonth(next.url)
    setFound(null)
    void run((signal) => fetchArchive(next, name, signal)).then(setFound)
  }
  return (
    <div className="space-y-5">
      <form
        className="panel max-w-xl space-y-3 p-4"
        onSubmit={async (event) => {
          event.preventDefault()
          const name = username.trim()
          setMonths(null)
          setFound(null)
          const archives = await run((signal) => fetchArchives(name, signal))
          if (!archives) return
          setPlayer(name)
          setMonths(archives)
          if (archives[0]) openMonth(archives[0], name)
        }}
      >
        <Field label="Chess.com username" hint="Uses the public Chess.com data API. No sign-in is needed.">
          <input value={username} onChange={(event) => setUsername(event.target.value)} className="field text-sm" autoComplete="off" autoCapitalize="off" spellCheck={false} />
        </Field>
        <Button type="submit" variant="primary" busy={busy && !months} disabled={!username.trim()}>
          Find games
        </Button>
      </form>
      {error && <Notice tone="error">{error.message}</Notice>}
      {months && !months.length && <Notice>{player} has no finished games on Chess.com.</Notice>}
      {months && months.length > 0 && (
        <Select label="Month" value={month} disabled={busy} className="max-w-56" onChange={(event) => openMonth(months.find((item) => item.url === event.target.value)!, player)}>
          {months.map((item) => (
            <option key={item.url} value={item.url}>
              {item.label}
            </option>
          ))}
        </Select>
      )}
      {busy && months && <GamesSkeleton />}
      {found && <GamePicker key={month} {...found} />}
    </div>
  )
}

function GamesSkeleton() {
  return (
    <div role="status" className="space-y-2">
      <span className="sr-only">Loading games</span>
      {[0, 1, 2, 3].map((item) => (
        <Skeleton key={item} className="h-13" />
      ))}
    </div>
  )
}

function GamePicker({ games, skipped }: { games: RemoteGame[]; skipped: number }) {
  const store = useStore()
  const library = useCollection('games')
  const notify = useToast()
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const known = useMemo(() => {
    const ids = new Set(library?.map((game) => game.id))
    return games.map((game) => ids.has(toStoredGame(game.tree, game).id))
  }, [games, library])
  const open = games.map((_, index) => index).filter((index) => !known[index])
  const selected = open.filter((index) => chosen.has(index))

  if (!games.length) return <Notice>No standard chess games were found here.{skipped > 0 && ` ${plural(skipped, 'game')} in other variants or formats left out.`}</Notice>

  const save = async () => {
    setBusy(true)
    try {
      const { added } = await importGames(store, selected.map((index) => games[index]!))
      setChosen(new Set())
      notify(`${plural(added.length, 'game')} added to your library`)
    } catch (error) {
      notify(errorMessage(error), { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-label="Found games" data-testid="game-picker">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-8 items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={open.length > 0 && selected.length === open.length}
            disabled={!open.length}
            onChange={(event) => setChosen(new Set(event.target.checked ? open : []))}
          />
          Select all {open.length} new
          {skipped > 0 && <span className="text-muted">({plural(skipped, 'game')} left out: variants or unreadable)</span>}
        </label>
        <Button variant="primary" busy={busy} disabled={!selected.length} onClick={() => void save()}>
          Import {selected.length || ''}
        </Button>
      </div>
      <ul className="panel scroll-thin max-h-[36rem] divide-y divide-line overflow-y-auto">
        {games.map(({ tree, externalId }, index) => {
          const { headers } = tree
          return (
            <li key={externalId ?? index}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-raised">
                {known[index] ? (
                  <Check size={16} className="text-best" aria-label="Already in your library" />
                ) : (
                  <input
                    type="checkbox"
                    className="size-4 accent-accent"
                    checked={chosen.has(index)}
                    onChange={(event) =>
                      setChosen((current) => {
                        const next = new Set(current)
                        if (event.target.checked) next.add(index)
                        else next.delete(index)
                        return next
                      })
                    }
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {headers.White} <span className="font-normal text-faint">{headers.WhiteElo}</span> vs {headers.Black} <span className="font-normal text-faint">{headers.BlackElo}</span>
                  </span>
                  <span className="block text-[0.8125rem] text-muted">
                    {formatDate(playedAt(headers))}, {formatTimeControl(headers.TimeControl)}, {plural(Math.ceil((mainline(tree).length - 1) / 2), 'move')}
                  </span>
                </span>
                <span className="font-mono text-sm text-muted">{headers.Result}</span>
              </label>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function PgnImport() {
  const store = useStore()
  const notify = useToast()
  const navigate = useNavigate()
  const file = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState<{ added: number; duplicates: number; errors: { index: number; message: string }[] } | null>(null)

  const run = async (source: string) => {
    setBusy(true)
    setReport(null)
    try {
      const batch = parsePgnBatch(source)
      const result = await importGames(store, batch.games.map((tree) => ({ source: 'pgn' as const, tree, userSide: sideOf(name.trim() || null, tree.headers.White ?? '', tree.headers.Black ?? '') })))
      if (batch.games.length === 1 && !batch.errors.length && result.added[0]) {
        notify('Game added to your library')
        return void navigate(`/analysis?game=${encodeURIComponent(result.added[0].id)}`)
      }
      setReport({ added: result.added.length, duplicates: result.duplicates, errors: batch.errors })
    } catch (error) {
      notify(errorMessage(error), { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="max-w-2xl space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        void run(text)
      }}
    >
      <Field label="PGN text" hint="One game or a whole file, up to 500 games. Comments, clocks and variations are kept.">
        <textarea rows={11} value={text} onChange={(event) => setText(event.target.value)} spellCheck={false} placeholder={'[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 Nc6'} className="field resize-y font-mono text-[0.8125rem]" />
      </Field>
      <Field label="Your name in these games (optional)" hint="As written in the PGN. Needed to count these games in your statistics and training.">
        <input value={name} onChange={(event) => setName(event.target.value)} className="field max-w-xs text-sm" autoComplete="off" />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" busy={busy} disabled={!text.trim()}>
          Import
        </Button>
        <Button icon={FileUp} disabled={busy} onClick={() => file.current?.click()}>
          Choose PGN file
        </Button>
        <input
          ref={file}
          type="file"
          accept=".pgn,.txt"
          aria-label="PGN file"
          className="hidden"
          onChange={async (event) => {
            const chosen = event.target.files?.[0]
            event.target.value = ''
            if (chosen) await run(await chosen.text())
          }}
        />
      </div>
      {report && (
        <Notice
          tone={report.errors.length ? 'error' : 'info'}
          action={
            report.added > 0 ? (
              <Link to="/library" className={buttonClass('secondary', 'sm')}>
                Open library
              </Link>
            ) : undefined
          }
        >
          <p>
            {plural(report.added, 'game')} added{report.duplicates > 0 && `, ${report.duplicates} already in your library`}.
          </p>
          {report.errors.slice(0, 5).map((item) => (
            <p key={item.index}>
              Game {item.index}: {item.message}
            </p>
          ))}
          {report.errors.length > 5 && <p>{report.errors.length - 5} more games could not be read.</p>}
        </Notice>
      )}
    </form>
  )
}

function FenImport() {
  const navigate = useNavigate()
  const [fen, setFen] = useState('')
  const [error, setError] = useState<string | null>(null)
  const open = (path: 'analysis' | 'play') => {
    const check = checkFen(fen)
    if (!check.ok) return setError(check.error)
    void navigate(`/${path}?fen=${encodeURIComponent(check.fen)}`)
  }
  return (
    <form
      className="max-w-2xl space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        open('analysis')
      }}
    >
      <Field label="FEN">
        <input
          value={fen}
          onChange={(event) => {
            setFen(event.target.value)
            setError(null)
          }}
          spellCheck={false}
          autoComplete="off"
          placeholder="8/8/4k3/8/4P3/4K3/8/8 w - - 0 1"
          className="field font-mono text-sm"
        />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={!fen.trim()}>
          Analyze
        </Button>
        <Button disabled={!fen.trim()} onClick={() => open('play')}>
          Play from here
        </Button>
      </div>
    </form>
  )
}
