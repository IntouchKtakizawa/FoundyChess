import { describe, expect, it } from 'vitest'
import { speedOf } from '@/features/chess/library'

describe('speedOf', () => {
  it.each([
    ['60+0', 'bullet'],
    ['180+2', 'blitz'],
    ['600', 'rapid'],
    ['1800+0', 'classical'],
    ['40/5400:1800', 'classical'],
    ['40/5400+30:1800+30', 'classical'],
    ['1/259200', 'correspondence'],
    ['-', 'untimed'],
    ['?', 'untimed'],
    ['*180', 'untimed'],
    [undefined, 'untimed'],
  ])('reads %s as %s', (tag, speed) => expect(speedOf(tag)).toBe(speed))
})
