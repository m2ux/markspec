import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFile, readdir, realpath, rmdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { parse } from 'yaml'
import type { BundleProcessEvent, BundleRequest, BundleResult } from '@shared/types/bundles'
import { expandBundlePath } from '@shared/types/bundles'
import { resolveLocalLinkTarget } from '../filesystem'
import { resolveCommand } from '../utils/resolveCommand'
import { readBundleChoices, requestedChoiceLabels } from './choices'

type GeneratedBundle = { status: 'published'; folder: string; files: string[] }
type GenerationResult = Exclude<BundleResult, { status: 'published' }> | GeneratedBundle

const exec = promisify(execFile)
const pfOptions = { timeout: 120_000, maxBuffer: 1024 * 1024, windowsHide: true }

const segment = (value: string): string => {
  const name = Array.from(value.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, '-'))
    .slice(0, 80).join('').replace(/^-+|-+$/g, '')
  return !name || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name) ? 'bundle-' + (name || 'source') : name
}

export function bundleOutputPath(template: string, source: string, filename: string, link: string, root: string | null, time: Date): string {
  if (!template.trim()) return path.join(homedir(), 'MarkSpec Bundles')
  const folderName = path.basename(path.dirname(source))
  const date = [time.getFullYear(), time.getMonth() + 1, time.getDate()]
    .map(part => String(part).padStart(2, '0')).join('-')
  const clock = [time.getHours(), time.getMinutes(), time.getSeconds()]
    .map(part => String(part).padStart(2, '0')).join('-')
  const destination = expandBundlePath(template.trim(), {
    project: segment((root && path.basename(root)) || folderName),
    sourceFolder: segment(folderName),
    filename: segment(filename),
    link: segment(link.trim() || filename),
    date,
    dateTime: date + '_' + clock
  })
  if (!path.isAbsolute(destination)) throw new Error('Enter an absolute bundle output path in Settings.')
  return path.normalize(destination)
}

function entryFor(source: string, href: string, title: string): { cwd: string; ref: string; filename: string } {
  if (!path.isAbsolute(source)) throw new Error('Save the source document before generating a bundle.')
  const cwd = path.dirname(source)
  const target = href.trim()
  const fileUrl = /^file:/i.test(target) ? new URL(target) : null
  if (!target || (!fileUrl && (/^(?![a-z]:[/\\])[a-z][a-z0-9+.-]*:/i.test(target) || /^[/\\]{2}/.test(target))))
    throw new Error('Choose a link to a local Prosiform Markdown document.')
  const { pathname, anchor } = fileUrl
    ? { pathname: fileURLToPath(fileUrl), anchor: fileUrl.hash.slice(1) }
    : target.startsWith('#')
      ? { pathname: source, anchor: target.slice(1) }
      : resolveLocalLinkTarget(target, cwd)
  const extension = path.extname(pathname)
  if (!['.md', '.markdown'].includes(extension.toLowerCase())) {
    throw new Error('Choose a link to a local Prosiform Markdown document.')
  }
  const encoded = encodePfPath(path.relative(cwd, pathname))
  const fragment = anchor ? '#' + anchor.replace(/[\s<>\\]/g, encodeURIComponent) : ''
  const escaped = title.replaceAll('&', '&amp;').replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  return {
    cwd,
    ref: '[bundle](<' + encoded + fragment + '>' + (title ? ' "' + escaped + '"' : '') + ')',
    filename: path.basename(pathname, extension)
  }
}

const encodePfPath = (pathname: string): string => pathname.split(path.sep).map(encodeURIComponent).join('/')

const inside = (root: string, file: string): boolean => {
  const relative = path.relative(root, file)
  return !!relative && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)
}

