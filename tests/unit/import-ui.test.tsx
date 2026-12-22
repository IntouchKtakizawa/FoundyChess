import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ImportPanel } from '@/components/imports/ImportPanel'
import { AccountProvider } from '@/contexts/AccountContext'
import { SettingsProvider } from '@/contexts/SettingsContext'
import { ToastProvider } from '@/contexts/ToastContext'
import { clearImportCache } from '@/features/imports/cache'
import { clearCooldowns } from '@/features/imports/cooldown'
import LibraryPage from '@/pages/LibraryPage'
import { freshStore, respond, storedGame } from '../helpers'

const pgn = (white: string) => `[White "${white}"]\n[Black "Ben"]\n[Result "1-0"]\n[UTCDate "2026.01.02"]\n[TimeControl "300+3"]\n\n1. e4 e5 2. Nf3 1-0`
const row = (id: string, createdAt: number, white: string) => ({ id, createdAt, variant: 'standard', rated: true, pgn: pgn(white) })
const ndjson = (...rows: object[]) => respond(rows.map((line) => JSON.stringify(line)).join('\n'))
const profile = () => respond({ username: 'Anna', perfs: { blitz: { games: 40, rating: 2000 } } })
/** A full page of ten, so that an older page is offered. */
const fullPage = () => ndjson(...Array.from({ length: 10 }, (_, index) => row(`game000${index}`, 1_800_000_000_000 - index, `Player${index}`)))

type Reply = () => Response | Promise<Response>
let games: Reply[] = []
let users: Reply[] = []
const requests: string[] = []

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search}</output>
}

function open(store = freshStore(), path = '/import') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AccountProvider loader={null} guest={store}>
        <SettingsProvider>
          <ToastProvider>
            <ImportPanel />
            <Where />
          </ToastProvider>
        </SettingsProvider>
      </AccountProvider>
    </MemoryRouter>,
  )
  return { user: userEvent.setup(), store }
}

async function search(user: ReturnType<typeof userEvent.setup>, name = 'anna') {
  const field = screen.getByLabelText('Games of a player')
  await user.clear(field)
  await user.type(field, name)
  await user.selectOptions(screen.getByLabelText('How many'), '10')
  await user.click(screen.getByRole('button', { name: 'Find games' }))
}

