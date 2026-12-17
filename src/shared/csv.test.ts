import { describe, expect, it } from 'vitest';
import { toCsv } from './csv.ts';

describe('toCsv', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(toCsv(['a', 'b'], [['x, y', 'say "hi"']])).toBe('a,b\r\n"x, y","say ""hi"""\r\n');
  });

  it('neutralises cells a spreadsheet would run as a formula', () => {
    const csv = toCsv(['v'], [['=HYPERLINK("x")'], ['+1'], ['-2'], ['@SUM(A1)'], ['\tcmd'], ['\rcmd']]);
    const cells = csv.trim().split('\r\n').slice(1);
    for (const c of cells) expect(c.replace(/^"/, '').startsWith("'")).toBe(true);
  });

  it('leaves numbers alone, including negative ones', () => {
    expect(toCsv(['n'], [[-5], [12.5]])).toBe('n\r\n-5\r\n12.5\r\n');
  });
});
