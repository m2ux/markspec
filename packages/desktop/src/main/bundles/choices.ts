import type { BundleChoice } from '@shared/types/bundles'

const groupSuffix = '  one in force wherever the bundled content depends on it'
const pickRemedy = /^Select one alternative for (.+) with one --pick\.$/

export const requestedChoiceLabels = (remedy: string): string[] => {
  const lines = remedy.split('\n')
  const labels = lines.map(line => pickRemedy.exec(line)?.[1])
  return labels.every((label): label is string => !!label) ? labels : []
}

// The CLI lists choices as aligned text. The diagnostic confirms the exact names
// and descriptions, including when either contains spaces or punctuation.
export function readBundleChoices(listing: string, labels: string[]): BundleChoice[] {
  const sections = listing.split('\n\n').slice(1).map(section => section.split('\n'))
  return labels.map(label => {
    const matches: BundleChoice[] = []
    for (const [heading, ...lines] of sections) {
      if (!heading?.endsWith(groupSuffix)) continue
      const name = heading.slice(0, -groupSuffix.length)
      const quote = name.includes("'") && !name.includes('"') ? '"' : "'"
      const escaped = name.replaceAll('\\', '\\\\').replaceAll(quote, '\\' + quote)
      const named = 'group ' + quote + escaped + quote
      const group = name === 'alternatives' && label.startsWith('choice group (') ? 'choice group' : named
      if (!label.startsWith(group + ' (')) continue
      const rows = lines.filter(line => /^ {2}\S/.test(line)).map(line => Array.from(line))
      if (!rows.length) continue
      const first = rows[0].slice(2).join('')
      for (const gap of first.matchAll(/ {2,}(?=\S)/g)) {
        const column = 2 + Array.from(first.slice(0, gap.index + gap[0].length)).length
        if (!rows.every(row => row[column - 2] === ' ' && row[column - 1] === ' ')) continue
        const alternatives = rows.map(row => ({
          name: row.slice(2, column).join('').trimEnd(),
          description: row.slice(column).join('')
        }))
        if (alternatives.some(item => !item.name || !item.description)) continue
        const members = alternatives.map(item => item.name + ': ' + item.description).join('; ')
        if (label === group + ' (' + members + ')') matches.push({
          name: group === 'choice group' ? '' : name,
          alternatives
        })
      }
    }
    if (matches.length !== 1) throw new Error('Could not identify the alternatives reported by pf.\n' + label)
    return matches[0]
  })
}
