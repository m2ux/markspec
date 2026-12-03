import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { expectNoRendererErrors, launchElectron, waitForEditor } from './helpers'

const json = '{\n  "name": "<b>sample\u00a0text</b>"\n}\n'
const yaml = '# Configuration\nname: sample\n'
const toml = '[project]\nname = "sample"\n'
const plain = 'all:\n\techo sample\n'

const writeDocs = (): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-link-preview-'))
  fs.mkdirSync(path.join(dir, 'flows'))
  const files: Record<string, string> = {
    'index.md': '# Index\n\nSee [the flow](flows/prepare.md#harness-flow "Prepare") and [gone](gone.md).\n\nJump to [local](#local-part) or preview [JSON](config.json "Configuration"), [YAML](config.yaml), [YML](config.YML), [TOML](config.toml), or [Makefile](Makefile).\n\nDownload the [binary](binary.dat "Archive").\n\n## Local part\n\nLocal text.\n',
    'flows/prepare.md': '# Prepare\n\nIntro text.\n\n## Harness flow\n\nFlow text, then [next](next.md).\n\n### Detail\n\nDetail text.\n\n## Other\n\nOther text.\n',
    'flows/next.md': '# Next\n\nNext text.\n',
    'config.json': json,
    'config.yaml': yaml,
    'config.YML': yaml,
    'config.toml': toml,
    Makefile: plain
  }
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content)
  fs.writeFileSync(path.join(dir, 'binary.dat'), Buffer.from([0xff, 0x00]))
  return dir
}

const panes = (page: Page) => page.locator('.link-preview')

// Links carry the link role only while reading, so the editor's are found by their rendering.
const editorLink = (page: Page, name: string) =>
  page.locator('.editor-component .mu-link').filter({ hasText: new RegExp(`^${name}$`) })

const rest = async(page: Page, name: string): Promise<void> => {
  await editorLink(page, name).hover()
}

