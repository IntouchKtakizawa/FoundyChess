import { spawn, type ChildProcess } from 'node:child_process'
import { resolve } from 'node:path'
import type { EngineTransport } from '@/features/engine/client'

/** Runs the same Stockfish build that ships to the browser, over stdin and stdout. */
export function nodeEngine(onSpawn?: (child: ChildProcess) => void): EngineTransport {
  const child = spawn(process.execPath, [resolve('node_modules/stockfish/bin/stockfish-19-lite-single.js')], { stdio: ['pipe', 'pipe', 'ignore'] })
  onSpawn?.(child)
  let buffer = ''
  let ended = false
  const transport: EngineTransport = {
    onmessage: null,
    onerror: null,
    postMessage: (message) => void child.stdin.write(`${message}\n`),
    terminate: () => {
      ended = true
      child.kill()
    },
  }
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk: string) => {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) transport.onmessage?.({ data: line })
  })
  child.on('error', (error) => transport.onerror?.({ message: error.message }))
  child.on('exit', () => !ended && transport.onerror?.({ message: 'The engine process ended.' }))
  // Writing to a process that has just died must not end the test run.
  child.stdin.on('error', () => {})
  return transport
}
