const SEPARATOR_ROW = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/
const TABLE_ROW = /^\s*\|.*\|\s*$/

/** A table row's cells; an escaped pipe (\|) stays inside its cell. */
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim())

/**
 * A markdown reply as plain text to paste anywhere: table rows become tab-separated lines (columns in a sheet),
 * bold markers and escapes are dropped, everything else stays as written.
 */
export function copyText(markdown: string): string {
  return markdown
    .split('\n')
    .filter(line => !SEPARATOR_ROW.test(line))
    .map(line => (TABLE_ROW.test(line) ? cells(line).join('\t') : line))
    .join('\n')
    .replace(/(?<!\\)\*\*/g, '')
    .replace(/\\([\\`*_{}[\]<>()#+\-.!|~])/g, '$1')
}