async function publishedBundle(directory: string): Promise<GeneratedBundle> {
  const runs = await readdir(directory, { withFileTypes: true })
  const [run] = runs
  if (runs.length !== 1 || !run?.isDirectory() || !run.name.endsWith('.bundles'))
    throw new Error('pf did not publish a bundle folder.')
  const folder = await realpath(path.join(directory, run.name))
  const ledger = parse(await readFile(path.join(folder, 'ledger.yaml'), 'utf8'), { maxAliasCount: 0 }) as {
    bundles?: Array<{ file?: unknown; role?: unknown }>
  } | null
  const records = ledger?.bundles
  const entries = Array.isArray(records) ? records.filter(record => record?.role === 'entry') : []
  const [entry] = entries
  if (!records || entries.length !== 1 || !entry)
    throw new Error('The pf ledger does not identify the entry bundle.')
  const files = await Promise.all([entry, ...records.filter(record => record !== entry)].map(async record => {
    if (typeof record?.file !== 'string' || !record.file.endsWith('.bundle.md') || path.isAbsolute(record.file))
      throw new Error('Invalid bundle path in the pf ledger.')
    const pathname = path.resolve(folder, record.file)
    if (!inside(folder, pathname) || await realpath(pathname) !== pathname || !(await stat(pathname)).isFile())
      throw new Error('A file in the pf ledger is outside the published bundle folder.')
    return pathname
  }))
  return { status: 'published', folder, files }
}

async function readFailure(runPf: (args: string[]) => Promise<{ stdout: string }>, error: unknown): Promise<GenerationResult> {
  const stderr = (error as { stderr?: string })?.stderr?.trim()
  const fallback = error instanceof Error ? error.message : String(error)
  if (!stderr) return { status: 'failed', message: fallback }
  const diagnostics: Array<{ severity?: string; code?: string; message?: string; remedy?: string; resolved?: string }> = []
  for (const line of stderr.split('\n')) {
    try {
      diagnostics.push(JSON.parse(line))
    } catch { /* An unrecognized CLI still reports its original error below. */ }
  }
  const errors = diagnostics.filter(item => item?.severity === 'error')
  const [first] = errors
  if (!first) return { status: 'failed', message: stderr }
  const labels = first.code === 'E_ALTERNATIVE_UNRESOLVED' ? requestedChoiceLabels(first.remedy ?? '') : []
  if (errors.length === 1 && labels.length && first.resolved) {
    const { stdout } = await runPf(['--presets=' + encodePfPath(first.resolved)])
    return { status: 'choices', groups: readBundleChoices(stdout, labels) }
  }
  return { status: 'failed', message: errors.map(item => [item.message, item.remedy].filter(Boolean).join('\n')).join('\n\n') }
}

export async function generateBundle(
  request: BundleRequest,
  template: string,
  report: (output: BundleProcessEvent) => void
): Promise<GenerationResult> {
  let directory: string | undefined
  try {
    if (!request || !request.source) throw new Error('Save the source document before generating a bundle.')
    const { href, source, title, label, origin, startedAt, picks } = request
    if (!Array.isArray(picks) || picks.length > 256 || picks.some(pick => typeof pick !== 'string' || pick.length > 1024)
      || !Number.isFinite(new Date(startedAt).getTime())) throw new Error('Invalid bundle request.')
    const entry = entryFor(source, href, title)
    const executable = await resolveCommand('pf')
    if (!executable) throw new Error('Prosiform pf was not found. Install pf so MarkSpec can find it on your PATH.')
    // A relative PATH entry is relative to the app, even when pf reads in a document's directory.
    const env = { ...process.env, PATH: process.env.PATH?.split(path.delimiter).map(dir => path.resolve(dir)).join(path.delimiter) }
    const { cwd } = entry
    const runPf = (args: string[]) => {
      report({ kind: 'command', executable, args, cwd })
      const completion = exec(executable, args, { cwd, env, ...pfOptions })
      const { child } = completion
      child.stdout?.on('data', (text: string) => report({ kind: 'stdout', text }))
      child.stderr?.on('data', (text: string) => report({ kind: 'stderr', text }))
      return completion.finally(() => {
        report({ kind: 'exit', code: child.exitCode, signal: child.signalCode })
      })
    }
    const parent = bundleOutputPath(template, source, entry.filename, label, origin.root, new Date(startedAt))
    // pf resolves choices before creating the output directory and can replace an existing run.
    directory = path.join(parent, 'run-' + randomUUID())
    try {
      await runPf([
        '-d', 'json', '--ledger', '-o', directory,
        ...picks.map(pick => '--pick=' + pick), entry.ref
      ])
    } catch (error) {
      return await readFailure(runPf, error)
    }
    return await publishedBundle(directory)
  } catch (error) {
    return { status: 'failed', message: error instanceof Error ? error.message : String(error) }
  } finally {
    // pf may create an empty run directory if publication fails.
    if (directory) await rmdir(directory).catch(() => {})
  }
}
