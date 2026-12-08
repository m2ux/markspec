import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { ElectronApplication, Locator, Page } from 'playwright'
import type { ApplicationState } from '../../src/shared/types/applicationState'
import { clickMenuById, expectNoRendererErrors, launchElectron, launchWithMarkdown, waitForMenuReady } from './helpers'

const hasPf = spawnSync('pf', ['-v'], { encoding: 'utf8' }).stdout?.includes('(prosiform-markdown)')
const pane = (page: Page, index: number) => page.locator('.document-pane[data-pane="' + index + '"]')
const tabs = (page: Page, index: number) => pane(page, index).locator('.tabs-container > li')
const treeFile = (page: Page, name: string) => page.locator('.project-tree .side-bar-file').getByText(name, { exact: true })
const bundleOutputMenuId = 'bundleOutputMenuItem'
const bundleOutputChecked = (app: ElectronApplication) => app.evaluate(({ Menu }, id) =>
  Menu.getApplicationMenu()?.getMenuItemById(id)?.checked, bundleOutputMenuId)
const railFolder = (page: Page, folder: string) =>
  page.locator('.folder-rail__item[data-folder-key=' + JSON.stringify(fs.realpathSync(folder)) + ']')
const readyBundleFolder = (page: Page) =>
  page.locator('.folder-rail__item').filter({ has: page.locator('.folder-rail__bundle-ready') })

const defaultBundleDirectory = (temp: string, entryDirectory: string) =>
  path.join(temp, 'prosiform-bundles', path.basename(entryDirectory))

function seedBundle(source: string, template: string, parent: string): string {
  const identity = JSON.stringify([template, parent, fs.realpathSync(source), 'entry.md'])
  const id = createHash('sha256').update(identity).digest('hex')
  return compileBundle(source, path.join(parent, 'run-' + id.slice(0, 32)))
}

function compileBundle(source: string, directory: string, ref = '[Run](entry.md)'): string {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
  const result = spawnSync('pf', ['-d', 'json', '--ledger', '-o', directory, ref], { cwd: source, encoding: 'utf8' })
  expect(result.status, result.stderr).toBe(0)
  const published = fs.readdirSync(directory).filter(name => name.endsWith('.bundles'))
  expect(published).toHaveLength(1)
  return path.join(directory, published[0])
}

test('the saved pf executable takes precedence over PATH until cleared', async() => {
  test.skip(process.platform === 'win32', 'The fixtures use executable shebangs.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-pf-executable-'))
  const localBuild = path.join(fixture, 'local pf build')
  const pathBuild = path.join(fixture, 'pf')
  fs.writeFileSync(localBuild, '#!/bin/sh\necho local build\nexit 1\n', { mode: 0o755 })
  fs.writeFileSync(pathBuild, '#!/bin/sh\necho PATH build\nexit 1\n', { mode: 0o755 })
  const { app, page } = await launchWithMarkdown('[Run](entry.md)\n', {
    preferences: { language: 'en', defaultOpenMode: 'read' },
    env: { PATH: fixture + path.delimiter + process.env.PATH }
  })
  const openSettings = async() => {
    const opened = app.waitForEvent('window')
    await page.evaluate(() => window.electron.ipcRenderer.send('mt::open-setting-window'))
    return opened
  }
  const closeSettings = async(settings: Page) => {
    const native = await app.browserWindow(settings)
    const closed = settings.waitForEvent('close')
    await native.evaluate(window => window.close())
    await closed
  }
  const setting = (settings: Page) => settings.locator('#setting-pfExecutablePath')
  const savedPath = () => page.evaluate(async() => {
    const preferences = await window.electron.ipcRenderer.invoke('mt::preferences::get')
    return preferences.pfExecutablePath
  })
  try {
    await interceptBundleMenu(app)
    const firstSettings = await openSettings()
    const row = setting(firstSettings)
    const executable = row.getByRole('textbox', { name: 'pf executable' })
    const save = row.getByRole('button', { name: 'Save', exact: true })
    await executable.fill('pf')
    await save.click()
    await expect(row.getByRole('alert')).toHaveText('Enter the absolute path to an executable file.')
    await executable.fill(localBuild)
    await save.click()
    await expect.poll(savedPath).toBe(localBuild)
    await closeSettings(firstSettings)

    const link = page.getByRole('link', { name: 'Run', exact: true })
    const output = page.getByRole('region', { name: 'Bundle Output' })
    const commands = output.locator('.bundle-process')
    await link.click({ button: 'right' })
    await expect(commands.first().getByRole('group', { name: 'pf stdout' })).toHaveText('local build')
    await expect(output.getByRole('status')).toHaveText('Bundle generation failed')

    fs.unlinkSync(localBuild)
    await link.click({ button: 'right' })
    await expect(output.getByText('The pf executable selected in Settings is unavailable or cannot be executed.', { exact: false }))
      .toContainText(localBuild)
    await expect(commands).toHaveCount(1)
    await expect(commands.first()).toHaveJSProperty('open', true)

    const reopened = await openSettings()
    const reopenedRow = setting(reopened)
    const savedExecutable = reopenedRow.getByRole('textbox', { name: 'pf executable' })
    await expect(savedExecutable).toHaveValue(localBuild)
    await savedExecutable.fill('')
    await reopenedRow.getByRole('button', { name: 'Save', exact: true }).click()
    await expect.poll(savedPath).toBe('')
    await closeSettings(reopened)

    await link.click({ button: 'right' })
    await expect(commands.nth(1).getByRole('group', { name: 'pf stdout' })).toHaveText('PATH build')
    await expect(commands.first()).toHaveJSProperty('open', false)
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

async function interceptBundleMenu(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeAllListeners('mt::menu::popup')
    ipcMain.on('mt::menu::popup', (event, items: Array<{ label?: string; id: string }>) => {
      const item = items.find(item => item.label === 'Generate Bundle' || item.label === 'Close all tabs')
      if (!item) return
      event.sender.send('mt::menu::click', { id: item.id })
      event.sender.send('mt::menu::closed')
    })
  })
}

async function expectChooserTheme(chooser: Locator): Promise<string> {
  const colours = await chooser.evaluate(dialog => {
    const probe = document.createElement('span')
    dialog.append(probe)
    const colour = (property: string): string => {
      probe.style.color = 'var(' + property + ')'
      return getComputedStyle(probe).color
    }
    const palette = {
      text: colour('--editorColor'),
      surface: colour('--floatBgColor'),
      input: colour('--inputBgColor'),
      action: colour('--buttonPrimaryBgColor')
    }
    probe.remove()
    return palette
  })
  await expect(chooser.locator('.bundle-choice-dialog')).toHaveCSS('background-color', colours.surface)
  await expect(chooser.locator('.el-dialog__title')).toHaveCSS('color', colours.text)
  await expect(chooser.locator('.el-select__wrapper').first()).toHaveCSS('background-color', colours.input)
  await expect(chooser.getByRole('button', { name: 'Generate Bundle' })).toHaveCSS('background-color', colours.action)
  return colours.surface
}

for (const mode of ['read', 'edit'] as const) {
  test(`the ${mode} link menu opens after the right button is released`, async() => {
    test.skip(process.platform !== 'linux', 'Linux fires the context-menu event on press.')
    const { app, page } = await launchWithMarkdown('[Bundle input](entry.md)\n', {
      preferences: { language: 'en', defaultOpenMode: mode }
    })
    try {
      await app.evaluate(({ ipcMain }) => {
        let popups = 0
        ipcMain.removeAllListeners('mt::menu::popup')
        ipcMain.on('mt::menu::popup', (_event, items: Array<{ label?: string }>) => {
          if (items.some(item => item.label === 'Generate Bundle')) popups++
        })
        ipcMain.handle('test::bundle-menu-popups', () => popups)
      })
      await page.evaluate(() => {
        document.addEventListener('contextmenu', event => {
          document.documentElement.dataset.contextButtons = String(event.buttons)
        }, { capture: true, once: true })
      })
      const link = page.getByText('Bundle input', { exact: true })
      await link.hover()
      await page.mouse.down({ button: 'right' })
      await expect(page.locator('html')).toHaveAttribute('data-context-buttons', '2')
      const popups = () => page.evaluate(() => {
        const invoke = window.electron.ipcRenderer.invoke as (channel: string) => Promise<number>
        return invoke('test::bundle-menu-popups')
      })
      expect(await popups()).toBe(0)
      await page.mouse.up({ button: 'right' })
      await expect.poll(popups).toBe(1)
    } finally {
      await app.close()
    }
  })
}

