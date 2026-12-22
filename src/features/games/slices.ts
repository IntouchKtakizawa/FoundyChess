/** Lets the browser paint and answer input. Unlike a timer it is not slowed down in a background tab. */
export function nextTask(): Promise<void> {
  if (typeof MessageChannel === 'undefined') return new Promise((resolve) => setTimeout(resolve, 0))
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(null)
  })
}

/** Call after each piece of work in a long loop. Pauses once `ms` of work have passed, and then answers true. */
export function slicer(ms = 12): () => Promise<boolean> {
  let started = performance.now()
  return async () => {
    if (performance.now() - started < ms) return false
    await nextTask()
    started = performance.now()
    return true
  }
}
