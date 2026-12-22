import { slicer } from '@/features/games/slices'
import type { GameResult, Score } from '@/types'
import { checkFen, START_FEN } from './position'
import { addMove, annotate, createTree, getNode, moveLabel, ROOT, type GameTree, type MoveNode } from './tree'

declare module './tree' {
  interface MoveNode {
    /**
     * Bracketed commands of the source file other than the clock, such as "[%eval 0.3]" or "[%csl Ge4]",
     * kept so that an export loses nothing. An evaluation here is a claim of the file, never our analysis.
     */
    commands?: string[]
  }
}

export class PgnError extends Error {
  override name = 'PgnError'
}

const RESULTS: readonly string[] = ['1-0', '0-1', '1/2-1/2', '*']

/**
 * Splits a file into individual games. A new game starts at a tag pair that
 * follows movetext, so blank lines inside games are harmless. Brace comments are
 * tracked because they may contain lines that look like tags. A comment that is never
 * closed would swallow the rest of the file, so a blank line followed by an Event tag
 * starts a new game even inside one.
 */
export function splitPgn(text: string): string[] {
  const games: string[] = []
  let current: string[] = []
  let sawMoves = false
  let inComment = false
  let afterBlank = false
  for (const line of text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)) {
    if (inComment && afterBlank && /^\[Event\s+"/.test(line)) inComment = false
    afterBlank = !line.trim()
    const isTag = !inComment && /^\s*\[\s*\w+\s+"/.test(line)
    if (isTag && sawMoves) {
      games.push(current.join('\n').trim())
      current = []
      sawMoves = false
    }
    if (!isTag) {
      if (line.trim()) sawMoves = true
      for (const char of line) {
        if (char === ';' && !inComment) break
        if (char === '{') inComment = true
        else if (char === '}') inComment = false
      }
    }
    current.push(line)
  }
  const last = current.join('\n').trim()
  if (last) games.push(last)
  return games
}

type Token =
  | { type: 'comment'; text: string }
  | { type: 'open' | 'close' }
  | { type: 'nag'; value: number }
  | { type: 'result'; value: string }
  | { type: 'move'; text: string }

const SUFFIX_NAGS: Record<string, number> = { '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 }

function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  const wordAt = /[^\s{}();]+/y
  let i = 0
  while (i < text.length) {
    const char = text[i]!
    if (/\s/.test(char)) {
      i += 1
    } else if (char === '{') {
      const end = text.indexOf('}', i)
      if (end < 0) throw new PgnError('A comment is opened with "{" but never closed.')
      tokens.push({ type: 'comment', text: text.slice(i + 1, end).replace(/\s+/g, ' ').trim() })
      i = end + 1
    } else if (char === ';' || (char === '%' && (i === 0 || text[i - 1] === '\n'))) {
      const end = text.indexOf('\n', i)
      const stop = end < 0 ? text.length : end
      if (char === ';') tokens.push({ type: 'comment', text: text.slice(i + 1, stop).trim() })
      i = stop
    } else if (char === '(' || char === ')') {
      tokens.push({ type: char === '(' ? 'open' : 'close' })
      i += 1
    } else {
      wordAt.lastIndex = i
      const word = wordAt.exec(text)?.[0] ?? char
      i += word.length
      if (word.startsWith('$')) {
        tokens.push({ type: 'nag', value: Number(word.slice(1)) })
        continue
      }
      if (RESULTS.includes(word)) {
        tokens.push({ type: 'result', value: word })
        continue
      }
      // "12.Nf3", "12...", "12." and "Nf3" all occur in the wild. Zero-castling must
      // survive, so only strip digits that are followed by a dot.
      const move = word.replace(/^\d+\.+/, '').replace(/^\.+/, '')
      if (!move || /^\d+$/.test(move)) continue
      const suffix = /[!?]+$/.exec(move)?.[0]
      tokens.push({ type: 'move', text: suffix ? move.slice(0, -suffix.length) : move })
      const nag = suffix && SUFFIX_NAGS[suffix]
      if (nag) tokens.push({ type: 'nag', value: nag })
    }
  }
  return tokens
}

function parseClock(comment: string): number | undefined {
  const match = /\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/.exec(comment)
  if (!match) return undefined
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
}

const COMMAND = /\[%[^\]]*\]/g

/**
 * The evaluation a source file claims for a move, from White's point of view. Shown only as that:
 * it is not used for reviews, accuracy or classes.
 */
export function sourceEval(node: Pick<MoveNode, 'commands'>): Score | null {
  for (const command of node.commands ?? []) {
    const match = /^\[%eval\s+(?:#(-?)(\d+)|([+-]?\d*\.?\d+))\s*(?:,\s*\d+)?\s*\]$/.exec(command)
    if (!match) continue
    if (match[2]) return { kind: 'mate', moves: Number(match[2]), winner: match[1] ? 'b' : 'w' }
    return { kind: 'cp', cp: Math.round(Number(match[3]) * 100) || 0 }
  }
  return null
}

/** Parses one game, variations and annotations included. Throws PgnError with a readable message. */
export function parsePgn(text: string): GameTree {
  const headers: Record<string, string> = {}
  const tagPattern = /^\s*\[\s*(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]\s*/
  let body = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim()
  for (;;) {
    const tag = tagPattern.exec(body)
    if (!tag) break
    headers[tag[1]!] = tag[2]!.replace(/\\(["\\])/g, '$1')
    body = body.slice(tag[0].length)
  }

  let startFen = START_FEN
  if (headers.FEN) {
    const check = checkFen(headers.FEN)
    if (!check.ok) throw new PgnError(`The FEN tag is not usable. ${check.error}`)
    startFen = check.fen
  }
  if (headers.Variant && !/^(standard|chess|from position)$/i.test(headers.Variant)) {
    throw new PgnError(`"${headers.Variant}" games are not supported. Only standard chess can be imported.`)
  }

  let tree = createTree(startFen, headers)
  let current = ROOT
  const stack: number[] = []
  // Annotators write "--" for "if White could pass here". Such a line cannot be played,
  // so the rest of that variation is left out. The count covers variations inside it.
  let skipping = 0
  for (const token of tokenize(body)) {
    if (skipping) {
      if (token.type === 'open') skipping += 1
      else if (token.type === 'close') skipping -= 1
      if (skipping) continue
    } else if (token.type === 'move' && stack.length && /^(--|Z0)$/.test(token.text)) {
      skipping = 1
      continue
    }
    switch (token.type) {
      case 'move': {
        const added = addMove(tree, current, token.text)
        if (!added) {
          const fen = getNode(tree, current).fen.split(' ')
          const number = `${fen[5]}${fen[1] === 'b' ? '...' : '.'}`
          throw new PgnError(`Move ${number} ${token.text} is not legal in this game.`)
        }
        tree = added.tree
        current = added.id
        break
      }
      case 'open': {
        const parent = getNode(tree, current).parent
        if (parent === null) throw new PgnError('A variation starts before any move was played.')
        stack.push(current)
        current = parent
        break
      }
      case 'close': {
        const resume = stack.pop()
        if (resume === undefined) throw new PgnError('A variation is closed with ")" but never opened.')
        current = resume
        break
      }
      case 'nag':
        if (current !== ROOT) tree = annotate(tree, current, { nags: [...(getNode(tree, current).nags ?? []), token.value] })
        break
      case 'comment': {
        const clock = parseClock(token.text)
        const comment = token.text.replace(COMMAND, '').replace(/\s+/g, ' ').trim()
        const { comment: previous, commands: earlier = [] } = getNode(tree, current)
        const commands = (token.text.match(COMMAND) ?? []).filter((command) => clock === undefined || !command.startsWith('[%clk'))
        tree = annotate(tree, current, {
          ...(clock === undefined ? {} : { clock }),
          ...(comment ? { comment: previous ? `${previous} ${comment}` : comment } : {}),
        })
        if (commands.length) tree = { ...tree, nodes: { ...tree.nodes, [current]: { ...getNode(tree, current), commands: [...earlier, ...commands] } } }
        break
      }
      case 'result':
        headers.Result ??= token.value
        break
    }
  }
  if (stack.length) throw new PgnError('A variation is opened with "(" but never closed.')
  if (getNode(tree, ROOT).children.length === 0 && Object.keys(headers).length === 0) {
    throw new PgnError('No chess moves were found in this text.')
  }
  return { ...tree, headers }
}

export interface PgnBatch {
  games: GameTree[]
  errors: { index: number; message: string }[]
}

/** Parses a multi-game file. One broken game does not stop the others. */
export function parsePgnBatch(text: string, limit = 500): PgnBatch {
  const batch: PgnBatch = { games: [], errors: [] }
  splitPgn(text)
    .slice(0, limit)
    .forEach((source, index) => {
      try {
        batch.games.push(parsePgn(source))
      } catch (error) {
        batch.errors.push({ index: index + 1, message: error instanceof Error ? error.message : 'Unknown problem' })
      }
    })
  return batch
}

/** Games read from one file at most. The library and its statistics are built for about this many. */
export const FILE_LIMIT = 5000

export interface PgnFileReport {
  /** Games in the file, before the limit. */
  total: number
  /** Games looked at: the good ones and the broken ones. */
  read: number
  /** Games in which the file itself claims engine evaluations. */
  withEvals: number
  errors: { index: number; title: string; message: string }[]
}

/** "Anna vs Ben, 2026.05.01", as far as the tags of a game that may be broken can tell. */
function titleOf(source: string): string {
  const tag = (name: string) => {
    const value = new RegExp(`^\\s*\\[\\s*${name}\\s+"([^"]*)"`, 'm').exec(source)?.[1]
    return value && !value.startsWith('?') ? value : null
  }
  const [white, black, date] = [tag('White'), tag('Black'), tag('Date')]
  return [white || black ? `${white ?? '?'} vs ${black ?? '?'}` : null, date].filter(Boolean).join(', ')
}

/**
 * Reads a file of any size in short slices, so the page stays responsive, and hands the good games
 * over in batches. A broken game is reported and does not stop the others. Stops between games
 * when the signal is aborted; what was handed over before stays valid.
 */
export async function readPgnFile(
  text: string,
  options: { onGames: (games: GameTree[]) => Promise<void> | void; onProgress?: (done: number, total: number) => void; signal?: AbortSignal; limit?: number; batch?: number },
): Promise<PgnFileReport> {
  const { onGames, onProgress, signal, limit = FILE_LIMIT, batch = 50 } = options
  const sources = splitPgn(text)
  const report: PgnFileReport = { total: sources.length, read: 0, withEvals: 0, errors: [] }
  const count = Math.min(limit, sources.length)
  let ready: GameTree[] = []
  const slice = slicer()
  for (let index = 0; index < count; index += 1) {
    if (signal?.aborted) break
    const source = sources[index]!
    try {
      const tree = parsePgn(source)
      if (getNode(tree, ROOT).children.length === 0) throw new PgnError('This entry has tags but no moves.')
      if (source.includes('[%eval') && Object.values(tree.nodes).some((node) => sourceEval(node))) report.withEvals += 1
      ready.push(tree)
    } catch (error) {
      report.errors.push({ index: index + 1, title: titleOf(source), message: error instanceof Error ? error.message : 'Unknown problem' })
    }
    report.read = index + 1
    if (ready.length >= batch) {
      await onGames(ready)
      ready = []
    }
    if (await slice()) onProgress?.(index + 1, count)
  }
  if (ready.length) await onGames(ready)
  onProgress?.(report.read, count)
  return report
}

/**
 * Text of a PGN file. The standard asks for Latin-1, most programs write UTF-8, and Windows programs
 * use their own superset of Latin-1, so whatever is not valid UTF-8 is read as that.
 */
export function decodePgn(bytes: ArrayBuffer | Uint8Array): string {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data)
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    return new TextDecoder('windows-1252').decode(data)
  }
}

function formatClock(seconds: number): string {
  const tenths = Math.round(seconds * 10)
  const h = Math.floor(tenths / 36000)
  const m = Math.floor((tenths % 36000) / 600)
  const s = Math.floor((tenths % 600) / 10)
  const fraction = tenths % 10 ? `.${tenths % 10}` : ''
  return `[%clk ${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${fraction}]`
}

const TAG_ORDER = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result']

export function toPgn(tree: GameTree): string {
  const root = getNode(tree, ROOT)
  const headers: Record<string, string> = {
    Event: '?',
    Site: '?',
    Date: '????.??.??',
    Round: '?',
    White: '?',
    Black: '?',
    Result: '*',
    ...tree.headers,
  }
  if (root.fen !== START_FEN) {
    headers.SetUp = '1'
    headers.FEN = root.fen
  }
  const names = [...TAG_ORDER, ...Object.keys(headers).filter((name) => !TAG_ORDER.includes(name))]
  const tags = names.map((name) => `[${name} "${headers[name]!.replace(/(["\\])/g, '\\$1')}"]`).join('\n')

  const words: string[] = []
  const writeComment = (node: Pick<MoveNode, 'comment' | 'clock' | 'commands'>) => {
    const parts = [...(node.commands ?? []), node.clock === undefined ? '' : formatClock(node.clock), node.comment?.replace(/[{}]/g, '') ?? '']
    const text = parts.filter(Boolean).join(' ')
    if (text) words.push(`{ ${text} }`)
    return Boolean(text)
  }
  const writeMove = (id: number, forceNumber: boolean): boolean => {
    const node = getNode(tree, id)
    const { number, side } = moveLabel(tree, node)
    if (side === 'w') words.push(`${number}.`)
    else if (forceNumber) words.push(`${number}...`)
    words.push(node.san)
    for (const nag of node.nags ?? []) words.push(`$${nag}`)
    return writeComment(node)
  }
  const writeLine = (from: number, forceNumber: boolean) => {
    let parent = from
    let force = forceNumber
    for (;;) {
      const [main, ...variations] = getNode(tree, parent).children
      if (main === undefined) return
      const commented = writeMove(main, force)
      for (const variation of variations) {
        words.push('(')
        writeMove(variation, true)
        writeLine(variation, false)
        words.push(')')
      }
      force = commented || variations.length > 0
      parent = main
    }
  }
  writeComment(root)
  writeLine(ROOT, true)
  words.push(headers.Result!)

  const lines: string[] = []
  let line = ''
  // A command such as "[%clk 0:03:04]" is never broken over two lines: not every program reads that.
  for (const word of joinWords(words).match(/\[%[^\]]*\]|\S+/g) ?? []) {
    if (line && line.length + word.length + 1 > 80) {
      lines.push(line)
      line = word
    } else {
      line = line ? `${line} ${word}` : word
    }
  }
  lines.push(line)
  return `${tags}\n\n${lines.join('\n')}\n`
}

/** Brackets sit against the moves of a variation. Comments are left exactly as written. */
function joinWords(words: readonly string[]): string {
  let text = ''
  for (const word of words) text += !text || text.endsWith('(') || word === ')' ? word : ` ${word}`
  return text
}

export function headerResult(headers: Record<string, string>): GameResult {
  const result = headers.Result ?? '*'
  return RESULTS.includes(result) ? (result as GameResult) : '*'
}
