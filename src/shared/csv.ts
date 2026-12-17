/**
 * CSV with a formula-injection guard. Taken from Project 1's csv.ts and
 * widened: a cell starting with =, +, -, @, tab or carriage return is
 * prefixed with an apostrophe so a spreadsheet shows it as text.
 */
function cell(value: string | number): string {
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: readonly string[], rows: ReadonlyArray<ReadonlyArray<string | number>>): string {
  return [header, ...rows].map((line) => line.map(cell).join(',')).join('\r\n') + '\r\n';
}
