import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'yaml'
import type { BundleChoice } from '@shared/types/bundles'
import { resolveLocalLinkTarget } from '../filesystem'

type Preset = {
  choice?: unknown
  subst?: { scope?: unknown; pairs?: unknown }
  imports?: unknown
}

function resolvePresetReference(reference: string, file: string): { pathname: string; anchor: string } {
  const hash = reference.indexOf('#')
  const name = hash < 0 ? reference : reference.slice(0, hash)
  return {
    pathname: name ? resolveLocalLinkTarget(name, path.dirname(file)).pathname : file,
    anchor: hash < 0 ? '' : decodeURIComponent(reference.slice(hash + 1))
  }
}

export async function entryRoutesMissingTarget(
  entry: string, cwd: string, target: { reference: string; source: string },
  canReadReplacement: (pathname: string, anchor: string) => Promise<boolean>
): Promise<boolean> {
  const writer = path.resolve(cwd, target.source.replace(/(?::\d+){1,2}$/, ''))
  const missing = resolvePresetReference(target.reference, writer)
  const frontmatter = /^\uFEFF?---\r?\n([\s\S]*?)^(?:---|\.\.\.)(?:\r?\n|$)/m
  const head = frontmatter.exec(await readFile(entry, 'utf8'))
  if (!head || head.index !== 0) return false
  const { prosiform } = parse(head[1], { maxAliasCount: 0 }) as { prosiform?: Record<string, Preset> }
  const queue = Object.values(prosiform ?? {})
    .filter(preset => preset?.choice && (writer === entry || preset.subst?.scope === 'run'))
    .map(preset => ({ file: entry, preset }))
  const visited = new Set<string>()
  const checkedReplacements = new Set<string>()
  for (const { file, preset } of queue) {
    if (Array.isArray(preset.subst?.pairs)) {
      for (const pair of preset.subst.pairs) {
        if (!pair || typeof pair !== 'object') continue
        for (const [key, substitute] of Object.entries(pair)) {
          if (typeof substitute !== 'string') continue
          const { pathname, anchor } = resolvePresetReference(key, file)
          if (pathname !== missing.pathname || (anchor && anchor !== missing.anchor)) continue
          // A replacement path is relative to the document named by the key.
          const replacement = resolvePresetReference(substitute, pathname)
          const replacementAnchor = replacement.anchor || missing.anchor
          const identity = JSON.stringify([replacement.pathname, replacementAnchor])
          if (checkedReplacements.has(identity)) continue
          checkedReplacements.add(identity)
          const available = await stat(replacement.pathname).then(file => file.isFile()).catch(() => false)
          if (available && await canReadReplacement(replacement.pathname, replacementAnchor)) return true
        }
      }
    }
    if (!Array.isArray(preset.imports)) continue
    for (const imported of preset.imports) {
      if (typeof imported?.path !== 'string' || typeof imported.preset !== 'string') continue
      const settings = resolveLocalLinkTarget(imported.path, path.dirname(file)).pathname
      const name = imported.preset.trim().toLowerCase()
      const key = JSON.stringify([settings, name])
      if (visited.has(key)) continue
      visited.add(key)
      const entries = parse(await readFile(settings, 'utf8'), { maxAliasCount: 0 }) as Record<string, Preset>
      const match = Object.keys(entries ?? {}).find(entry => entry.trim().toLowerCase() === name)
      if (match && entries[match]) queue.push({ file: settings, preset: entries[match] })
    }
  }
  return false
}

export function readRequiredChoices(diagnostic: {
  required_groups?: unknown
  presets?: { groups?: unknown }
}): BundleChoice[] {
  const { required_groups: names, presets } = diagnostic
  const groups = presets?.groups
  const invalidDisclosure = 'pf returned an invalid list of required alternatives.'
  if (!Array.isArray(names) || !names.length || new Set(names).size !== names.length || !Array.isArray(groups))
    throw new Error(invalidDisclosure)

  return names.map(name => {
    if (name !== null && (typeof name !== 'string' || !name)) throw new Error(invalidDisclosure)
    const [group, duplicate] = groups.filter(group => group?.name === name)
    const options = group?.alternatives
    if (duplicate || !Array.isArray(options) || !options.length) throw new Error(invalidDisclosure)
    const alternatives = options.map(option => {
      if (typeof option?.name !== 'string' || !option.name.trim() || typeof option.choice !== 'string')
        throw new Error(invalidDisclosure)
      return { name: option.name, description: option.choice }
    })
    if (new Set(alternatives.map(option => option.name)).size !== alternatives.length) throw new Error(invalidDisclosure)
    return { name: name ?? '', alternatives }
  })
}

const groupSuffix = '  one in force wherever the bundled content depends on it'
const pickRemedy = /^Select one alternative for (.+) with one --pick\.$/

export const requestedChoiceLabels = (remedy: string): string[] => {
  const lines = remedy.split('\n')
  const labels = lines.map(line => pickRemedy.exec(line)?.[1])
  return labels.every((label): label is string => !!label) ? labels : []
}

// The text listing aligns columns with spaces. The diagnostic disambiguates
// names and descriptions that contain spaces or punctuation.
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
