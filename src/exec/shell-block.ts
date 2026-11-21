const OPENING_FENCE = /^( {0,3})(`{3,}|~{3,})(.*)$/
const CLOSING_FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/
const SHELLS = new Set(['sh', 'bash'])

const closes = (line: string, fence: string) => {
  const closing = line.match(CLOSING_FENCE)?.[1]
  return closing !== undefined && closing[0] === fence[0] && closing.length >= fence.length
}

// The first fenced code block whose info string is sh or bash, as in CommonMark: a block with no closing fence runs to the end.
export const shellBlock = (prompt: string): string | undefined => {
  const lines = prompt.split(/\r?\n/)
  for (let start = 0; start < lines.length; start++) {
    const opening = lines[start].match(OPENING_FENCE)
    if (!opening) continue
    const [, indent, fence, info] = opening
    if (fence[0] === '`' && info.includes('`')) continue
    const found = lines.findIndex((line, index) => index > start && closes(line, fence))
    const end = found === -1 ? lines.length : found
    if (SHELLS.has(info.trim().split(/\s+/)[0]))
      return lines
        .slice(start + 1, end)
        .map((line) => line.replace(new RegExp(`^ {0,${indent.length}}`), ''))
        .join('\n')
    start = end
  }
  return undefined
}