beforeEach(() => {
  localStorage.clear()
  clearCooldowns()
  clearImportCache()
  games = []
  users = []
  requests.length = 0
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = String(input)
    if (!url.startsWith('https://lichess.org/')) return respond('', 500)
    requests.push(url)
    const queue = url.includes('/api/games/user/') ? games : users
    return (queue.shift() ?? (() => respond('', 500)))()
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('searching Lichess', () => {
  it('lists a player without sign-in, with ratings, and loads older games', async () => {
    users = [profile]
    games = [fullPage, () => ndjson(row('older001', 1_700_000_000_000, 'Oldie'))]
    const { user } = open()
    await search(user)
    const ratings = await screen.findByRole('region', { name: 'Current Lichess ratings' })
    expect(within(ratings).getByText('2000')).toBeInTheDocument()
    // Games are listed while they arrive.
    await waitFor(() => expect(screen.getByTestId('picker-summary')).toHaveTextContent('10 games found'), { timeout: 5_000 })
    // Typing afterwards does not relabel what was found.
    await user.type(screen.getByLabelText('Games of a player'), 'xyz')
    await user.click(screen.getByRole('button', { name: 'Load older games' }))
    await waitFor(() => expect(screen.getByTestId('picker-summary')).toHaveTextContent('11 games found'))
    expect(screen.getByRole('checkbox', { name: 'Oldie vs Ben' })).toBeInTheDocument()
    expect(requests.at(-1)).toContain('/api/games/user/Anna?')
    expect(requests.at(-1)).toContain(`until=${1_800_000_000_000 - 10}`)
    expect(screen.getByText('No older games.')).toBeInTheDocument()
  })

  it('keeps the list when loading older games fails, and can try again', async () => {
    users = [profile]
    games = [fullPage, () => respond('', 500), () => ndjson(row('older001', 1_700_000_000_000, 'Oldie'))]
    const { user } = open()
    await search(user)
    await waitFor(() => expect(screen.getByTestId('picker-summary')).toHaveTextContent('10 games found'), { timeout: 5_000 })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Load older games' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Load older games' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('500')
    expect(screen.getByTestId('picker-summary')).toHaveTextContent('10 games found')
    await user.click(screen.getByRole('button', { name: 'Load older games' }))
    await waitFor(() => expect(screen.getByTestId('picker-summary')).toHaveTextContent('11 games found'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('holds further requests after a rate limit', async () => {
    users = [() => respond('', 429, { 'Retry-After': '30' })]
    const { user } = open()
    await search(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('Wait a minute')
    expect(screen.getByRole('button', { name: 'Find games' })).toBeDisabled()
    expect(screen.getByText(/try again in (60|5\d) seconds/)).toBeInTheDocument()
    expect(requests).toHaveLength(1)
  })

  it('says so when there is no such player, without asking for games', async () => {
    users = [() => respond('', 404)]
    const { user } = open()
    await search(user, 'nobody')
    expect(await screen.findByRole('alert')).toHaveTextContent('no player called "nobody"')
    expect(requests).toHaveLength(1)
  })

  it('says so when there are no games', async () => {
    users = [profile]
    games = [() => ndjson()]
    const { user } = open()
    await search(user)
    expect(await screen.findByText('Anna has no games on Lichess.')).toBeInTheDocument()
  })

  it('offers sign-in when Lichess refuses the list without it', async () => {
    users = [profile]
    games = [() => respond('', 404)]
    const { user } = open()
    await search(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('without sign-in')
    expect(screen.getByRole('button', { name: 'Connect Lichess' })).toBeInTheDocument()
  })

  it('cancels a search and never shows its late reply', async () => {
    let late!: (response: Response) => void
    users = [profile]
    games = [() => new Promise<Response>((resolve) => (late = resolve))]
    const { user } = open()
    await search(user)
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(late).toBeDefined())
    late(ndjson(row('latelate', 1_800_000_000_000, 'Late')))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByTestId('game-picker')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('opens a new game in analysis with one click, storing it', async () => {
    users = [profile]
    games = [() => ndjson(row('aaaaaaaa', 1_800_000_000_000, 'Anna'))]
    const { user, store } = open()
    await search(user)
    await user.click(await screen.findByRole('button', { name: 'Analyze Anna vs Ben' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/analysis?game=lichess-aaaaaaaa'))
    expect(await store.load('games')).toHaveLength(1)
  })

  it('opens a game already in the library without storing it twice', async () => {
    users = [profile]
    games = [() => ndjson(row('aaaaaaaa', 1_800_000_000_000, 'Anna'))]
    const store = freshStore()
    await store.put('games', storedGame({ id: 'lichess-aaaaaaaa' }))
    const { user } = open(store)
    await search(user)
    await screen.findByLabelText('Already in your library')
    expect(screen.getByTestId('where')).toHaveTextContent('/import')
    await user.click(screen.getByRole('button', { name: 'Analyze Anna vs Ben' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/analysis?game=lichess-aaaaaaaa'))
    expect(await store.load('games')).toHaveLength(1)
  })

  it('falls back to Lichess when the address names an unknown source', () => {
    open(freshStore(), '/import?from=garbage')
    expect(screen.getByRole('tab', { name: /Lichess/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('moves between sources with the arrow keys', async () => {
    const { user } = open()
    screen.getByRole('tab', { name: /Lichess/ }).focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: /Chess\.com/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: /Chess\.com/ })).toHaveFocus()
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName(/Chess\.com/)
  })
})

describe('Chess.com results', () => {
  it('filters a month by rated and colour', async () => {
    const host = 'https://api.chess.com/pub/player/anna/games'
    const game = (uuid: string, white: string, black: string, rated: boolean) => ({ uuid, url: `https://www.chess.com/game/live/${uuid}`, rules: 'chess', rated, end_time: 1, pgn: pgn(white).replace('[Black "Ben"]', `[Black "${black}"]`) })
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) =>
      String(input).endsWith('/archives') ? respond({ archives: [`${host}/2026/01`] }) : respond({ games: [game('r', 'anna', 'Ratedfoe', true), game('c', 'Casualfoe', 'anna', false)] }),
    )
    const { user } = open()
    await user.click(screen.getByRole('tab', { name: /Chess\.com/ }))
    await user.type(screen.getByLabelText(/Chess\.com username/), 'anna')
    await user.click(screen.getByRole('button', { name: 'Find games' }))
    await screen.findByRole('checkbox', { name: 'anna vs Ratedfoe' })
    await user.selectOptions(screen.getByLabelText('Rated'), 'no')
    expect(screen.queryByRole('checkbox', { name: 'anna vs Ratedfoe' })).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Casualfoe vs anna' })).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Your colour'), 'w')
    expect(screen.getByText('No games match this search.')).toBeInTheDocument()
  })
})

describe('games library', () => {
  const library = async () => {
    const store = freshStore()
    const at = (day: number) => new Date(2026, 0, day, 12).getTime()
    await store.put('games', storedGame({ id: 'g1', black: 'Early', playedAt: at(2) }), storedGame({ id: 'g2', black: 'Later', playedAt: at(20) }))
    render(
      <MemoryRouter>
        <AccountProvider loader={null} guest={store}>
          <SettingsProvider>
            <ToastProvider>
              <LibraryPage />
            </ToastProvider>
          </SettingsProvider>
        </AccountProvider>
      </MemoryRouter>,
    )
    await screen.findByTestId('game-list')
    return { user: userEvent.setup(), store }
  }

  it('filters by the date played', async () => {
    const { user } = await library()
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    await user.type(screen.getByLabelText('Played from'), '2026-01-20')
    expect(screen.getByTestId('game-list')).toHaveTextContent('Later')
    expect(screen.getByTestId('game-list')).not.toHaveTextContent('Early')
    await user.type(screen.getByLabelText('Played to'), '2026-01-19')
    await user.click(screen.getByRole('button', { name: 'Clear search and filters' }))
    expect(screen.getByTestId('game-list')).toHaveTextContent('Early')
  })

  it('gets new games from Lichess without sign-in, also when Chess.com fails', async () => {
    localStorage.setItem('foundychess:accounts', JSON.stringify({ lichess: 'anna', chesscom: 'anna' }))
    games = [() => ndjson(row('newgame1', 1_800_000_000_000, 'Anna'))]
    const { user, store } = await library()
    await user.click(screen.getByRole('button', { name: /^Get new games/ }))
    expect(await screen.findByText('1 new game added', {}, { timeout: 5_000 })).toBeInTheDocument()
    expect(await screen.findByText(/Chess\.com answered with an error/)).toBeInTheDocument()
    expect(await store.load('games')).toHaveLength(3)
    // It goes on from the newest stored game of this player, oldest first.
    const asked = requests.map((url) => new URL(url).searchParams).find((params) => params.get('sort') === 'dateAsc')!
    expect(asked.get('since')).toBe(String(new Date(2026, 0, 20, 12).getTime()))
    expect(asked.get('sort')).toBe('dateAsc')
  })
})