test('Bundle Output opens on the first run and collects output while hidden', async() => {
  test.skip(process.platform === 'win32', 'The fixture uses an executable shebang.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-pf-output-'))
  const release = path.join(fixture, 'finish')
  const invocation = path.join(fixture, 'invocation.json')
  const launched = path.join(fixture, 'launched')
  const reference = '[¬ workflow](workflow.md "?harness, ?profile")'
  const warning = 'Diagnostic from pf\n{"severity":"warning","message":"Check <b>this</b>","line":4,"id":9007199254740993}\n{"incomplete":\n'
  const firstDiagnostic = '{"stage":"first","severity":"error","message":"Structured failure","remedy":"Try again."}'
  const published = { published: true, entries: [{ name: 'Result: "ready"' }, []] }
  const result = JSON.stringify(published) + '\n'
  const source = path.join(fixture, 'source')
  const entry = path.join(source, 'index.md')
  fs.mkdirSync(source)
  fs.writeFileSync(entry, reference + '\n\n[Warning](warning.md)\n')
  fs.writeFileSync(path.join(fixture, 'pf'), [
    '#!/usr/bin/env node',
    'const fs = require("node:fs")',
    'const path = require("node:path")',
    'const args = process.argv.slice(2)',
    'fs.writeFileSync(' + JSON.stringify(launched) + ', String(Date.now()))',
    'if (args.at(-1) === "[Warning](warning.md)") {',
    '  const folder = path.join(args[args.indexOf("-o") + 1], "warning.bundles")',
    '  fs.mkdirSync(folder, { recursive: true })',
    '  fs.writeFileSync(path.join(folder, "warning.bundle.md"), "# Bundle with a warning\\n")',
    '  fs.writeFileSync(path.join(folder, "ledger.yaml"), "sources: [{path: warning.md}]\\nbundles: [{file: warning.bundle.md, role: entry, document: warning.md, selected: []}]\\n")',
    '  process.stdout.write(' + JSON.stringify(result) + ')',
    '  process.stderr.write(' + JSON.stringify(warning) + ')',
    '  return',
    '}',
    'const repeated = fs.existsSync(' + JSON.stringify(invocation) + ')',
    'fs.writeFileSync(' + JSON.stringify(invocation) + ', JSON.stringify(args))',
    'process.stdout.write("Raw <b>pf response</b>\\n")',
    'process.stderr.write("Diagnostic from pf\\n")',
    'if (repeated) process.stderr.write(' + JSON.stringify(firstDiagnostic + '\n') + ')',
    'const waiting = setInterval(() => {',
    '  if (!fs.existsSync(' + JSON.stringify(release) + ')) return',
    '  clearInterval(waiting)',
    '  clearTimeout(timeout)',
    '  process.stderr.write("Final diagnostic from pf\\n")',
    '  if (!repeated) process.stderr.write(' + JSON.stringify(firstDiagnostic + '\n') + ')',
    '  process.exitCode = 1',
    '}, 25)',
    'const timeout = setTimeout(() => process.exit(1), 15000)',
    ''
  ].join('\n'), { mode: 0o755 })
  const { app, page } = await launchElectron([source, entry], {
    preferences: {
      language: 'en', defaultOpenMode: 'read', theme: 'cadmium-prism', followSystemTheme: false
    },
    env: { PATH: fixture + path.delimiter + process.env.PATH, TMPDIR: fixture }
  })
  try {
    await interceptBundleMenu(app)
    const nativeWindow = await app.browserWindow(page)
    await nativeWindow.evaluate(window => window.setContentSize(680, 800))
    const transcript = page.getByRole('region', { name: 'Bundle Output' })
    const status = transcript.getByRole('status')
    const format = transcript.getByRole('button', { name: /^(Prettify JSON|Show raw)$/ })
    const clear = transcript.getByRole('button', { name: 'Clear output' })
    const increase = transcript.getByRole('button', { name: 'Increase font size' })
    const decrease = transcript.getByRole('button', { name: 'Decrease font size' })
    await expect(transcript).toHaveCount(0)
    await expect.poll(() => bundleOutputChecked(app)).toBe(false)
    const beforeFirstCommand = Date.now()
    await page.getByRole('link', { name: '¬ workflow' }).click({ button: 'right' })
    const sections = transcript.locator('.bundle-process')
    const section = sections.last()
    const stdout = section.getByRole('group', { name: 'pf stdout' })
    const stderr = section.getByRole('group', { name: 'pf stderr' })
    const diagnosticText = stderr.locator('pre')
    const command = section.locator('summary')
    await expect(section).toHaveJSProperty('open', true)
    const commandLine = command.locator('code')
    const commandTime = commandLine.locator('time')
    const executable = commandLine.locator('.bundle-command-executable')
    const options = commandLine.locator('.bundle-command-option')
    const linkArgument = commandLine.locator('.bundle-command-reference')
    await expect(command).toHaveAccessibleName(/^\d{2}:\d{2}:\d{2}\.\d{3} › pf -d json --ledger/)
    await expect(commandLine).toHaveCSS('font-size', '12px')
    await expect(commandLine).toHaveCSS('line-height', 'normal')
    await expect(commandLine).toHaveCSS('padding-block', '0px')
    const foreground = await commandLine.evaluate(element => getComputedStyle(element).color)
    await expect(executable).toHaveText('pf')
    await expect(executable).toHaveAccessibleDescription(path.join(fixture, 'pf'))
    await expect(executable).toHaveCSS('color', foreground)
    await expect(executable).toHaveCSS('font-weight', '500')
    await expect(options).toHaveText(['-d', '--ledger', '-o'])
    await expect(options.first()).not.toHaveCSS('color', foreground)
    await expect(linkArgument).toHaveText(JSON.stringify(reference))
    await expect(linkArgument).toHaveCSS('color', foreground)
    await expect(linkArgument).toHaveCSS('font-style', 'italic')
    await expect(transcript.getByText('Working directory')).toHaveCount(0)
    const progress = command.locator('.bundle-command-progress')
    const dots = progress.locator('span')
    await expect(progress).toBeVisible()
    await expect(dots).toHaveCount(3)
    await expect(dots.first()).toHaveCSS('animation-name', /bundle-command-pulse/)
    await expect(dots.last()).toHaveCSS('animation-delay', '0.32s')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(progress).toBeVisible()
    await expect(dots.first()).toHaveCSS('animation-name', 'none')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(stdout).toHaveText('Raw <b>pf response</b>')
    await stdout.getByRole('button', { name: 'Copy', exact: true }).click()
    await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe('Raw <b>pf response</b>\n')
    await expect(stdout.locator('pre')).toHaveCSS('font-size', '11px')
    await expect(diagnosticText).toHaveCSS('font-size', '11px')
    await expect(stdout.locator('pre')).toHaveCSS('line-height', 'normal')
    await expect(stdout.locator('pre')).toHaveCSS('font-style', 'normal')
    await expect(transcript.getByRole('heading', { name: 'Bundle Output' })).toHaveCount(0)
    await expect(stdout.locator('b')).toHaveCount(0)
    await expect(stdout.locator('.token')).toHaveCount(0)
    await expect(section.getByRole('button', { name: 'Prettify JSON' })).toHaveCount(0)
    await expect(section.getByRole('button', { name: /font size/ })).toHaveCount(0)
    await expect(stderr).toHaveText('Diagnostic from pf')
    await expect(stdout).not.toHaveClass(/el-tooltip__trigger/)
    await expect(stderr).not.toHaveClass(/el-tooltip__trigger/)
    const tooltip = page.getByRole('tooltip')
    await executable.hover()
    const pathTooltip = tooltip.filter({ hasText: path.join(fixture, 'pf') })
    await expect(pathTooltip).toBeVisible()
    await stdout.hover()
    const runningTooltip = tooltip.filter({ hasText: 'Generating bundle…' })
    await expect(pathTooltip).toBeHidden()
    await expect(runningTooltip).toBeVisible()
    await page.mouse.move(5, 5)
    await expect(runningTooltip).toBeHidden()
    await expect(section).toHaveCSS('border-inline-start-color', 'rgb(144, 147, 153)')
    await expect(diagnosticText).toHaveCSS('font-style', 'italic')
    const neutralDiagnostic = await diagnosticText.evaluate(element => getComputedStyle(element).color)
    await expect(status).toHaveText('Generating bundle…')
    await expect.poll(() => bundleOutputChecked(app)).toBe(true)
    const args = JSON.parse(fs.readFileSync(invocation, 'utf8')) as string[]
    expect(args.at(-1)).toBe(reference)
    const runFolder = args[args.indexOf('-o') + 1]
    const temporaryRoot = path.dirname(runFolder)
    expect(temporaryRoot).toBe(path.join(fixture, 'prosiform-bundles'))
    expect(fs.statSync(temporaryRoot).mode & 0o077).toBe(0)
    expect(fs.statSync(runFolder).mode & 0o077).toBe(0)
    const firstLaunch = new Date(await commandTime.getAttribute('datetime') ?? '')
    expect(firstLaunch.getTime()).toBeGreaterThanOrEqual(beforeFirstCommand)
    expect(firstLaunch.getTime()).toBeLessThanOrEqual(Number(fs.readFileSync(launched, 'utf8')))
    const clock = firstLaunch.toTimeString().slice(0, 8) + '.' + String(firstLaunch.getMilliseconds()).padStart(3, '0')
    expect(await commandLine.textContent()).toBe(`${clock} › pf -d json --ledger -o ${runFolder} ${JSON.stringify(reference)}`)
    const singleLineHeight = await executable.evaluate(element => {
      const firstPart = document.createRange()
      firstPart.selectNodeContents(element)
      return firstPart.getClientRects()[0].height
    })
    const commandHeight = (await commandLine.boundingBox())!.height
    expect(commandHeight).toBeGreaterThan(singleLineHeight)
    const commandBox = await command.boundingBox()
    const stdoutBox = await stdout.boundingBox()
    const stderrBox = await stderr.boundingBox()
    const sectionBox = await section.boundingBox()
    if (!commandBox || !stdoutBox || !stderrBox || !sectionBox) throw new Error('Bundle Output is missing')
    expect(commandBox.height).toBe(commandHeight)
    expect(stdoutBox.y - (commandBox.y + commandHeight)).toBeCloseTo(4)
    expect(sectionBox.height).toBeCloseTo(commandHeight + 4 + stdoutBox.height + stderrBox.height)

    await command.click()
    await expect(section).toHaveJSProperty('open', false)
    await expect(stderr).toBeHidden()
    await expect(progress).toBeVisible()
    expect((await section.boundingBox())!.height).toBe((await commandLine.boundingBox())!.height)
    await clickMenuById(app, bundleOutputMenuId)
    await expect(transcript).toHaveCount(0)
    await expect.poll(() => bundleOutputChecked(app)).toBe(false)

    fs.writeFileSync(release, '')
    await expect(page.getByText('Bundle generation failed', { exact: true })).toBeVisible()
    await expect(transcript).toHaveCount(0)
    const timezone = await page.context().newCDPSession(page)
    await timezone.send('Emulation.setTimezoneOverride', {
      timezoneId: firstLaunch.getTimezoneOffset() === 0 ? 'Asia/Kolkata' : 'UTC'
    })
    await clickMenuById(app, bundleOutputMenuId)
    await expect(section).toHaveJSProperty('open', false)
    await expect(commandTime).toHaveText(clock)
    await timezone.send('Emulation.setTimezoneOverride', { timezoneId: '' })
    await timezone.detach()
    await expect(command).toHaveAttribute('aria-description', 'pf exited with code 1')
    await expect(command).toHaveAccessibleDescription('pf exited with code 1')
    await expect(progress).toHaveCount(0)
    await expect(section.locator('.bundle-output-detail')).toBeHidden()
    await command.press('Space')
    await expect(section).toHaveJSProperty('open', true)
    await expect(transcript.locator('.stdout pre')).toHaveText('Raw <b>pf response</b>')
    await expect(stderr).toContainText('Final diagnostic from pf')
    await expect(section.locator('.bundle-output-detail')).toHaveCount(0)
    await expect(section).toHaveCSS('border-inline-start-color', 'rgb(255, 105, 105)')
    await expect(section).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(command).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(stdout).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(stderr).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(stdout).toHaveCSS('border-inline-start-width', '0px')
    await expect(stderr).toHaveCSS('border-inline-start-width', '0px')
    await expect(diagnosticText).toHaveCSS('font-style', 'italic')
    await expect(diagnosticText).toHaveCSS('color', neutralDiagnostic)
    await stderr.hover()
    const failureTooltip = tooltip.filter({ hasText: 'pf exited with code 1' })
    await expect(failureTooltip).toBeVisible()
    await page.mouse.move(5, 5)
    await expect(failureTooltip).toBeHidden()
    await expect(status).toHaveText('Bundle generation failed')
    await increase.click()

    await page.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', { theme: 'light' }))
    const beforeNextCommand = Date.now()
    await page.getByRole('link', { name: 'Warning' }).click({ button: 'right' })
    await expect(status).toHaveText('Bundle ready')
    await expect(sections).toHaveCount(2)
    const nextLaunch = Date.parse(await commandTime.getAttribute('datetime') ?? '')
    expect(nextLaunch).toBeGreaterThanOrEqual(beforeNextCommand)
    expect(nextLaunch).toBeLessThanOrEqual(Number(fs.readFileSync(launched, 'utf8')))
    await expect(progress).toHaveCount(0)
    await expect(diagnosticText.locator('.token.property')).toHaveText(['"severity"', '"message"', '"line"', '"id"'])
    await expect(diagnosticText.locator('.token.number')).toHaveText(['4', '9007199254740993'])
    await expect(diagnosticText.locator('b')).toHaveCount(0)
    expect(await diagnosticText.textContent()).toBe(warning)
    await expect(stdout.locator('.token.boolean')).toHaveText('true')
    expect(await stdout.locator('pre').textContent()).toBe(result)
    await expect(section).toHaveCSS('border-inline-start-color', 'rgb(255, 136, 0)')
    await expect(diagnosticText).toHaveCSS('font-style', 'italic')
    const commandColor = await command.locator('code').evaluate(element => getComputedStyle(element).color)
    const earlierCommand = sections.first().locator('summary')
    const earlierTime = earlierCommand.locator('time')
    await expect(earlierTime).toHaveText(clock)
    const earlierCommandText = earlierCommand.locator('code')
    await expect(earlierCommandText).not.toHaveCSS('color', commandColor)
    const mutedColor = await earlierCommandText.evaluate(element => getComputedStyle(element).color)
    await earlierCommand.hover()
    await expect(earlierCommandText).toHaveCSS('color', mutedColor)
    const historyContrast = (target: Locator) => target.evaluate(element => {
      const log = element.closest('.bundle-output-log')
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!log || !context) throw new Error('Cannot measure Bundle Output colors')
      const luminance = (color: string) => {
        context.fillStyle = color
        context.fillRect(0, 0, 1, 1)
        const channels = Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3), value => {
          const srgb = value / 255
          return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
        })
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
      }
      const [dark, light] = [
        luminance(getComputedStyle(log).backgroundColor),
        luminance(getComputedStyle(element).color)
      ].sort((a, b) => a - b)
      return (light + 0.05) / (dark + 0.05)
    })
    await expect.poll(() => historyContrast(earlierCommandText)).toBeGreaterThanOrEqual(4.5)
    await expect.poll(() => historyContrast(earlierTime)).toBeGreaterThanOrEqual(4.5)
    await page.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', { theme: 'cadmium-prism' }))
    await expect(transcript.getByRole('log')).toHaveCSS('background-color', 'rgb(40, 40, 40)')
    await expect.poll(() => historyContrast(earlierCommandText)).toBeGreaterThanOrEqual(4.5)
    await expect.poll(() => historyContrast(earlierTime)).toBeGreaterThanOrEqual(4.5)
    await page.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', { theme: 'light' }))
    await expect(transcript.getByRole('log')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await expect(diagnosticText).toHaveCSS('color', commandColor)
    await expect(diagnosticText.locator('.token.property').first()).not.toHaveCSS('color', commandColor)
    const previousDiagnostic = sections.first().locator('.stderr pre')
    await expect(format.locator('svg')).toBeVisible()
    await expect(format).toHaveAccessibleName('Prettify JSON')
    await expect(sections.getByRole('button', { name: 'Prettify JSON', includeHidden: true })).toHaveCount(0)
    const clearBox = await clear.boundingBox()
    const closeBox = await transcript.getByRole('button', { name: 'Close', exact: true }).boundingBox()
    if (!clearBox || !closeBox) throw new Error('Bundle Output action buttons are missing')
    expect(clearBox.y).toBe(closeBox.y)
    expect(clearBox.x + clearBox.width).toBeCloseTo(closeBox.x)
    for (const button of [increase, decrease, format]) expect((await button.boundingBox())?.y).toBe(closeBox.y)
    await expect(diagnosticText).toHaveCSS('font-size', '12px')
    await expect(stdout.locator('pre')).toHaveCSS('font-size', '12px')
    await expect(previousDiagnostic).toHaveCSS('font-size', '12px')
    await expect(transcript.locator('.bundle-output-detail')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'warning.bundles', exact: true })).toBeVisible()
    await expect(commandLine).toHaveCSS('font-size', '12px')
    await format.hover()
    await expect(tooltip.filter({ hasText: 'Prettify JSON' })).toBeVisible()
    await format.click()
    await expect(format).toHaveAccessibleName('Show raw')
    expect(await diagnosticText.textContent()).toBe([
      'Diagnostic from pf',
      '{',
      '  "severity": "warning",',
      '  "message": "Check <b>this</b>",',
      '  "line": 4,',
      '  "id": 9007199254740993',
      '}',
      '{"incomplete":',
      ''
    ].join('\n'))
    expect(await previousDiagnostic.textContent()).toContain('{\n  "stage": "first",')
    expect(await stdout.locator('pre').textContent()).toBe(JSON.stringify(published, null, 2) + '\n')
    await stderr.getByRole('button', { name: 'Copy', exact: true }).press('Enter')
    const prettifiedDiagnostic = await diagnosticText.textContent()
    await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe(prettifiedDiagnostic)
    await expect(stdout.locator('.token.boolean')).toHaveText('true')
    await clickMenuById(app, bundleOutputMenuId)
    await expect(transcript).toHaveCount(0)
    await clickMenuById(app, bundleOutputMenuId)
    await expect(format).toHaveAccessibleName('Show raw')
    await expect(diagnosticText).toHaveCSS('font-size', '12px')
    await decrease.press('Space')
    await expect(diagnosticText).toHaveCSS('font-size', '11px')
    await expect(stdout.locator('pre')).toHaveCSS('font-size', '11px')
    await expect(previousDiagnostic).toHaveCSS('font-size', '11px')
    await format.press('Space')
    await expect(format).toHaveAccessibleName('Prettify JSON')
    expect(await previousDiagnostic.textContent()).toContain(firstDiagnostic)
    expect(await stdout.locator('pre').textContent()).toBe(result)
    expect(await diagnosticText.textContent()).toBe(warning)
    await stderr.hover()
    const successTooltip = tooltip.filter({ hasText: 'pf exited with code 0' })
    await expect(successTooltip).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(successTooltip).toBeHidden()
    await clear.click()
    const log = transcript.getByRole('log')
    await expect(log).toBeEmpty()
    await expect(clear).toBeDisabled()
    fs.unlinkSync(release)
    await page.getByRole('link', { name: '¬ workflow' }).click({ button: 'right' })
    await expect(stdout).toHaveText('Raw <b>pf response</b>')
    await expect(stderr).toContainText(firstDiagnostic)
    await clear.click()
    await expect(sections).toHaveCount(0)
    await expect(log.locator('.bundle-output-progress')).toBeVisible()
    await expect(status).toHaveText('Generating bundle…')
    fs.writeFileSync(release, '')
    await expect(status).toHaveText('Bundle generation failed')
    await expect(log.locator('.bundle-output-progress')).toHaveCount(0)
    await expect(stderr).toContainText('Final diagnostic from pf')
    await expect(log).not.toContainText('Raw <b>pf response</b>')
    await expect(section.locator('.bundle-output-detail')).toHaveText('Structured failure\nTry again.')
    expect(app.windows()).toEqual([page])
  } finally {
    fs.writeFileSync(release, '')
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('Bundle Output hides the editor pane horizontal scrollbar', async() => {
  const { app, page } = await launchWithMarkdown('# Bundle source\n', {
    windowLayout: { showSideBar: true },
    preferences: { language: 'en' }
  })
  try {
    const window = await app.browserWindow(page)
    await window.evaluate(native => native.setContentSize(550, 800))
    const panes = page.locator('.editor-with-tabs > .container')
    await expect.poll(() => panes.evaluate(element => element.scrollWidth - element.clientWidth)).toBeGreaterThan(0)
    await expect(panes).toHaveCSS('scrollbar-width', 'auto')

    await clickMenuById(app, bundleOutputMenuId)
    await expect(page.getByRole('region', { name: 'Bundle Output' })).toBeVisible()
    await expect(panes).toHaveCSS('scrollbar-width', 'none')
    const scrollOffset = await panes.evaluate(element => {
      element.scrollLeft = element.scrollWidth
      return element.scrollLeft
    })
    expect(scrollOffset).toBeGreaterThan(0)

    await clickMenuById(app, bundleOutputMenuId)
    await expect(panes).toHaveCSS('scrollbar-width', 'auto')
  } finally {
    await app.close()
  }
})

test('Bundle Output starts closed after restart and keeps its resized height', async() => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-layout-'))
  let running: ElectronApplication | undefined
  try {
    const first = await launchElectron([], { userDataDir, preferences: { language: 'en' } })
    running = first.app
    await waitForMenuReady(first.app)
    const transcript = first.page.getByRole('region', { name: 'Bundle Output' })
    await expect(transcript).toHaveCount(0)
    await clickMenuById(first.app, bundleOutputMenuId)
    await expect(transcript.getByRole('log')).toBeEmpty()
    const resizer = transcript.getByRole('separator', { name: 'Resize bundle output' })
    const initialHeight = Number(await resizer.getAttribute('aria-valuenow'))
    const handle = await resizer.boundingBox()
    if (!handle) throw new Error('Bundle output resize handle is missing')
    expect(handle.height).toBeLessThanOrEqual(10)
    await expect(transcript.getByRole('button', { name: 'Close', exact: true })).toHaveCSS('height', '24px')
    const x = handle.x + handle.width / 2
    const y = handle.y + handle.height / 2
    await first.page.mouse.move(x, y)
    await first.page.mouse.down()
    await first.page.mouse.move(x, y - 80, { steps: 4 })
    await first.page.mouse.up()
    await expect.poll(async() => (await transcript.boundingBox())?.height).toBe(initialHeight + 80)
    await resizer.press('ArrowDown')
    const resizedHeight = initialHeight + 70
    await expect.poll(async() => (await transcript.boundingBox())?.height).toBe(resizedHeight)
    const statePath = path.join(userDataDir, 'state', 'application-state.json')
    const readState = () => JSON.parse(fs.readFileSync(statePath, 'utf8'))
    await expect.poll(() => readState().session.windows[0]?.layout.bundleOutputHeightPx).toBe(resizedHeight)
    expect(readState().session.windows[0].layout).not.toHaveProperty('bundleOutputVisible')
    await first.app.close()
    running = undefined

    const priorState = readState()
    priorState.session.windows[0].layout.bundleOutputVisible = true
    fs.writeFileSync(statePath, JSON.stringify(priorState))
    const restored = await launchElectron([], { userDataDir })
    running = restored.app
    await waitForMenuReady(restored.app)
    const restoredTranscript = restored.page.getByRole('region', { name: 'Bundle Output' })
    await expect(restoredTranscript).toHaveCount(0)
    await expect.poll(() => bundleOutputChecked(restored.app)).toBe(false)
    await clickMenuById(restored.app, bundleOutputMenuId)
    await expect(restoredTranscript).toBeVisible()
    await expect.poll(async() => (await restoredTranscript.boundingBox())?.height).toBe(resizedHeight)
    await expect.poll(() => bundleOutputChecked(restored.app)).toBe(true)
    await restoredTranscript.getByRole('button', { name: 'Close', exact: true }).press('Enter')
    await expect(restoredTranscript).toHaveCount(0)
    await expect.poll(() => bundleOutputChecked(restored.app)).toBe(false)
  } finally {
    await running?.close()
    fs.rmSync(userDataDir, { recursive: true, force: true })
  }
})

