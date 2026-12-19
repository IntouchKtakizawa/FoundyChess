import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import type { EngineTransport } from '@/features/engine/client'

/** Runs the same Stockfish build that ships to the browser, over stdin and stdout. */
export function nodeEngine(): EngineTransport {
  const child = spawn(process.execPath, [resolve('node_modules/stockfish/bin/stockfish-19-lite-single.js')], { stdio: ['pipe', 'pipe', 'ignore'] })
  let buffer = ''
  const transport: EngineTransport = {
    onmessage: null,
    onerror: null,
    postMessage: (message) => void child.stdin.write(`${message}\n`),
    terminate: () => void child.kill(),
  }
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk: string) => {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) transport.onmessage?.({ data: line })
  })
  child.on('error', (error) => transport.onerror?.({ message: error.message }))
  return transport
}