test('path values in JSON, YAML and TOML open nested file previews', async() => {
  test.setTimeout(90000)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-config-preview-'))
  fs.mkdirSync(path.join(dir, 'config', 'workflow'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.md'), '# Index\n\n[Settings](config/settings.json)\n')
  const json = '{\n  "missing": "./absent.md",\n  "./not-a-value.md": ["workflow\\u002fsteps.yaml"]\n}\n'
  const yaml = '# ./not-a-value.md\nsteps: ./task-file.toml\n'
  const toml = 'guide = "../Guide #100%20.md"\n'
  fs.writeFileSync(path.join(dir, 'config', 'settings.json'), json)
  fs.writeFileSync(path.join(dir, 'config', 'workflow', 'steps.yaml'), yaml)
  fs.writeFileSync(path.join(dir, 'config', 'workflow', 'task-file.toml'), toml)
  fs.writeFileSync(path.join(dir, 'config', 'Guide #100%20.md'), '# Guide\n\nNested preview content.\n')
  const { app, page } = await launchElectron([path.join(dir, 'index.md')], {
    preferences: { language: 'en', defaultOpenMode: 'read' }
  })
  try {
    await waitForEditor(page)
    await rest(page, 'Settings')
    const settings = panes(page).first()
    await expect(settings.locator('code')).toHaveJSProperty('textContent', json)
    const hoverPath = (index: number, text: string) =>
      panes(page).nth(index).locator('.link-preview-path').filter({ hasText: text }).hover()

    const missing = settings.locator('.link-preview-path').filter({ hasText: './absent.md' })
    await missing.hover()
    // Wait for the delayed check to finish before asserting that it did not open a pane.
    await page.waitForTimeout(1200)
    await expect(panes(page)).toHaveCount(1)
    await expect(settings.locator('.link-preview-path').filter({ hasText: './not-a-value.md' })).toHaveCount(0)

    await hoverPath(0, 'steps.yaml')
    await expect(panes(page).nth(1).locator('code')).toHaveJSProperty('textContent', yaml)
    await expect(panes(page).nth(1).locator('.link-preview-path').filter({ hasText: './not-a-value.md' })).toHaveCount(0)
    await hoverPath(1, './task-file.toml')
    await expect(panes(page).nth(2).locator('code')).toHaveJSProperty('textContent', toml)
    await hoverPath(2, '../Guide #100%20.md')
    await expect(panes(page).nth(3)).toContainText('Nested preview content.')
    await expectNoRendererErrors(app)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

for (const mode of ['read', 'edit'] as const) {
  test(`resting on a link opens a reading pane with its section (${mode})`, async() => {
    test.setTimeout(90000)
    const dir = writeDocs()
    const { app, page } = await launchElectron([path.join(dir, 'index.md')], {
      preferences: {
        language: 'en',
        defaultOpenMode: mode,
        followSystemTheme: false,
        theme: mode === 'read' ? 'graphite' : 'one-dark'
      }
    })
    try {
      await waitForEditor(page)
      await rest(page, 'the flow')
      // A passing pointer opens nothing.
      await expect(panes(page)).toHaveCount(0)
      await expect(panes(page)).toHaveCount(1, { timeout: 4000 })
      const pane = panes(page).first()
      // The pane matches the page holding the link, and is no taller than its short section.
      const sizes = await page.evaluate(() => {
        const rect = (selector: string) => document.querySelector(selector)?.getBoundingClientRect()
        return { pane: rect('.link-preview'), page: rect('.editor-component .mu-container'), view: window.innerHeight }
      })
      expect(Math.abs((sizes.pane?.x ?? 0) - (sizes.page?.x ?? -10))).toBeLessThanOrEqual(1)
      expect(Math.abs((sizes.pane?.width ?? 0) - (sizes.page?.width ?? -10))).toBeLessThanOrEqual(1)
      expect(sizes.pane?.bottom ?? sizes.view).toBeLessThan(sizes.view - 100)
      const body = pane.locator('.link-preview-body')
      expect(await body.evaluate((node) => node.scrollHeight <= node.clientHeight + 1)).toBe(true)
      await expect(pane.locator('.link-preview-header')).toContainText('Prepare')
      await expect(pane.locator('.link-preview-header')).toContainText('flows/prepare.md#harness-flow')
      // Just the linked section, down to the next heading at its level.
      await expect(pane.getByText('Flow text')).toBeVisible()
      await expect(pane.getByText('Detail text.')).toBeVisible()
      await expect(pane.getByText('Intro text.')).toBeHidden()
      // The header names the section, so its heading is left out of the content.
      await expect(pane.getByRole('heading', { name: 'Harness flow' })).toBeHidden()
      await expect(pane.getByText('Other text.')).toBeHidden()
      // The pane replaces the native target tooltip.
      await expect(editorLink(page, 'the flow')).toHaveAttribute('title', '')

      // A link inside the pane stacks another pane.
      await pane.getByRole('link', { name: 'next', exact: true }).hover()
      await expect(panes(page)).toHaveCount(2, { timeout: 4000 })
      await expect(panes(page).nth(1).getByText('Next text.')).toBeVisible()

      // Back in the first pane, the stacked pane closes; leaving both closes the first too.
      await pane.locator('.link-preview-header').hover()
      await expect(panes(page)).toHaveCount(1)
      await page.locator('.editor-component h1').first().hover()
      await expect(panes(page)).toHaveCount(0)
      await expect(editorLink(page, 'the flow')).toHaveAttribute('title', 'Prepare')

      // A missing file says so; Escape closes the pane.
      await rest(page, 'gone')
      await expect(panes(page)).toHaveCount(1, { timeout: 4000 })
      await expect(panes(page).first()).toContainText('File not found')
      await page.keyboard.press('Escape')
      await expect(panes(page)).toHaveCount(0)

      // A fragment link previews the section of the same document.
      await rest(page, 'local')
      await expect(panes(page)).toHaveCount(1, { timeout: 4000 })
      await expect(panes(page).first().getByText('Local text.')).toBeVisible()
      await expect(panes(page).first().getByText('Intro')).toHaveCount(0)

      const propertyColor = mode === 'read' ? 'rgb(205, 92, 92)' : 'rgb(209, 154, 102)'
      for (const [name, content, token] of [
        ['JSON', json, '.token.property'],
        ['YAML', yaml, '.token.key'],
        ['YML', yaml, '.token.key'],
        ['TOML', toml, '.token.property'],
        ['Makefile', plain, '']
      ]) {
        await rest(page, name)
        const text = panes(page).first().locator('pre.link-preview-text code')
        await expect(text).toBeVisible({ timeout: 4000 })
        await expect(text).toHaveJSProperty('textContent', content)
        await expect(editorLink(page, name)).toHaveAttribute('title', '')
        await expect(text.locator('b')).toHaveCount(0)
        if (token) {
          await expect(text.locator(token)).toBeVisible()
          if (name === 'JSON') await expect(text.locator(token)).toHaveCSS('color', propertyColor)
        } else {
          await expect(text.locator('.token')).toHaveCount(0)
        }
      }
      await page.locator('.editor-component h1').first().hover()
      await expect(panes(page)).toHaveCount(0)
      await rest(page, 'binary')
      await expect(editorLink(page, 'binary')).toHaveAttribute('title', mode === 'read' ? 'Archive\nbinary.dat' : 'Archive')
      await expect(panes(page)).toHaveCount(0)
      await expectNoRendererErrors(app)
    } finally {
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
}

test('resting on a web link shows a card that opens it, and linked diagram nodes underline on hover', async() => {
  test.setTimeout(90000)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-link-card-'))
  fs.writeFileSync(path.join(dir, 'index.md'), [
    '# Index',
    '',
    'Read [the docs](https://www.example.com/docs/start#intro "Documentation").',
    '',
    '```mermaid',
    'flowchart TD',
    '    A(Start) --> B(Finish)',
    '    click A href "https://example.com/start" "Start docs"',
    '```',
    ''
  ].join('\n'))
  const { app, page } = await launchElectron([path.join(dir, 'index.md')], {
    preferences: { language: 'en', defaultOpenMode: 'read' }
  })
  try {
    await waitForEditor(page)
    await app.evaluate(({ shell }) => {
      const opened: string[] = []
      ;(globalThis as typeof globalThis & { __opened__?: string[] }).__opened__ = opened
      shell.openExternal = async(url: string) => { opened.push(url) }
    })
    const webLink = page.getByRole('link', { name: 'the docs' })
    await webLink.hover()
    const card = page.locator('.link-card')
    await expect(card).toHaveCount(1, { timeout: 4000 })
    await expect(webLink).toHaveAttribute('title', '')
    await expect(card.locator('.link-card-host')).toHaveText('example.com')
    await card.getByRole('button', { name: 'Open' }).click()
    await expect(card).toHaveCount(0)
    await expect.poll(() => app.evaluate(() => (globalThis as typeof globalThis & { __opened__?: string[] }).__opened__))
      .toEqual(['https://www.example.com/docs/start#intro'])

    const node = page.locator('.mu-diagram-preview a.mu-diagram-link')
    const decoration = () => node.evaluate((link) => {
      const label = link.querySelector('foreignObject span, foreignObject p, text')
      return label ? getComputedStyle(label).textDecorationLine : ''
    })
    await page.locator('.editor-component h1').hover()
    expect(await decoration()).toBe('none')
    await node.hover()
    await expect.poll(decoration).toBe('underline')
    await expect(card).toHaveCount(1)
    await expect(node.locator(':scope > title')).toHaveCount(0)
    await page.locator('.editor-component h1').hover()
    await expect(node.locator(':scope > title')).toContainText('https://example.com/start')
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
