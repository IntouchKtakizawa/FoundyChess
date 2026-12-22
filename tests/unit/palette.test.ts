// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const css = readFileSync(new URL('../../src/styles/index.css', import.meta.url), 'utf8')

function luminance(hex: string) {
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return r! * 0.2126 + g! * 0.7152 + b! * 0.0722
}

for (const theme of ['dark', 'light']) {
  it(`checks solid text and classification colors in ${theme} mode`, () => {
    const block = css.split(`color-scheme: ${theme};`)[1]!.split('}')[0]!
    const colors = new Map([...block.matchAll(/--([a-z-]+): #([a-f0-9]{6});/g)].map(m => [m[1]!, luminance(m[2]!)]))
    const check = (fg: string, bg: string) => {
      const a = colors.get(fg)!
      const b = colors.get(bg)!
      const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
      expect(ratio, `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
    const classifications = [...colors.keys()].filter(k => k.startsWith('c-'))
    expect(classifications).toHaveLength(10)
    for (const bg of ['bg', 'surface', 'raised', 'well', 'sidebar']) {
      for (const fg of ['text', 'muted', 'faint', 'accent-text', 'pos', 'neg', ...classifications]) check(fg, bg)
    }
    check('on-accent', 'accent')
    check('on-accent', 'accent-hover')
  })
}
