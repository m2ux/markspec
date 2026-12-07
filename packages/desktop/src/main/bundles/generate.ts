import { execFile } from 'node:child_process'
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, rmdir, stat } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { move } from 'fs-extra'
import { parse } from 'yaml'
import writeFileAtomic from 'write-file-atomic'
import { contentSha256 } from 'common/filesystem'
import type { BundleProcessEvent, BundleRequest, BundleResult } from '@shared/types/bundles'
import { expandBundlePath } from '@shared/types/bundles'
import { resolveLocalLinkTarget } from '../filesystem'
import { resolveCommand } from '../utils/resolveCommand'
import { readBundleChoices, requestedChoiceLabels } from './choices'

type GeneratedBundle = { status: 'published'; folder: string; files: string[] }
type GenerationResult = Exclude<BundleResult, { status: 'published' }> | GeneratedBundle

const exec = promisify(execFile)
const pfOptions = { timeout: 120_000, maxBuffer: 1024 * 1024, windowsHide: true }
const publishing = new Map<string, Promise<GenerationResult>>()

export function temporaryBundleRoot(userData: string): string {
  const profile = contentSha256(JSON.stringify([process.getuid?.(), userData]))
  return path.join(tmpdir(), 'markspec-bundles-' + profile.slice(0, 32))
}

const privateMode = (mode: number): boolean => (mode & 0o077) === 0

async function ensurePrivateBundleDirectory(directory: string): Promise<void> {
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const folder = await lstat(directory)
  const owner = process.getuid?.()
  if (!folder.isDirectory() || (owner !== undefined && (folder.uid !== owner || !privateMode(folder.mode)))) {
    throw new Error('The temporary bundle directory is unavailable.')
  }
}

const segment = (value: string): string => {
  const name = Array.from(value.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, '-'))
    .slice(0, 80).join('').replace(/^-+|-+$/g, '')
  return !name || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name) ? 'bundle-' + (name || 'source') : name
}

export function bundleOutputPath(template: string, source: string, filename: string, link: string, root: string | null, time: Date): string {
  if (!template.trim()) return tmpdir()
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

function entryFor(source: string, href: string, title: string, label: string): { cwd: string; ref: string; pathname: string; filename: string } {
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
  const destination = encoded + fragment
  const linkTarget = /[()]/.test(destination) ? '<' + destination + '>' : destination
  const linkLabel = label.replace(/[\r\n]+/g, ' ').replace(/[\\[\]&<>\x60*_~!]/g, '\\$&')
  const escaped = title.replaceAll('&', '&amp;').replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  return {
    cwd,
    pathname,
    ref: '[' + linkLabel + '](' + linkTarget + (title ? ' "' + escaped + '"' : '') + ')',
    filename: path.basename(pathname, extension)
  }
}

const encodePfPath = (pathname: string): string => pathname.split(path.sep).map(encodeURIComponent).join('/')

const inside = (root: string, file: string): boolean => {
  const relative = path.relative(root, file)
  return !!relative && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)
}

async function bundleFolders(directory: string): Promise<Map<string, string>> {
  try {
    if (!(await lstat(directory)).isDirectory()) throw new Error('The bundle run path is not a directory.')
    const entries = await readdir(directory, { withFileTypes: true })
    const runs = entries.filter(entry => entry.isDirectory() && entry.name.endsWith('.bundles'))
    return new Map(await Promise.all(runs.map(async run => {
      const pathname = path.join(directory, run.name)
      const { ino, birthtimeNs, mtimeNs } = await lstat(pathname, { bigint: true })
      return [pathname, [ino, birthtimeNs, mtimeNs].join(':')] as const
    })))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return new Map()
    throw error
  }
}

async function existingTemporaryBundleRun(directory: string): Promise<Map<string, string> | undefined> {
  const owner = process.getuid?.()
  const folder = await lstat(directory).catch(() => undefined)
  if (!folder?.isDirectory()) return undefined
  if (owner === undefined) {
    const home = await realpath(homedir()).catch(() => undefined)
    const parent = await realpath(path.dirname(directory)).catch(() => undefined)
    if (!home || !parent || !inside(home, parent)) return undefined
  } else if (folder.uid !== owner || !privateMode(folder.mode)) {
    return undefined
  }
  const published = await bundleFolders(directory)
  return published.size ? published : undefined
}

