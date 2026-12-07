import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { ElectronApplication, Locator, Page } from 'playwright'
import { expectNoRendererErrors, launchElectron, launchWithMarkdown } from './helpers'

const hasPf = spawnSync('pf', ['-v'], { encoding: 'utf8' }).stdout?.includes('(prosiform-markdown)')
const pane = (page: Page, index: number) => page.locator('.document-pane[data-pane="' + index + '"]')
const tabs = (page: Page, index: number) => pane(page, index).locator('.tabs-container > li')

async function interceptBundleMenu(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeAllListeners('mt::menu::popup')
    ipcMain.on('mt::menu::popup', (event, items: Array<{ label?: string; id: string }>) => {
      const item = items.find(item => item.label === 'Generate Bundle')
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

test('the bundle transcript shows live pf output before the process exits', async() => {
  test.skip(process.platform === 'win32', 'The fixture uses an executable shebang.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-pf-output-'))
  const release = path.join(fixture, 'finish')
  fs.writeFileSync(path.join(fixture, 'pf'), [
    '#!/usr/bin/env node',
    'const fs = require("node:fs")',
    'process.stdout.write("Raw <b>pf response</b>\\n")',
    'process.stderr.write("Diagnostic from pf\\n")',
    'const waiting = setInterval(() => {',
    '  if (!fs.existsSync(' + JSON.stringify(release) + ')) return',
    '  clearInterval(waiting)',
    '  clearTimeout(timeout)',
    '  process.exitCode = 1',
    '}, 25)',
    'const timeout = setTimeout(() => process.exit(1), 15000)',
    ''
  ].join('\n'), { mode: 0o755 })
  const { app, page } = await launchWithMarkdown('[Bundle input](entry.md)\n', {
    preferences: { language: 'en', defaultOpenMode: 'read', bundleOutputRoot: path.join(fixture, 'output') },
    env: { PATH: fixture + path.delimiter + process.env.PATH }
  })
  try {
    await interceptBundleMenu(app)
    await page.getByRole('link', { name: 'Bundle input' }).click({ button: 'right' })
    const transcript = page.getByRole('region', { name: 'Bundle Output' })
    const status = transcript.getByRole('status')
    await expect(transcript.locator('.stdout pre')).toHaveText('Raw <b>pf response</b>')
    await expect(transcript.locator('.stdout b')).toHaveCount(0)
    await expect(transcript.locator('.stderr pre')).toHaveText('Diagnostic from pf')
    await expect(status).toHaveText('Generating bundle…')

    fs.writeFileSync(release, '')
    await expect(transcript.locator('.bundle-exit')).toHaveText('pf exited with code 1')
    await expect(status).toHaveText('Bundle generation failed')
    expect(app.windows()).toEqual([page])
  } finally {
    fs.writeFileSync(release, '')
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('a link with two pf picks publishes and replaces its bundle in the next pane', async() => {
  if (process.env.MARKSPEC_REQUIRE_PF === '1') expect(hasPf, 'Prosiform pf must be installed').toBe(true)
  test.skip(!hasPf, 'The desktop integration uses the installed Prosiform pf.')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-bundle-'))
  const source = path.join(fixture, 'source')
  const output = path.join(fixture, 'output')
  fs.mkdirSync(source)
  fs.writeFileSync(path.join(source, 'index.md'), '# Source\n\n[Make Bundle](<entry %23file.md> "?harness, ?profile")\n\n[Open Followup](followup.md)\n')
  fs.writeFileSync(path.join(source, 'followup.md'), '# Followup\n\n[Run Preset](<entry %23file.md> "beta, live")\n')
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
      language: 'en', defaultOpenMode: 'read', theme: 'cadmium-prism', followSystemTheme: false,
      bundleOutputRoot: path.join(output, '{sourceFolder}', '{link}', '{dateTime}')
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
    const commands = transcript.locator('.bundle-command pre')
    const presets = /--presets=entry%20%23file\.md/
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
    await expect(commands).toHaveText([/pf -d json --ledger/, presets])
    await expect(transcript.locator('.stderr pre')).toContainText('E_ALTERNATIVE_UNRESOLVED')
    await expect(transcript.locator('.stdout pre')).toContainText('Use beta.')
    const darkSurface = await expectChooserTheme(chooser)
    await chooser.getByRole('button', { name: 'Cancel' }).click()
    await expect(chooser).toHaveCount(0)
    await expect(status).toHaveText('Bundle generation cancelled')
    await expect(page.locator('.document-pane')).toHaveCount(1)
    await expect(page.locator('.folder-rail__item')).toHaveCount(1)
    expect(fs.existsSync(output)).toBe(false)

    await page.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', { theme: 'light' }))
    await link.click({ button: 'right' })
    await expect(chooser).toBeVisible()
    expect(await expectChooserTheme(chooser)).not.toBe(darkSurface)
    const editorBackground = page.locator('.editor-with-tabs')
    const lightBackground = await editorBackground.evaluate(element => getComputedStyle(element).backgroundColor)
    await choosePresets()
    await expect(page.locator('.document-pane')).toHaveCount(2)
    await expect(tabs(page, 0)).toHaveText(['index.md'])
    await expect(tabs(page, 1)).toHaveText(['entry #file-beta+live.bundle.md', 'worker.bundle.md'])
    await expect(pane(page, 1).getByRole('heading', { name: 'Bundle Entry' })).toBeVisible()
    await expect(status).toHaveText('Bundle ready')
    await expect(commands).toHaveText([/pf -d json --ledger/, presets, /--pick=beta --pick=live/])
    await expect(transcript.locator('.bundle-exit')).toHaveText([
      /pf exited with code [1-9]/, 'pf exited with code 0', 'pf exited with code 0'
    ])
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
    expect(fs.readFileSync(path.join(published, 'ledger.yaml'), 'utf8')).toContain('picks: ["beta", "live"]')
    await expect(transcript.locator('.bundle-output-detail')).toContainText(path.basename(published))
    await transcript.getByRole('button', { name: 'Close bundle output' }).click()
    await expect(transcript).toHaveCount(0)

    const firstFinishedSecond = Math.floor(Date.now() / 1000)
    await expect.poll(() => Math.floor(Date.now() / 1000)).toBeGreaterThan(firstFinishedSecond)
    const entrySource = path.join(source, 'entry #file.md')
    fs.writeFileSync(entrySource, fs.readFileSync(entrySource, 'utf8').replace('# Bundle Entry', '# Updated Bundle'))
    await link.click({ button: 'right' })
    await choosePresets()
    await expect(status).toHaveText('Bundle ready')
    await expect(transcript.locator('.bundle-output-detail')).toHaveText(fs.realpathSync(published))
    await expect(pane(page, 1).getByRole('heading', { name: 'Updated Bundle' })).toBeVisible()
    await expect(tabs(page, 0)).toHaveText(['index.md'])
    await expect(tabs(page, 1)).toHaveText(['entry #file-beta+live.bundle.md', 'worker.bundle.md'])
    await expect(page.locator('.folder-rail__item')).toHaveCount(2)
    expect(fs.readdirSync(destination)).toEqual(dates)
    expect(fs.readdirSync(originalParent)).toEqual(runs)
    expect(fs.readFileSync(path.join(published, 'entry #file-beta+live.bundle.md'), 'utf8')).toContain('# Updated Bundle')

    await pane(page, 0).getByRole('link', { name: 'Open Followup' }).click()
    await pane(page, 1).getByRole('link', { name: 'Run Preset' }).click({ button: 'right' })
    await expect(page.locator('.document-pane')).toHaveCount(4)
    await expect(tabs(page, 0)).toHaveText(['index.md'])
    await expect(tabs(page, 1)).toHaveText(['entry #file-beta+live.bundle.md', 'worker.bundle.md', 'followup.md'])
    await expect(tabs(page, 2)).toHaveText(['entry #file-beta+live.bundle.md', 'worker.bundle.md'])
    await expect(commands).toHaveText([/pf -d json --ledger/])
    await expect(activeFolder).toHaveAttribute('data-folder-key', fs.realpathSync(source))
    await expect(page.locator('.folder-rail__item')).toHaveCount(3)
    expect(openedWindows).toHaveLength(0)
    expect(app.windows()).toEqual([page])
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})