test('a generated folder blinks without switching views or taking the source transcript', async() => {
  if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
  test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-tree-'))
  const source = path.join(fixture, 'source')
  const index = path.join(source, 'index.md')
  const output = path.join(fixture, 'output')
  fs.mkdirSync(source)
  fs.writeFileSync(index, '# Source\n\n[Run](entry.md)\n')
  fs.writeFileSync(path.join(source, 'entry.md'), '---\nprosiform: {}\n---\n# Generated Entry\n')
  const { app, page } = await launchElectron([source, index], {
    windowLayout: { showSideBar: true, showTabBar: true },
    preferences: { language: 'en', defaultOpenMode: 'read', bundleOutputRoot: output }
  })
  try {
    await interceptBundleMenu(app)
    const link = page.getByRole('link', { name: 'Run' })
    await link.click({ button: 'right' })
    const bundle = page.getByRole('heading', { name: 'Generated Entry' })
    const transcript = page.getByRole('region', { name: 'Bundle Output' })
    await expect(transcript.getByRole('status')).toHaveText('Bundle ready')
    await expect(railFolder(page, source)).toHaveAttribute('aria-current', 'true')
    await expect(bundle).toHaveCount(0)
    const folder = page.locator('.folder-rail__list--bundles .folder-rail__item')
    const blink = folder.locator('.folder-rail__bundle-ready')
    await expect(blink).toHaveCSS('animation-iteration-count', '3')
    await expect(blink).toHaveCount(0)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await link.click({ button: 'right' })
    await expect(blink).toHaveCSS('animation-name', /bundle-ready-highlight/)
    await folder.click()
    await expect(page.locator('.tabs-container > li')).toHaveCount(0)
    await expect(bundle).toHaveCount(0)
    await expect(transcript).toHaveCount(0)
    await expect.poll(() => bundleOutputChecked(app)).toBe(false)
    await clickMenuById(app, bundleOutputMenuId)
    await expect(transcript.getByRole('log')).toBeEmpty()
    await treeFile(page, 'entry.bundle.md').click()
    await expect(folder).toHaveAttribute('aria-current', 'true')
    await expect(bundle).toBeVisible()
    await railFolder(page, source).click()
    await expect(bundle).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Source' })).toBeVisible()
    await expect(transcript.locator('.bundle-command')).toHaveCount(2)
    await expect.poll(() => bundleOutputChecked(app)).toBe(true)
    await transcript.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(transcript).toHaveCount(0)
    await folder.click()
    await expect(bundle).toBeVisible()
    await expect(transcript.getByRole('log')).toBeEmpty()
    await expect.poll(() => bundleOutputChecked(app)).toBe(true)
    await railFolder(page, source).click()
    await expect(transcript).toHaveCount(0)
    await expect.poll(() => bundleOutputChecked(app)).toBe(false)
    await clickMenuById(app, bundleOutputMenuId)
    await expect(transcript.locator('.bundle-command')).toHaveCount(2)
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('a standalone file keeps its bundle transcript when the first folder is pinned', async() => {
  if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
  test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-unfiled-'))
  const source = path.join(fixture, 'index.md')
  fs.writeFileSync(source, '# Source\n\n[Run](entry.md)\n')
  fs.writeFileSync(path.join(fixture, 'entry.md'), '---\nprosiform: {}\n---\n# Generated\n')
  const { app, page } = await launchElectron([source], {
    preferences: { language: 'en', defaultOpenMode: 'read', bundleOutputRoot: path.join(fixture, 'output') }
  })
  try {
    await interceptBundleMenu(app)
    await expect(page.locator('.folder-rail__item')).toHaveCount(0)
    await page.getByRole('link', { name: 'Run' }).click({ button: 'right' })
    await expect(page.getByRole('heading', { name: 'Source' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Generated' })).toHaveCount(0)
    await expect(page.locator('.folder-rail__item')).toHaveCount(1)
    await expect(page.locator('.folder-rail__item[aria-current="true"]')).toHaveCount(0)
    const transcript = page.getByRole('region', { name: 'Bundle Output' })
    await expect(transcript.getByRole('status')).toHaveText('Bundle ready')
    await expect(transcript.locator('.bundle-command')).toHaveCount(1)
    await page.getByRole('link', { name: 'Run' }).click({ button: 'right' })
    await expect(transcript.locator('.bundle-command')).toHaveCount(2)
    await expect(transcript.getByRole('status')).toHaveText('Bundle ready')
    await expect(page.locator('.folder-rail__item')).toHaveCount(1)
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('a run that finishes after a folder switch keeps its history in the source view', async() => {
  test.skip(process.platform === 'win32', 'The fixture uses an executable shebang.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-switch-'))
  const first = path.join(fixture, 'first')
  const source = path.join(first, 'index.md')
  const second = path.join(fixture, 'second')
  const release = path.join(fixture, 'release')
  fs.mkdirSync(first)
  fs.mkdirSync(second)
  fs.writeFileSync(source, '# Source\n\n[Run](entry.md)\n')
  fs.writeFileSync(path.join(fixture, 'pf'), [
    '#!/usr/bin/env node',
    'const fs = require("node:fs")',
    'const path = require("node:path")',
    'const args = process.argv.slice(2)',
    'const timer = setInterval(() => {',
    '  if (!fs.existsSync(' + JSON.stringify(release) + ')) return',
    '  clearInterval(timer)',
    '  const folder = path.join(args[args.indexOf("-o") + 1], "entry.bundles")',
    '  fs.mkdirSync(folder, { recursive: true })',
    '  fs.writeFileSync(path.join(folder, "entry.bundle.md"), "# Generated Entry\\n")',
    '  fs.writeFileSync(path.join(folder, "ledger.yaml"), "sources: [{path: entry.md}]\\nbundles: [{file: entry.bundle.md, role: entry, document: entry.md, selected: []}]\\n")',
    '}, 20)',
    ''
  ].join('\n'), { mode: 0o755 })
  const { app, page } = await launchElectron([first, source], {
    env: { PATH: fixture + path.delimiter + process.env.PATH },
    preferences: { language: 'en', defaultOpenMode: 'read', bundleOutputRoot: path.join(fixture, 'output') }
  })
  try {
    await interceptBundleMenu(app)
    await page.getByRole('link', { name: 'Run' }).click({ button: 'right' })
    await expect(page.locator('.bundle-command')).toBeVisible()
    await expect(railFolder(page, first)).toHaveAttribute('aria-current', 'true')
    await page.evaluate(folder => window.electron.ipcRenderer.send('mt::project-add-root', folder), second)
    await expect(railFolder(page, second)).toHaveAttribute('aria-current', 'true')
    fs.writeFileSync(release, '')
    await expect(page.locator('.folder-rail__item')).toHaveCount(3)
    const bundleFolder = page.getByRole('button', { name: 'entry.bundles', exact: true })
    await expect(railFolder(page, second)).toHaveAttribute('aria-current', 'true')
    const transcript = page.getByRole('region', { name: 'Bundle Output' })
    await expect(transcript).toHaveCount(0)
    await railFolder(page, first).click()
    await expect(transcript.getByRole('status')).toHaveText('Bundle ready')
    await expect(page.getByRole('heading', { name: 'Generated Entry' })).toHaveCount(0)
    await bundleFolder.click()
    await expect(page.locator('.tabs-container > li')).toHaveCount(0)
    await treeFile(page, 'entry.bundle.md').click()
    await expect(page.getByRole('heading', { name: 'Generated Entry' })).toBeVisible()
    await expect(transcript).toHaveCount(0)
  } finally {
    fs.writeFileSync(release, '')
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

for (const retargeted of [false, true]) {
  test(`regeneration refreshes a bundle tab opened through ${retargeted ? 'a retargeted' : 'an unchanged'} symlink`, async() => {
    test.skip(process.platform === 'win32', 'The fixture creates a directory symlink.')
    if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
    test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
    const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-alias-'))
    const source = path.join(fixture, 'source')
    const parent = path.join(fixture, 'output')
    const alias = path.join(fixture, 'alias')
    const entry = path.join(source, 'entry.md')
    fs.mkdirSync(source)
    fs.writeFileSync(path.join(source, 'index.md'), '# Source\n\n[Open Preview](../alias/entry.bundle.md)\n\n[Run](entry.md)\n')
    fs.writeFileSync(entry, '---\nprosiform: {}\n---\n# Original Bundle\n')
    const output = seedBundle(source, parent, parent)
    fs.symlinkSync(output, alias, 'dir')
    const { app, page } = await launchElectron([source, path.join(source, 'index.md')], {
      preferences: { language: 'en', defaultOpenMode: 'read', bundleOutputRoot: parent }
    })
    try {
      await interceptBundleMenu(app)
      await page.getByRole('button', { name: 'Split into Halves' }).click()
      await pane(page, 0).getByRole('link', { name: 'Open Preview' }).click()
      await expect(pane(page, 1).getByRole('heading', { name: 'Original Bundle' })).toBeVisible()
      await pane(page, 1).getByRole('heading', { name: 'Original Bundle' }).click()
      if (retargeted) {
        const alternate = path.join(fixture, 'alternate')
        const nextAlias = path.join(fixture, 'next-alias')
        fs.mkdirSync(alternate)
        fs.writeFileSync(path.join(alternate, 'entry.bundle.md'), '# Different File\n')
        fs.symlinkSync(alternate, nextAlias, 'dir')
        fs.renameSync(nextAlias, alias)
      }
      fs.writeFileSync(entry, '---\nprosiform: {}\n---\n# Updated Bundle\n')
      await pane(page, 0).getByRole('link', { name: 'Run' }).click({ button: 'right' })
      await expect(page.getByRole('region', { name: 'Bundle Output' }).getByRole('status')).toHaveText('Bundle ready')
      await expect(pane(page, 1).getByRole('heading', { name: 'Updated Bundle' })).toBeVisible()
      await expect(railFolder(page, source)).toHaveAttribute('aria-current', 'true')
      await railFolder(page, output).click()
      await expect(page.locator('.tabs-container > li')).toHaveCount(0)
      const userData = await app.evaluate(({ app: electronApp }) => electronApp.getPath('userData'))
      const checkpoint = path.join(userData, 'state', 'application-state.json')
      const published = fs.realpathSync(path.join(output, 'entry.bundle.md'))
      const expectedHash = createHash('sha256').update(fs.readFileSync(published)).digest('hex')
      await expect.poll(() => {
        const state: ApplicationState = JSON.parse(fs.readFileSync(checkpoint, 'utf8'))
        const doc = state.session.windows[0].documents.find(file => file.title === 'entry.bundle.md')
        if (doc?.resource.kind !== 'file' || doc.content.kind !== 'disk' || !doc.content.baseline.exists) return undefined
        return { canonicalPath: doc.resource.location.canonicalPath, rawSha256: doc.content.baseline.rawSha256 }
      }).toEqual({ canonicalPath: published, rawSha256: expectedHash })
      if (retargeted) expect(fs.readFileSync(path.join(alias, 'entry.bundle.md'), 'utf8')).toBe('# Different File\n')
    } finally {
      await app.close()
      fs.rmSync(fixture, { recursive: true, force: true })
    }
  })
}

for (const mode of [0o700, 0o755]) {
  test(`default generation ${mode === 0o700 ? 'replaces the existing bundle' : 'rejects a shared temp root'}`, async() => {
    test.skip(process.platform === 'win32', 'The fixture exercises POSIX directory permissions.')
    if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
    test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
    const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-temp-'))
    const source = path.join(fixture, 'source')
    const tempRoot = path.join(fixture, 'temp')
    const entryDirectory = path.join(source, 'entries')
    const entry = path.join(entryDirectory, 'entry.md')
    fs.mkdirSync(entryDirectory, { recursive: true })
    fs.mkdirSync(tempRoot)
    fs.writeFileSync(path.join(source, 'index.md'), '# Source\n\n[Run](entries/entry.md)\n')
    fs.writeFileSync(entry, '---\nprosiform: {}\n---\n# Original Bundle\n')
    const directory = defaultBundleDirectory(tempRoot, entryDirectory)
    const original = path.join(directory, 'entries_entry.bundles')
    fs.mkdirSync(original, { recursive: true, mode: 0o700 })
    fs.chmodSync(path.dirname(directory), mode)
    const obsolete = path.join(original, 'obsolete.txt')
    fs.writeFileSync(obsolete, 'Old bundle output')
    const { app, page } = await launchElectron([source, path.join(source, 'index.md')], {
      env: { TMPDIR: tempRoot },
      preferences: { language: 'en', defaultOpenMode: 'read', bundleOutputRoot: '' }
    })
    try {
      await interceptBundleMenu(app)
      fs.writeFileSync(entry, '---\nprosiform: {}\n---\n# Updated Bundle\n')
      await page.getByRole('link', { name: 'Run' }).click({ button: 'right' })
      const transcript = page.getByRole('region', { name: 'Bundle Output' })
      if (mode !== 0o700) {
        await expect(transcript.getByRole('status')).toHaveText('Bundle generation failed')
        await expect(transcript.locator('.bundle-output-detail')).toHaveText('The temporary bundle directory is unavailable.')
        expect(fs.readFileSync(obsolete, 'utf8')).toBe('Old bundle output')
        return
      }
      await expect(transcript.getByRole('status')).toHaveText('Bundle ready')
      await railFolder(page, original).click()
      await expect(railFolder(page, original)).toHaveAttribute('aria-current', 'true')
      expect(fs.readFileSync(path.join(original, 'entries', 'entry.bundle.md'), 'utf8')).toContain('# Updated Bundle')
      expect(fs.existsSync(obsolete)).toBe(false)
      await expect(page.locator('.folder-rail__item')).toHaveCount(2)
    } finally {
      await app.close()
      fs.rmSync(fixture, { recursive: true, force: true })
    }
  })
}

test('regeneration updates a pinned section alongside the full bundle', async() => {
  test.skip(process.platform === 'win32', 'The fixture exercises POSIX directory permissions.')
  if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
  test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-variants-'))
  const source = path.join(fixture, 'source')
  const profile = path.join(fixture, 'profile')
  const temp = path.join(fixture, 'temp')
  fs.mkdirSync(source)
  fs.mkdirSync(temp)
  const entry = path.join(source, 'entry.md')
  fs.writeFileSync(path.join(source, 'index.md'), '# Source\n\n[Run Details](entry.md#details)\n')
  const body = (content: string) => ['---', 'prosiform: {}', '---', '# Entry', '', '## Details', '', content, ''].join('\n')
  fs.writeFileSync(entry, body('Original section body.'))
  const original = compileBundle(source, defaultBundleDirectory(temp, source))
  const section = path.join(path.dirname(original), 'entry__details.bundles')
  const { app, page } = await launchElectron([source, path.join(source, 'index.md')], {
    userDataDir: profile,
    env: { TMPDIR: temp },
    preferences: { language: 'en', defaultOpenMode: 'read', bundleOutputRoot: '' }
  })
  try {
    await interceptBundleMenu(app)
    await page.evaluate(root => window.electron.ipcRenderer.send('mt::project-add-root', root), original)
    await expect(railFolder(page, original)).toBeVisible()
    await railFolder(page, source).click()
    await page.getByRole('link', { name: 'Run Details' }).click({ button: 'right' })
    const transcript = page.getByRole('region', { name: 'Bundle Output' })
    await expect(transcript.getByRole('status')).toHaveText('Bundle ready')
    await expect(railFolder(page, section)).toBeVisible()
    const originalContent = fs.readFileSync(path.join(original, 'entry.bundle.md'), 'utf8')
    fs.writeFileSync(entry, body('Updated section body.'))
    await page.getByRole('link', { name: 'Run Details' }).click({ button: 'right' })
    await expect(transcript.locator('.bundle-command')).toHaveCount(2)
    await expect(transcript.getByRole('status')).toHaveText('Bundle ready')
    await expect(readyBundleFolder(page)).toHaveAttribute('data-folder-key', fs.realpathSync(section))
    await railFolder(page, section).click()
    await treeFile(page, 'entry__details.bundle.md').click()
    await expect(page.getByText('Updated section body.', { exact: true })).toBeVisible()
    await expect(page.locator('.folder-rail__item')).toHaveCount(3)
    expect(fs.readFileSync(path.join(original, 'entry.bundle.md'), 'utf8')).toBe(originalContent)
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('regeneration stages above a read-only configured root and preserves deferred links', async() => {
  test.skip(process.platform === 'win32' || process.getuid?.() === 0, 'The fixture uses POSIX write permissions.')
  if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
  test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-readonly-'))
  const source = path.join(fixture, 'source')
  const shared = path.join(fixture, 'shared')
  const parent = path.join(shared, 'output')
  const index = path.join(source, 'index.md')
  const entry = path.join(source, 'entry.md')
  const followup = path.join(source, 'followup.md')
  const body = (heading: string) => '---\nprosiform: {}\n---\n# ' + heading + '\n\n[¬ Followup](followup.md)\n'
  fs.mkdirSync(source)
  fs.writeFileSync(index, '# Source\n\n[Run](entry.md)\n')
  fs.writeFileSync(entry, body('Original Bundle'))
  fs.writeFileSync(followup, '---\nprosiform: {}\n---\n# Followup\n')
  const original = seedBundle(source, parent, parent)
  fs.chmodSync(parent, 0o555)
  fs.chmodSync(shared, 0o555)
  try {
    const { app, page } = await launchElectron([source, index], {
      preferences: { language: 'en', defaultOpenMode: 'read', bundleOutputRoot: parent }
    })
    try {
      await interceptBundleMenu(app)
      await page.evaluate(folder => window.electron.ipcRenderer.send('mt::project-add-root', folder), original)
      await expect(railFolder(page, original)).toBeVisible()
      await railFolder(page, source).click()
      fs.writeFileSync(entry, body('Updated Bundle'))
      await page.getByRole('link', { name: 'Run' }).click({ button: 'right' })
      const output = page.getByRole('region', { name: 'Bundle Output' })
      await expect(output.getByRole('status')).toHaveText('Bundle ready')
      await expect(readyBundleFolder(page)).toHaveAttribute('data-folder-key', fs.realpathSync(original))
      await expect(output.locator('.bundle-command')).toHaveCount(1)
      await expect(page.locator('.folder-rail__item')).toHaveCount(2)
      const markdown = fs.readFileSync(path.join(original, 'entry.bundle.md'), 'utf8')
      expect(markdown).toContain('# Updated Bundle')
      const href = markdown.match(/\[Followup\]\(([^) ]+)\)/)?.[1]
      expect(href).toBeDefined()
      expect(path.resolve(fs.realpathSync(original), href ?? '')).toBe(fs.realpathSync(followup))
      expect(fs.readdirSync(fixture).sort()).toEqual(['shared', 'source'])
    } finally {
      await app.close()
    }
  } finally {
    fs.chmodSync(shared, 0o755)
    fs.chmodSync(parent, 0o755)
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('regeneration preserves an input document inside the destination bundle', async() => {
  test.skip(process.platform === 'win32', 'The fixture exercises a private POSIX temp run.')
  if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
  test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-input-'))
  const source = path.join(fixture, 'source')
  const index = path.join(source, 'index.md')
  const entry = path.join(source, 'entry.md')
  const body = '---\nprosiform: {}\n---\n# Entry\n\n'
  fs.mkdirSync(source)
  fs.writeFileSync(index, '# Source\n\n[Run](entry.md)\n')
  fs.writeFileSync(entry, body)
  const original = compileBundle(source, defaultBundleDirectory(source, source))
  const generated = path.join(original, 'entry.bundle.md')
  const previous = fs.readFileSync(generated, 'utf8')
  const notes = path.join(original, 'notes.md')
  const authored = '---\nprosiform: {}\n---\n# Notes\n\nAuthored text.\n'
  fs.writeFileSync(notes, authored)
  fs.writeFileSync(entry, body + '[Notes](' + path.relative(source, notes) + ')\n')
  const { app, page } = await launchElectron([source, index], {
    userDataDir: path.join(fixture, 'profile'),
    env: { TMPDIR: source },
    preferences: { language: 'en', defaultOpenMode: 'read', bundleOutputRoot: '' }
  })
  try {
    await interceptBundleMenu(app)
    await page.getByRole('link', { name: 'Run' }).click({ button: 'right' })
    const output = page.getByRole('region', { name: 'Bundle Output' })
    await expect(output.getByRole('status')).toHaveText('Bundle generation failed')
    await expect(output.locator('.bundle-output-detail')).toContainText('The bundle destination contains an input file')
    await expect(output.locator('.bundle-output-detail')).toContainText(fs.realpathSync(notes))
    await expect(page.locator('.folder-rail__item')).toHaveCount(1)
    expect(fs.readFileSync(notes, 'utf8')).toBe(authored)
    expect(fs.readFileSync(generated, 'utf8')).toBe(previous)
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('regeneration publishes the variant pf compiled when a preset is renamed during the command', async() => {
  test.skip(process.platform === 'win32', 'The fixture uses an executable shell script on PATH.')
  if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
  test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-save-'))
  const source = path.join(fixture, 'source')
  const profile = path.join(fixture, 'profile')
  const temp = path.join(fixture, 'temp')
  const bin = path.join(fixture, 'bin')
  for (const folder of [source, temp, bin]) fs.mkdirSync(folder)
  const entry = path.join(source, 'entry.md')
  const index = path.join(source, 'index.md')
  const ref = '[Run](entry.md "alpha")'
  const body = (preset: string, heading: string) =>
    ['---', 'prosiform:', '  ' + preset + ':', '    levels: {review: opus}', '---', '# ' + heading, ''].join('\n')
  fs.writeFileSync(index, '# Source\n\n' + ref + '\n')
  fs.writeFileSync(entry, body('alpha', 'Original bundle'))
  const directory = defaultBundleDirectory(temp, source)
  const pinned = compileBundle(source, directory, ref)
  fs.writeFileSync(entry, body('Alpha', 'Before save'))
  fs.writeFileSync(path.join(bin, 'pf'), [
    '#!/usr/bin/env node',
    'const { spawnSync } = require("node:child_process")',
    'const { writeFileSync } = require("node:fs")',
    'const args = process.argv.slice(2)',
    'const save = () => writeFileSync(' + JSON.stringify(entry) + ', ' + JSON.stringify(body('alpha', 'After save')) + ')',
    'if (!args.includes("-c")) save()',
    'const result = spawnSync("pf", args, { stdio: "inherit", env: { ...process.env, PATH: ' + JSON.stringify(process.env.PATH) + ' } })',
    'if (args.includes("-c")) save()',
    'process.exitCode = result.status ?? 1',
    ''
  ].join('\n'), { mode: 0o700 })
  const { app, page } = await launchElectron([source, index], {
    userDataDir: profile,
    env: { TMPDIR: temp, PATH: bin + path.delimiter + process.env.PATH },
    preferences: { language: 'en', defaultOpenMode: 'read', bundleOutputRoot: '' }
  })
  try {
    await interceptBundleMenu(app)
    await page.evaluate(root => window.electron.ipcRenderer.send('mt::project-add-root', root), pinned)
    await expect(railFolder(page, pinned)).toBeVisible()
    await railFolder(page, source).click()
    await page.getByRole('link', { name: 'Run' }).click({ button: 'right' })
    const transcript = page.getByRole('region', { name: 'Bundle Output' })
    await expect(transcript.getByRole('status')).toHaveText('Bundle ready')
    await expect(readyBundleFolder(page)).toHaveAttribute('data-folder-key', fs.realpathSync(pinned))
    await expect(transcript.locator('.bundle-command')).toHaveCount(1)
    await railFolder(page, pinned).click()
    await treeFile(page, 'entry-alpha.bundle.md').click()
    await expect(page.getByRole('heading', { name: 'After save' })).toBeVisible()
    await expect(page.locator('.folder-rail__item')).toHaveCount(2)
    expect(fs.readFileSync(path.join(pinned, 'entry-alpha.bundle.md'), 'utf8')).toContain('# After save')
    expect(fs.readdirSync(directory)).toEqual([path.basename(pinned)])
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

for (const configured of [false, true]) {
  test(`selections with the same pf filename ${configured ? 'use separate configured folders' : 'replace the default folder'}`, async() => {
    if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
    test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
    const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-collision-'))
    const source = path.join(fixture, 'source')
    const temp = path.join(fixture, 'temp')
    const index = path.join(source, 'index.md')
    const entry = path.join(source, 'entry.md')
    const followup = path.join(source, 'followup.md')
    const first = '[Build Fast Section](entry.md#review-fast)'
    const second = '[Build Review With Fast Preset](entry.md#review "fast")'
    const body = (version: string) => [
      '---', 'prosiform:', '  fast:', '    levels: {review: opus}', '---',
      '# Entry', '', '## Review', '', version + ' review content.', '', '[¬ Followup](followup.md)', '',
      '## Review Fast', '', version + ' fast section content.', '', '[¬ Followup](followup.md)', ''
    ].join('\n')
    fs.mkdirSync(source)
    fs.mkdirSync(temp)
    fs.writeFileSync(index, '# Source\n\n' + first + '\n\n' + second + '\n')
    fs.writeFileSync(entry, body('Original'))
    fs.writeFileSync(followup, '---\nprosiform: {}\n---\n# Followup\n')
    const outputRoot = configured ? path.join(fixture, 'output') : ''
    const { app, page } = await launchElectron([source, index], {
      userDataDir: path.join(fixture, 'profile'),
      env: { TMPDIR: temp, TEMP: temp },
      preferences: { language: 'en', defaultOpenMode: 'read', bundleOutputRoot: outputRoot }
    })
    try {
      await interceptBundleMenu(app)
      const output = page.getByRole('region', { name: 'Bundle Output' })
      let commandCount = 0
      const generate = async(name: string) => {
        await pane(page, 0).getByRole('link', { name }).click({ button: 'right' })
        commandCount += 1
        await expect(output.locator('.bundle-command')).toHaveCount(commandCount)
        await expect(output.getByRole('status')).toHaveText('Bundle ready')
        const folder = await readyBundleFolder(page).getAttribute('data-folder-key')
        if (!folder) throw new Error('The generated folder is missing from the rail')
        return folder
      }
      const file = 'entry__review-fast.bundle.md'
      const content = (folder: string) => fs.readFileSync(path.join(folder, file), 'utf8')
      const checkFollowup = (folder: string) => {
        const href = content(folder).match(/\[Followup\]\(([^) ]+)(?: "[^"]*")?\)/)?.[1]
        expect(href).toBeDefined()
        expect(path.resolve(folder, href ?? '')).toBe(fs.realpathSync(followup))
      }
      const fastSection = await generate('Build Fast Section')
      expect(content(fastSection)).toContain('Original fast section content.')
      checkFollowup(fastSection)
      const fastPreset = await generate('Build Review With Fast Preset')
      if (configured) expect(fastPreset).not.toBe(fastSection)
      else expect(fastPreset).toBe(fastSection)
      expect(content(fastPreset)).toContain('Original review content.')
      checkFollowup(fastPreset)
      await expect(page.locator('.folder-rail__item')).toHaveCount(configured ? 3 : 2)

      fs.writeFileSync(entry, body('Updated'))
      expect(await generate('Build Fast Section')).toBe(fastSection)
      expect(content(fastSection)).toContain('Updated fast section content.')
      checkFollowup(fastSection)
      expect(await generate('Build Review With Fast Preset')).toBe(fastPreset)
      expect(content(fastPreset)).toContain('Updated review content.')
      checkFollowup(fastPreset)
      await expect(page.locator('.folder-rail__item')).toHaveCount(configured ? 3 : 2)
    } finally {
      await app.close()
      fs.rmSync(fixture, { recursive: true, force: true })
    }
  })
}

test('an untitled bundle link offers alternatives that supply a missing target', async() => {
  if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
  test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-untitled-'))
  const entry = path.join(fixture, 'index.md')
  fs.writeFileSync(entry, [
    '# Source', '', '[Choose](workflow.md)', '', '[Broken](broken.md)', '', '[Stale](stale.md)', '',
    '[Missing section](missing-section.md)', '', '[Undeclared replacement](undeclared-replacement.md)', '',
    '[Malformed replacement](malformed-replacement.md)', ''
  ].join('\n'))
  fs.writeFileSync(path.join(fixture, 'stage.md'), '---\nprosiform: {}\n---\n# Stages\n\n## Stage\n\nFollow [¬ harness](harness.md#review).\n')
  const choices = (alpha: string, beta: string) => [
    '---', 'prosiform:',
    '  alpha:',
    '    choice: {group: harness, states: Use alpha.}',
    '    subst: {scope: run, pairs: [{"harness.md#re%76iew": "' + alpha + '"}]}',
    '  beta:',
    '    choice: {group: harness, states: Use beta.}',
    '    subst: {scope: run, pairs: [{"harness.md#re%76iew": "' + beta + '"}, {extra.md: support.md}]}',
    '---', ''
  ].join('\n')
  const availableChoices = choices('beta.md#absent', 'beta.md#ready')
  const stage = '# Entry\n\n[↳ Stage](stage.md#stage)\n'
  fs.writeFileSync(path.join(fixture, 'broken.md'), availableChoices + '# Broken\n\nFollow [¬ missing](missing.md).\n')
  fs.writeFileSync(path.join(fixture, 'workflow.md'), availableChoices + stage)
  fs.writeFileSync(path.join(fixture, 'stale.md'), choices('missing-alpha.md', 'missing-beta.md') + stage)
  fs.writeFileSync(path.join(fixture, 'missing-section.md'), choices('beta.md#absent', 'beta.md#also-absent') + stage)
  fs.writeFileSync(path.join(fixture, 'undeclared-replacement.md'), choices('plain.md', 'plain.md') + stage)
  fs.writeFileSync(path.join(fixture, 'plain.md'), '# A Markdown document\n')
  fs.writeFileSync(path.join(fixture, 'malformed-replacement.md'), choices('malformed.md', 'malformed.md') + stage)
  fs.writeFileSync(path.join(fixture, 'malformed.md'), '---\nprosiform: [\n---\n# Malformed\n')
  fs.writeFileSync(path.join(fixture, 'beta.md'), '---\nprosiform: {}\n---\n# Beta\n\n## Ready\n\nFollow [¬ Extra](extra.md).\n')
  fs.writeFileSync(path.join(fixture, 'support.md'), '---\nprosiform: {}\n---\n# Support\n')
  const { app, page } = await launchElectron([fixture, entry], {
    preferences: { language: 'en', defaultOpenMode: 'read' }
  })
  try {
    await interceptBundleMenu(app)
    const output = page.getByRole('region', { name: 'Bundle Output' })
    await page.clock.install({ time: new Date(2000, 0, 1) })
    const beforeDiscovery = Date.now()
    await page.getByRole('link', { name: 'Choose' }).click({ button: 'right' })
    const chooser = page.getByRole('dialog', { name: 'Choose Bundle Alternatives' })
    await expect(chooser).toBeVisible()
    await expect(output.getByRole('status')).toHaveText('Waiting for alternatives')
    const firstCommand = output.locator('.bundle-process').first()
    const probe = output.locator('.bundle-command').filter({ hasText: 'pf -d json -c ' })
    await expect(probe.locator('time')).toBeVisible()
    const timestamps = output.locator('.bundle-command time')
    const discovered = await timestamps.evaluateAll(elements => elements.map(element => (element as HTMLTimeElement).dateTime))
    expect(discovered.length).toBeGreaterThan(0)
    for (const datetime of discovered) {
      expect(Date.parse(datetime)).toBeGreaterThanOrEqual(beforeDiscovery)
      expect(Date.parse(datetime)).toBeLessThanOrEqual(Date.now())
    }
    await expect(firstCommand.locator('.stderr')).toContainText('E_TARGET_NOT_FOUND')
    await expect(output.locator('.bundle-output-detail')).toHaveCount(0)
    await chooser.locator('.bundle-field').filter({ hasText: 'harness' }).locator('.el-select').click()
    await page.getByRole('option', { name: /^beta/ }).click()
    const beforeRetry = Date.now()
    await chooser.getByRole('button', { name: 'Generate Bundle' }).click()
    await expect(output.getByRole('status')).toHaveText('Bundle ready')
    await expect(output.locator('.bundle-command code').last()).toContainText('--pick=beta')
    await expect(timestamps).toHaveCount(discovered.length + 1)
    await expect(timestamps.first()).toHaveAttribute('datetime', discovered[0])
    expect(Date.parse(await timestamps.last().getAttribute('datetime') ?? '')).toBeGreaterThanOrEqual(beforeRetry)

    const commands = output.locator('.bundle-process')
    for (const name of ['Broken', 'Stale', 'Missing section', 'Undeclared replacement', 'Malformed replacement']) {
      const count = await commands.count()
      await page.getByRole('link', { name }).click({ button: 'right' })
      await expect(commands).toHaveCount(count + 1)
      await expect(output.getByRole('status')).toHaveText('Bundle generation failed')
      await expect(chooser).toHaveCount(0)
      await expect(commands.last().locator('.stderr')).toContainText('E_TARGET_NOT_FOUND')
    }
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('a link with two pf picks publishes and replaces its bundle in its own view', async() => {
  if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
  test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
  const structuredChoices = spawnSync('pf', ['-C'], { encoding: 'utf8' }).stdout?.split(/\r?\n/).includes('I_CHOICE_REQUIRED')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-'))
  const source = path.join(fixture, 'source')
  const output = path.join(fixture, 'output')
  const outputTemplate = path.join(output, '{sourceFolder}', '{link}', '{dateTime}')
  const other = path.join(fixture, 'other')
  fs.mkdirSync(source)
  fs.mkdirSync(other)
  fs.mkdirSync(path.join(source, 'nested'))
  fs.writeFileSync(path.join(other, 'index.md'), '# Other Folder\n\n[Other Step](step.md)\n')
  fs.writeFileSync(path.join(other, 'step.md'), '---\nprosiform: {}\n---\n# Other Step\n\n[Other Preview](preview.md)\n')
  fs.writeFileSync(path.join(other, 'preview.md'), '# Other Preview\n')
  fs.writeFileSync(path.join(source, 'index.md'), '# Source\n\n[Make Bundle](<entry %23file.md> "?harness, ?profile")\n\n[Open Followup](nested/followup.md)\n')
  fs.writeFileSync(path.join(source, 'nested', 'followup.md'), '# Followup\n\n[Run Preset](<../entry %23file.md> "beta, live")\n')
  fs.writeFileSync(path.join(source, 'entry #file.md'), [
    '---', 'prosiform:',
    '  default:', '    levels: {review: opus}',
    '  alpha:', '    choice: {group: harness, states: Use alpha.}',
    '    subst: {pairs: [{harness.md: alpha.md}]}',
    '  beta:', '    choice: {group: harness, states: Use beta.}',
    '    subst: {pairs: [{harness.md: beta.md}]}',
    '  trial:', '    choice: {group: profile, states: Use trial.}',
    '    subst: {pairs: [{profile.md: trial.md}]}',
    '  live:', '    choice: {group: profile, states: Use live.}',
    '    subst: {pairs: [{profile.md: live.md}]}',
    '---', '# Bundle Entry', '',
    'Read [harness](harness.md) and [profile](profile.md). Then [⇉ Review](worker.md).', ''
  ].join('\n'))
  for (const name of ['alpha', 'beta', 'trial', 'live']) {
    fs.writeFileSync(path.join(source, name + '.md'), '---\nprosiform: {}\n---\n# ' + name + '\n\nSelected ' + name + '.\n')
  }
  fs.writeFileSync(path.join(source, 'worker.md'), '---\nprosiform:\n  default:\n    level: review\n---\n# Worker\n\nReview the result.\n')

  const { app, page } = await launchElectron([source, path.join(source, 'index.md')], {
    windowLayout: { showSideBar: true, showTabBar: true },
    suppressErrorDialog: true,
    preferences: {
      language: 'en', defaultOpenMode: 'read', theme: 'cadmium-prism', followSystemTheme: false, openFilesInPreviewMode: false,
      bundleOutputRoot: outputTemplate
    }
  })
  try {
    const openedWindows: Page[] = []
    app.on('window', window => openedWindows.push(window))
    await interceptBundleMenu(app)
    const link = page.getByRole('link', { name: 'Make Bundle' })
    const chooser = page.getByRole('dialog', { name: 'Choose Bundle Alternatives' })
    const transcript = page.getByRole('region', { name: 'Bundle Output' })
    const status = transcript.getByRole('status')
    const commands = transcript.locator('.bundle-command code')
    const singleTabs = page.locator('.tabs-container > li')
    const discoverChoices = structuredChoices ? [/pf -d json --ledger/] : [/pf -d json --ledger/, /--presets=entry%20%23file\.md/]
    const choosePresets = async() => {
      await chooser.locator('.bundle-field').filter({ hasText: 'harness' }).locator('.el-select').click()
      const beta = page.getByRole('option', { name: /^beta/ })
      await expect(beta).toContainText('Use beta.')
      await beta.click()
      const profile = chooser.getByRole('combobox', { name: 'profile' })
      await profile.press('ArrowDown')
      await expect(page.getByRole('option', { name: /^live/ })).toBeVisible()
      await profile.press('End')
      await profile.press('Enter')
      await chooser.getByRole('button', { name: 'Generate Bundle' }).click()
    }
    await link.click({ button: 'right' })
    await expect(chooser).toBeVisible()
    await expect(status).toHaveText('Waiting for alternatives')
    await expect(commands).toHaveText(discoverChoices)
    await expect(transcript.locator('.bundle-command-progress')).toHaveCount(0)
    await expect(transcript.locator('.stderr pre')).toContainText(structuredChoices ? 'I_CHOICE_REQUIRED' : 'E_ALTERNATIVE_UNRESOLVED')
    await expect(transcript.locator('.stderr .token.property').filter({ hasText: '"severity"' }).first()).toHaveText('"severity"')
    if (structuredChoices) {
      await expect(transcript.locator('.stderr pre')).toContainText('Use beta.')
      await expect(transcript.locator('.bundle-output-detail')).toHaveCount(0)
    } else {
      await expect(transcript.locator('.stdout pre')).toContainText('Use beta.')
    }
    const darkSurface = await expectChooserTheme(chooser)
    await chooser.getByRole('button', { name: 'Cancel' }).click()
    await expect(chooser).toHaveCount(0)
    await expect(status).toHaveText('Bundle generation cancelled')
    await expect(page.locator('.document-pane')).toHaveCount(1)
    await expect(page.locator('.folder-rail__item')).toHaveCount(1)
    expect(fs.existsSync(output)).toBe(false)

    await transcript.getByRole('button', { name: 'Prettify JSON' }).click()
    await page.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', { theme: 'light' }))
    await link.click({ button: 'right' })
    await expect(chooser).toBeVisible()
    expect(await expectChooserTheme(chooser)).not.toBe(darkSurface)
    const editorBackground = page.locator('.editor-with-tabs')
    const lightBackground = await editorBackground.evaluate(element => getComputedStyle(element).backgroundColor)
    const changedOutput = path.join(fixture, 'changed-output')
    const updateOutputRoot = (bundleOutputRoot: string) => page.evaluate(root =>
      window.electron.ipcRenderer.invoke('mt::preferences::update', { bundleOutputRoot: root }), bundleOutputRoot)
    expect((await updateOutputRoot(changedOutput)).status).toBe('persisted')
    await choosePresets()
    await expect(status).toHaveText('Bundle ready')
    await expect(page.locator('.document-pane')).toHaveCount(1)
    await expect(singleTabs).toHaveText(['index.md'])
    expect(fs.existsSync(changedOutput)).toBe(false)
    expect((await updateOutputRoot(outputTemplate)).status).toBe('persisted')
    await expect(commands).toHaveText([...discoverChoices, ...discoverChoices, /--pick=beta --pick=live/])
    await expect(commands.last().locator('.bundle-command-option')).toHaveText(['-d', '--ledger', '-o', '--pick', '--pick'])
    const sections = transcript.locator('.bundle-process')
    expect(await sections.nth(discoverChoices.length).locator('.stderr pre').textContent()).toContain('\n  "severity":')
    const firstCommand = sections.first().locator('summary')
    if (structuredChoices) {
      await expect(firstCommand).toHaveAttribute('aria-description', 'pf exited with code 5')
      await expect(sections.first()).not.toHaveClass(/is-error/)
    } else {
      await expect(firstCommand).toHaveAttribute('aria-description', 'pf exited with code 2')
      await expect(sections.first()).toHaveClass(/is-error/)
    }
    await expect(sections).toHaveCount(2 * discoverChoices.length + 1)
    const expanded = transcript.locator('.bundle-process[open]')
    await expect(expanded).toHaveCount(1)
    await expect(sections.last()).toHaveJSProperty('open', true)
    await expect(sections.first().locator('.stderr')).toBeHidden()
    await firstCommand.press('Enter')
    await expect(sections.first().locator('.stderr').first()).toBeVisible()
    await expect(editorBackground).toHaveCSS('background-color', lightBackground)
    await expect(page.locator('.folder-rail__item')).toHaveCount(2)
    const activeFolder = page.locator('.folder-rail__item[aria-current="true"]')
    await expect(activeFolder).toHaveAttribute('data-folder-key', fs.realpathSync(source))
    const destination = path.join(output, 'source', 'make-bundle')
    const dates = fs.readdirSync(destination)
    expect(dates).toHaveLength(1)
    const originalParent = path.join(destination, dates[0])
    const runs = fs.readdirSync(originalParent)
    expect(runs).toHaveLength(1)
    const published = path.join(originalParent, runs[0], 'entry #file-beta+live.bundles')
    const ledger = fs.readFileSync(path.join(published, 'ledger.yaml'), 'utf8')
    expect(ledger).toContain('picks: ["beta", "live"]')
    expect(ledger).toContain('entry: ' + JSON.stringify('[Make Bundle](entry%20%23file.md "?harness, ?profile")'))
    await expect(transcript.locator('.bundle-output-detail')).toHaveCount(0)
    await railFolder(page, published).click()
    await expect(singleTabs).toHaveCount(0)
    await treeFile(page, 'entry #file-beta+live.bundle.md').click()
    await expect(page.getByRole('heading', { name: 'Bundle Entry' })).toBeVisible()
    await expect(transcript).toHaveCount(0)
    await treeFile(page, 'worker.bundle.md').click()
    await expect(page.getByRole('heading', { name: 'Worker' })).toBeVisible()
    await expect(singleTabs).toHaveText(['entry #file-beta+live.bundle.md', 'worker.bundle.md'])
    await railFolder(page, source).click()

    await clickMenuById(app, bundleOutputMenuId)
    await expect(transcript).toHaveCount(0)
    await expect.poll(() => bundleOutputChecked(app)).toBe(false)
    const blink = railFolder(page, published).locator('.folder-rail__bundle-ready')
    await expect(blink).toHaveCount(0)

    const firstFinishedSecond = Math.floor(Date.now() / 1000)
    await expect.poll(() => Math.floor(Date.now() / 1000)).toBeGreaterThan(firstFinishedSecond)
    const entrySource = path.join(source, 'entry #file.md')
    fs.writeFileSync(entrySource, fs.readFileSync(entrySource, 'utf8').replace('# Bundle Entry', '# Updated Bundle'))
    await link.click({ button: 'right' })
    await choosePresets()
    await expect(blink).toBeVisible()
    await expect(transcript).toHaveCount(0)
    await clickMenuById(app, bundleOutputMenuId)
    await expect(status).toHaveText('Bundle ready')
    await expect(expanded).toHaveCount(1)
    await expect(sections.last()).toHaveJSProperty('open', true)
    await expect(transcript.locator('.bundle-output-detail')).toHaveCount(0)
    await expect(singleTabs).toHaveText(['index.md'])
    await expect(page.locator('.folder-rail__item')).toHaveCount(2)
    expect(fs.readdirSync(destination)).toEqual(dates)
    expect(fs.readdirSync(originalParent)).toEqual(runs)
    expect(fs.readFileSync(path.join(published, 'entry #file-beta+live.bundle.md'), 'utf8')).toContain('# Updated Bundle')
    await railFolder(page, published).click()
    await expect(page.getByRole('heading', { name: 'Worker' })).toBeVisible()
    await singleTabs.getByText('entry #file-beta+live.bundle.md', { exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Updated Bundle' })).toBeVisible()
    await railFolder(page, source).click()

    await page.getByRole('button', { name: 'Split into Halves' }).click()
    await pane(page, 0).getByRole('link', { name: 'Open Followup' }).click()
    await pane(page, 1).getByRole('link', { name: 'Run Preset' }).click({ button: 'right' })
    await expect(status).toHaveText('Bundle ready')
    await expect(page.locator('.document-pane')).toHaveCount(2)
    await expect(tabs(page, 0)).toHaveText(['index.md'])
    await expect(tabs(page, 1)).toHaveText(['followup.md'])
    await expect(commands).toHaveCount(3 * discoverChoices.length + 3)
    await expect(commands.last()).toContainText('pf -d json --ledger')
    await expect.poll(() => bundleOutputChecked(app)).toBe(true)
    await expect(activeFolder).toHaveAttribute('data-folder-key', fs.realpathSync(source))
    await expect(page.locator('.folder-rail__item')).toHaveCount(3)

    await page.evaluate(folder => window.electron.ipcRenderer.send('mt::project-add-root', folder), other)
    await expect(activeFolder).toHaveAttribute('data-folder-key', fs.realpathSync(other))
    await expect(transcript).toHaveCount(0)
    await expect.poll(() => bundleOutputChecked(app)).toBe(false)
    await page.locator('.project-tree .side-bar-file').getByText('index.md', { exact: true }).dblclick()
    await page.getByRole('button', { name: 'Split into Quarters' }).click()
    await pane(page, 0).getByRole('link', { name: 'Other Step', exact: true }).click()
    await pane(page, 1).getByRole('link', { name: 'Other Preview', exact: true }).click()
    await expect(pane(page, 2).getByRole('heading', { name: 'Other Preview' })).toBeVisible()
    await page.locator('.folder-rail__item[data-folder-key=' + JSON.stringify(fs.realpathSync(source)) + ']').click()
    await expect(commands).toHaveCount(3 * discoverChoices.length + 3)
    await expect(page.locator('.document-pane')).toHaveCount(2)
    await expect(tabs(page, 1)).toHaveText(['followup.md'])
    await expect(pane(page, 0).getByRole('heading', { name: 'Source' })).toBeVisible()
    await page.locator('.folder-rail__item[data-folder-key=' + JSON.stringify(fs.realpathSync(other)) + ']').click()
    await expect(pane(page, 2).getByRole('heading', { name: 'Other Preview' })).toBeVisible()

    await pane(page, 0).getByRole('link', { name: 'Other Step', exact: true }).click({ button: 'right' })
    await expect(commands).toHaveCount(1)
    await expect(commands.first()).toContainText('Other Step')
    await expect(status).toHaveText('Bundle ready')
    await page.locator('.folder-rail__item[data-folder-key=' + JSON.stringify(fs.realpathSync(source)) + ']').click()
    await link.click({ button: 'right' })
    await expect(chooser).toBeVisible()
    await expect(commands).toHaveCount(4 * discoverChoices.length + 3)
    await chooser.getByRole('button', { name: 'Cancel' }).click()
    await expect(status).toHaveText('Bundle generation cancelled')
    await page.locator('.folder-rail__item[data-folder-key=' + JSON.stringify(fs.realpathSync(other)) + ']').click()
    await expect(commands).toHaveCount(1)
    await expect(sections.last()).toHaveJSProperty('open', true)
    await expect(status).toHaveText('Bundle ready')

    expect(openedWindows).toHaveLength(0)
    expect(app.windows()).toEqual([page])
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})