function bundleLedger(text: string) {
  const ledger = parse(text, { maxAliasCount: 0 }) as {
    bundles?: Array<{ file?: unknown; role?: unknown }>
    sources?: unknown
  } | null
  const records = ledger?.bundles
  const entries = Array.isArray(records) ? records.filter(record => record?.role === 'entry') : []
  const [entry] = entries
  if (!records || entries.length !== 1 || typeof entry?.file !== 'string')
    throw new Error('The pf ledger does not identify the entry bundle.')
  return { records, entry, sources: ledger?.sources }
}

async function findBundle(folders: Map<string, string> | undefined, entryFile: string): Promise<string | undefined> {
  for (const folder of folders?.keys() ?? []) {
    try {
      const text = await readFile(path.join(folder, 'ledger.yaml'), 'utf8')
      if (bundleLedger(text).entry.file === entryFile) return folder
    } catch {
      // An unreadable publication has no verified variant identity.
    }
  }
}

async function protectBundleInputs(target: string, cwd: string, sources: unknown): Promise<void> {
  if (!Array.isArray(sources) || !sources.length) throw new Error('The pf ledger does not identify the input files.')
  const folder = await realpath(target)
  for (const source of sources) {
    if (typeof source?.path !== 'string' || !source.path) throw new Error('Invalid input path in the pf ledger.')
    const pathname = path.resolve(cwd, source.path)
    const resolved = await realpath(pathname).catch(error => {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return pathname
      throw error
    })
    if ([pathname, resolved].some(file => !path.relative(folder, file) || inside(folder, file))) {
      throw new Error('The bundle destination contains an input file.\n' + resolved)
    }
  }
}

async function replaceBundle(staged: string, target: string, cwd: string, sources: unknown): Promise<void> {
  const transaction = await mkdtemp(path.join(path.dirname(target), '.bundle-publish-'))
  const incoming = path.join(transaction, 'incoming')
  const backup = path.join(transaction, 'previous')
  let keepBackup = false
  try {
    // Complete any cross-volume copy before moving the published folder.
    await move(staged, incoming)
    const current = await lstat(target).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (current) {
      if (!current.isDirectory()) throw new Error('The published bundle path is not a directory.')
      // pf protects its staging destination. The final folder needs the same check before replacement.
      await protectBundleInputs(target, cwd, sources)
      await rename(target, backup)
    }
    try {
      await rename(incoming, target)
    } catch (error) {
      if (current) {
        try {
          await rename(backup, target)
        } catch {
          keepBackup = true
          throw new Error('Could not restore the previous bundle. It is saved at ' + backup, { cause: error })
        }
      }
      throw error
    }
  } finally {
    if (!keepBackup) await rm(transaction, { recursive: true, force: true }).catch(() => {})
  }
}

async function readBundle(pathname: string): Promise<{ bundle: GeneratedBundle; sources: unknown }> {
  const folder = await realpath(pathname)
  const { records, entry, sources } = bundleLedger(await readFile(path.join(folder, 'ledger.yaml'), 'utf8'))
  const files = await Promise.all([entry, ...records.filter(record => record !== entry)].map(async record => {
    if (typeof record?.file !== 'string' || !record.file.endsWith('.bundle.md') || path.isAbsolute(record.file))
      throw new Error('Invalid bundle path in the pf ledger.')
    const pathname = path.resolve(folder, record.file)
    if (!inside(folder, pathname) || await realpath(pathname) !== pathname || !(await stat(pathname)).isFile())
      throw new Error('A file in the pf ledger is outside the published bundle folder.')
    return pathname
  }))
  return { bundle: { status: 'published', folder, files }, sources }
}

