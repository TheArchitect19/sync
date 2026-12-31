import { describe, expect, it } from 'vitest'
import { toCsv } from './csv'

describe('toCsv', () => {
  it('quotes commas, quotes and new lines', () => {
    const csv = toCsv([{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], [{ a: 'x, y', b: 'say "hi"' }, { a: 1 }])
    expect(csv).toBe('A,B\n"x, y","say ""hi"""\n1,')
  })
})
