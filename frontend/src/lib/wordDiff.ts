/** One piece of a word-level comparison: kept, removed (only in `before`) or added. */
export type Piece = { kind: 'same' | 'removed' | 'added'; text: string }

/**
 * The changes between two texts, word by word (spaces and line breaks count as words, so a
 * fixed double space shows too). A longest-common-subsequence diff: fine for a post.
 */
export function wordDiff(before: string, after: string): Piece[] {
  const a = before.split(/(\s+)/).filter(Boolean)
  const b = after.split(/(\s+)/).filter(Boolean)
  const n = a.length
  const m = b.length
  const lcs = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const out: Piece[] = []
  const push = (kind: Piece['kind'], text: string) => {
    const last = out[out.length - 1]
    if (last?.kind === kind) last.text += text
    else out.push({ kind, text })
  }
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push('same', a[i])
      i++
      j++
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) push('removed', a[i++])
    else push('added', b[j++])
  }
  while (i < n) push('removed', a[i++])
  while (j < m) push('added', b[j++])
  return out
}

/** How many mistakes were fixed: each run of changes between kept text counts once. */
export function fixCount(pieces: Piece[]): number {
  let count = 0
  for (let i = 0; i < pieces.length; i++)
    if (pieces[i].kind !== 'same' && (i === 0 || pieces[i - 1].kind === 'same')) count++
  return count
}