async function rememberBundleParent(userData: string, id: string, parent: string): Promise<string> {
  const file = path.join(userData, 'bundle-destinations', id)
  try {
    const stored = await readFile(file, 'utf8')
    if (!path.isAbsolute(stored)) throw new Error('Invalid saved bundle destination.')
    return stored
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    await mkdir(path.dirname(file), { recursive: true })
    await writeFileAtomic(file, parent, { encoding: 'utf8', mode: 0o600 })
    return parent
  }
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
  userData: string,
  report: (output: BundleProcessEvent) => void
): Promise<GenerationResult> {
  try {
    if (!request || !request.source) throw new Error('Save the source document before generating a bundle.')
    const { href, source, title, label, origin, startedAt, picks } = request
    if (!Array.isArray(picks) || picks.length > 256 || picks.some(pick => typeof pick !== 'string' || pick.length > 1024)
      || !Number.isFinite(new Date(startedAt).getTime())) throw new Error('Invalid bundle request.')
    const entry = entryFor(source, href, title, label)
    const executable = await resolveCommand('pf')
    if (!executable) throw new Error('Prosiform pf was not found. Install pf so MarkSpec can find it on your PATH.')
    // A relative PATH entry is relative to the app, even when pf reads in a document's directory.
    const env = { ...process.env, PATH: process.env.PATH?.split(path.delimiter).map(dir => path.resolve(dir)).join(path.delimiter) }
    const { cwd } = entry
    const sourceRoot = await realpath(cwd)
    const runPf = (args: string[]) => {
      report({ kind: 'command', executable, args })
      const completion = exec(executable, args, { cwd: sourceRoot, env, ...pfOptions })
      const { child } = completion
      child.stdout?.on('data', (text: string) => report({ kind: 'stdout', text }))
      child.stderr?.on('data', (text: string) => report({ kind: 'stderr', text }))
      return completion.finally(() => {
        report({ kind: 'exit', code: child.exitCode, signal: child.signalCode })
      })
    }
    const temporaryRoot = template.trim() ? undefined : temporaryBundleRoot(userData)
    const parentAt = (time: Date) => temporaryRoot ?? bundleOutputPath(template, source, entry.filename, label, origin.root, time)
    const sourceIdentity = [sourceRoot, path.relative(cwd, entry.pathname)]
    // pf names each effective selection within a destination shared by this source.
    const idFor = (parent: string): string => contentSha256(JSON.stringify([template.trim(), parent, ...sourceIdentity]))
    const id = idFor(parentAt(new Date(2000, 0, 1)))
    const previous = publishing.get(id)
    const operation = (previous ?? Promise.resolve()).catch(() => {}).then(async() => {
      const destination = parentAt(new Date(startedAt))
      const parent = /\{date(?:Time)?\}/.test(template)
        ? await rememberBundleParent(userData, id, destination)
        : destination
      const directory = path.join(parent, 'run-' + id.slice(0, 32))
      const systemTemp = tmpdir()
      const legacyDirectory = path.join(systemTemp, 'run-' + idFor(systemTemp).slice(0, 32))
      let staging: string | undefined
      const selection = [...picks.map(pick => '--pick=' + pick), entry.ref]
      if (temporaryRoot) {
        await ensurePrivateBundleDirectory(temporaryRoot)
        const legacy = await existingTemporaryBundleRun(legacyDirectory)
        if (legacy) {
          // Choose the destination from the same pf result that will be published.
          staging = await mkdtemp(path.join(temporaryRoot, '.bundle-stage-'))
        } else {
          await ensurePrivateBundleDirectory(directory)
        }
      }
      const output = staging ?? directory
      try {
        const before = await bundleFolders(output)
        try {
          await runPf(['-d', 'json', '--ledger', '-o', output, ...selection])
        } catch (error) {
          if (!staging && before.size === 0) await rmdir(output).catch(() => {})
          return await readFailure(runPf, error)
        }
        const after = await bundleFolders(output)
        const changed = [...after].filter(([folder, identity]) => before.get(folder) !== identity)
        if (changed.length !== 1) throw new Error('pf did not publish a single bundle folder.')
        const { bundle, sources } = await readBundle(changed[0][0])
        if (!staging) return bundle

        const entryFile = path.relative(bundle.folder, bundle.files[0]).split(path.sep).join('/')
        const existing = await findBundle(await existingTemporaryBundleRun(directory), entryFile)
          ?? await findBundle(await existingTemporaryBundleRun(legacyDirectory), entryFile)
        const target = existing ?? path.join(directory, path.basename(bundle.folder))
        if (path.dirname(target) === directory) await ensurePrivateBundleDirectory(directory)
        await replaceBundle(bundle.folder, target, sourceRoot, sources)
        return (await readBundle(target)).bundle
      } finally {
        if (staging) await rm(staging, { recursive: true, force: true }).catch(() => {})
      }
    })
    publishing.set(id, operation)
    try {
      return await operation
    } finally {
      if (publishing.get(id) === operation) publishing.delete(id)
    }
  } catch (error) {
    return { status: 'failed', message: error instanceof Error ? error.message : String(error) }
  }
}
