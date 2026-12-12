import fs from 'node:fs'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import type { ElectronApplication } from 'playwright'
import { clickMenuById, expectNoRendererErrors, launchElectron, launchWithMarkdown, waitForEditor } from './helpers'

const json = '{\n  "name": "<b>sample\u00a0text</b>"\n}\n'
const yaml = '# Configuration\nname: sample\n'
const toml = '[project]\nname = "sample"\n'
const plain = 'all:\n\techo sample\n'

const writeDocs = (): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-link-preview-'))
  fs.mkdirSync(path.join(dir, 'flows'))
  const files: Record<string, string> = {
    'index.md': '# Index\n\nSee [the flow](flows/prepare.md#harness-flow "Prepare") and [gone](gone.md).\n\nJump to [local](#template-3) or preview [JSON](config.json "Configuration"), [YAML](config.yaml), [YML](config.YML), [TOML](config.toml), or [Makefile](Makefile).\n\nDownload the [binary](binary.dat "Archive").\n\n> ## Template\n\n## Template\n\nFirst template.\n\n## Template\n\nSecond template.\n\n## Template\n\nThird template.\n',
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

const mockWebResponses = (
  app: ElectronApplication, responses: Record<string, { status: number; html?: string }>
): Promise<void> => app.evaluate(({ net }, responses) => {
  const { EventEmitter } = process.getBuiltinModule('node:events')
  const request = net.request
  net.request = (options) => {
    const fixture = responses[typeof options === 'string' ? options : options.url ?? '']
    if (!fixture) return request(options)
    const client = new EventEmitter()
    return Object.assign(client, {
      end: () => queueMicrotask(() => {
        const response = Object.assign(new EventEmitter(), {
          statusCode: fixture.status, headers: { 'content-type': 'text/html' }
        })
        client.emit('response', response)
        if (fixture.html) response.emit('data', Buffer.from(fixture.html))
        response.emit('end')
        client.emit('close')
      }),
      abort: () => {}
    }) as Electron.ClientRequest
  }
}, responses)

test('only whitelisted pages show web content in hover previews', async() => {
  test.setTimeout(90000)
  const requests: string[] = []
  const server = createServer((request, response) => {
    requests.push(request.url ?? '')
    response.setHeader('Content-Type', 'text/html; charset=utf-8')
    if (request.url === '/redirect') {
      response.writeHead(302, { Location: '/redirect-target' }).end()
    } else if (request.url === '/approved-redirect') {
      response.writeHead(302, { Location: '/text' }).end()
    } else if (request.url === '/text') {
      response.setHeader('Content-Type', 'text/plain; charset=utf-8')
      response.end('Plain text preview')
    } else if (request.url === '/docs/guide.md') {
      response.setHeader('Content-Type', 'text/plain; charset=utf-8')
      response.end('# Remote Markdown\n\n**Formatted text**\n\n[Next page](next#details)\n')
    } else if (request.url === '/docs/next') {
      response.setHeader('Content-Type', 'text/markdown')
      response.end('# Next\n\n## Details\n\nRemote section content.\n\n## Other\n\nHidden section text.')
    } else if (request.url === '/pixel.png') {
      response.setHeader('Content-Type', 'image/png')
      response.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jSPsAAAAASUVORK5CYII=', 'base64'))
    } else if (request.url === '/missing') {
      response.writeHead(404).end()
    } else {
      response.end('<main><h1>Web guide</h1><p>Read the <strong>instructions</strong>.</p>' +
        '<img src="/asset"><a href="/another">Another page</a><a href="docs/guide.md">Read Markdown</a></main>')
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Missing test server port')
    const origin = `http://127.0.0.1:${address.port}`
    const { app, page } = await launchWithMarkdown(
      `# Index\n\n[Guide](${origin}/guide#start "Docs") [Nested](${origin}/docs/nested/page?v=1) [Other](${origin}/docs-other) ` +
      `[Redirect](${origin}/redirect) [Missing](${origin}/missing) [Text redirect](${origin}/approved-redirect) [Image](${origin}/pixel.png)\n`,
      {
        preferences: {
          language: 'en', defaultOpenMode: 'read',
          urlPreviewWhitelist: [
            `${origin}/guide`, `${origin}/docs/*`, `${origin}/redirect`, `${origin}/missing`,
            `${origin}/approved-redirect`, `${origin}/text`, `${origin}/pixel.png`
          ]
        },
        suppressErrorDialog: true
      }
    )
    try {
      const hover = async(name: string) => {
        await page.keyboard.press('Escape')
        await page.getByRole('link', { name, exact: true }).hover()
      }
      await hover('Guide')
      const preview = panes(page).first()
      await expect(preview.getByRole('heading', { name: 'Web guide' })).toBeVisible()
      await expect(preview).toContainText('Read the instructions.')
      await expect(preview).toContainText('Another page')
      await expect(preview.locator('img')).toHaveCount(0)
      await expect(preview.getByRole('link', { name: 'Another page' })).toHaveAttribute('href', `${origin}/another`)
      await expect(preview.getByRole('button', { name: 'Open' })).toBeVisible()
      await preview.getByRole('link', { name: 'Read Markdown' }).hover()
      const markdown = panes(page).nth(1)
      await expect(markdown.getByRole('heading', { name: 'Remote Markdown' })).toBeVisible()
      await expect(markdown.locator('strong')).toHaveText('Formatted text')
      await markdown.getByRole('link', { name: 'Next page' }).hover()
      const section = panes(page).nth(2)
      await expect(section.getByText('Remote section content.')).toBeVisible()
      await expect(section.getByText('Hidden section text.')).toBeHidden()

      await hover('Nested')
      await expect(preview.getByRole('heading', { name: 'Web guide' })).toBeVisible()

      for (const name of ['Other', 'Redirect', 'Missing']) {
        await hover(name)
        await expect(page.locator('.link-card').getByRole('button', { name: 'Open' })).toBeVisible()
        await expect(panes(page)).toHaveCount(0)
      }
      await hover('Text redirect')
      await expect(preview).toContainText('Plain text preview')
      await hover('Image')
      await expect.poll(() => preview.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1)
      expect(requests.filter(url => url !== '/favicon.ico')).toEqual([
        '/guide', '/docs/guide.md', '/docs/next', '/docs/nested/page?v=1', '/redirect', '/missing',
        '/approved-redirect', '/text', '/pixel.png'
      ])
      await expectNoRendererErrors(app)
    } finally {
      await app.close()
    }
  } finally {
    server.closeAllConnections()
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
})

test('a whitelisted site previews after signing in through its isolated window', async() => {
  const requests: string[] = []
  const server = createServer((request, response) => {
    requests.push(request.url ?? '')
    response.setHeader('Content-Type', 'text/html')
    if (request.url === '/favicon.ico') {
      response.writeHead(404).end()
    } else if (request.url === '/login' && request.method === 'POST') {
      response.writeHead(303, { 'Set-Cookie': 'preview=yes; HttpOnly; Path=/', Location: '/private' }).end()
    } else if (request.url === '/login') {
      response.end('<form method="POST" action="/login"><button>Sign in</button></form>')
    } else if (request.url === '/private' && request.headers.cookie?.includes('preview=yes')) {
      response.end('<main><h1>Private site content</h1></main>')
    } else {
      response.writeHead(302, { Location: '/login' }).end()
    }
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address()
    if (typeof address !== 'object' || !address) throw new Error('Missing fixture address')
    const origin = `http://127.0.0.1:${address.port}`
    const { app, page } = await launchWithMarkdown(`# Index\n\n[Private](${origin}/private) [Other](${origin}/other)\n`, {
      preferences: { language: 'en', defaultOpenMode: 'read', urlPreviewWhitelist: [`${origin}/private`] },
      suppressErrorDialog: true
    })
    try {
      const signIn = page.getByRole('button', { name: 'Sign in for preview' })
      await page.getByRole('link', { name: 'Private', exact: true }).hover()
      await expect(signIn).toBeVisible()
      expect(requests).not.toContain('/login')
      const opening = app.waitForEvent('window')
      await signIn.click()
      const browser = await opening
      await browser.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(browser.getByRole('heading', { name: 'Private site content' })).toBeVisible()
      expect(await app.evaluate(({ BrowserWindow }, url) =>
        BrowserWindow.getAllWindows().find(win => win.webContents.getURL() === url)?.getTitle(),
      `${origin}/private`)).toBe(origin)
      expect(await browser.evaluate(() => typeof window.electron)).toBe('undefined')
      await browser.close()

      await page.getByRole('link', { name: 'Private', exact: true }).hover()
      await expect(panes(page).first().getByRole('heading', { name: 'Private site content' })).toBeVisible()
      expect(await app.evaluate(async({ session }, url) =>
        (await session.defaultSession.cookies.get({ url, name: 'preview' })).length, origin
      )).toBe(0)
      await page.keyboard.press('Escape')
      await page.getByRole('link', { name: 'Other', exact: true }).hover()
      await expect(page.locator('.link-card')).toBeVisible()
      await expect(signIn).toHaveCount(0)
      expect(requests).not.toContain('/other')
      await expectNoRendererErrors(app)
    } finally {
      await app.close()
    }
  } finally {
    server.closeAllConnections()
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
})

test('whitelisted private GitHub issues and folders preview after opting in to GitHub CLI', async() => {
  test.skip(process.platform === 'win32', 'The test uses an executable script for GitHub CLI')
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-github-cli-'))
  const calls = path.join(directory, 'calls.json')
  const issue = 'https://github.com/preview-fixture/private/issues/49'
  const commit = 'a'.repeat(40)
  const folder = `https://github.com/preview-fixture/private/tree/${commit}/skills`
  const file = `https://github.com/preview-fixture/private/blob/${commit}/skills/README.md`
  const contents = 'repos/preview-fixture/private/contents/skills'
  const outside = 'https://github.com/preview-fixture/other/issues/49'
  fs.writeFileSync(path.join(directory, 'gh'), `#!/usr/bin/env node
const fs = require('node:fs')
fs.writeFileSync(${JSON.stringify(calls)}, JSON.stringify(process.argv.slice(2)))
const endpoint = process.argv.at(-1)
if (endpoint === ${JSON.stringify(`${contents}/README.md?ref=${commit}`)}) {
  console.log(JSON.stringify({
    html_url: ${JSON.stringify(file)}, path: 'skills/README.md', type: 'file',
    encoding: 'base64', content: Buffer.from('# Folder guide\\n\\n**Markdown file**\\n\\n[From repository root](/skills/README.md#folder-guide)').toString('base64')
  }))
} else console.log(JSON.stringify(endpoint === ${JSON.stringify(`${contents}?ref=${commit}`)} ? [{
  name: 'README.md', path: 'skills/README.md', type: 'file',
  url: ${JSON.stringify(`https://api.github.com/${contents}/README.md?ref=${commit}`)}
}] : {
  html_url: ${JSON.stringify(issue)}, title: 'Private issue title',
  body: ${JSON.stringify(`## Issue details\n\n**Read-only** <img src="asset"> text.\n\n![Remote badge](https://preview-fixture.example/asset.png)\n\n[Read the guide](../blob/${commit}/skills/README.md)`)}
}))
`, { mode: 0o755 })
  try {
    const { app, page } = await launchWithMarkdown(`# Links\n\n[Private issue](${issue}) [Private folder](${folder}) [Outside whitelist](${outside})\n`, {
      preferences: { language: 'en', defaultOpenMode: 'read', urlPreviewWhitelist: ['https://github.com/preview-fixture/private/*'] },
      env: { PATH: `${directory}${path.delimiter}${process.env.PATH ?? ''}` },
      suppressErrorDialog: true
    })
    try {
      await mockWebResponses(app, {
        [issue]: { status: 404 }, [folder]: { status: 404 },
        'https://api.github.com/repos/preview-fixture/private/issues/49': { status: 404 }
      })
      const connect = page.getByRole('button', { name: 'Use GitHub CLI account' })
      const card = page.locator('.link-card')
      await page.getByRole('link', { name: 'Private issue', exact: true }).hover()
      await expect(connect).toBeVisible()
      expect(fs.existsSync(calls)).toBe(false)
      await connect.click()
      const preview = panes(page).first()
      await expect(preview.locator('.link-preview-title')).toHaveText('Private issue title')
      await expect(preview.getByRole('heading', { name: 'Issue details' })).toBeVisible()
      await expect(preview.locator('strong')).toHaveText('Read-only')
      await expect(preview).toContainText('<img src="asset"> text.')
      await expect(preview).toContainText('Remote badge')
      await expect(preview.locator('p img')).toHaveCount(0)
      expect(JSON.parse(fs.readFileSync(calls, 'utf8'))).toEqual([
        'api', '--hostname', 'github.com', '--method', 'GET', 'repos/preview-fixture/private/issues/49'
      ])
      await expect.poll(() => page.evaluate(async() => {
        const preferences = await window.electron.ipcRenderer.invoke('mt::preferences::get')
        return preferences.useGitHubCliForPreviews
      })).toBe(true)

      await preview.getByRole('link', { name: 'Read the guide' }).hover()
      const guide = panes(page).nth(1)
      await expect(guide.getByRole('heading', { name: 'Folder guide' })).toBeVisible()
      await guide.getByRole('link', { name: 'From repository root' }).hover()
      await expect(panes(page).nth(2).locator('strong')).toHaveText('Markdown file')

      await page.keyboard.press('Escape')
      await page.getByRole('link', { name: 'Private folder', exact: true }).hover()
      const row = preview.getByRole('listitem')
      await expect(row).toHaveText('README.md')
      const fileLink = row.getByRole('link', { name: 'README.md' })
      const rowColor = await row.evaluate(element => getComputedStyle(element).color)
      await expect(fileLink).toHaveCSS('color', rowColor)
      await expect(fileLink).toHaveCSS('text-decoration-line', 'none')
      await expect(preview.getByRole('button', { name: 'Open' })).toBeVisible()
      expect(JSON.parse(fs.readFileSync(calls, 'utf8'))).toEqual([
        'api', '--hostname', 'github.com', '--method', 'GET', `${contents}?ref=${commit}`
      ])
      await fileLink.hover()
      await expect(panes(page).nth(1).locator('strong')).toHaveText('Markdown file')

      fs.unlinkSync(calls)
      await page.keyboard.press('Escape')
      await page.getByRole('link', { name: 'Outside whitelist' }).hover()
      await expect(card).toBeVisible()
      await expect(connect).toHaveCount(0)
      expect(fs.existsSync(calls)).toBe(false)
      await expectNoRendererErrors(app)
    } finally {
      await app.close()
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('folder links and config values preview immediate contents', async() => {
  test.setTimeout(90000)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-folder-preview-'))
  fs.mkdirSync(path.join(dir, 'project', 'reports'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'empty'))
  fs.mkdirSync(path.join(dir, 'shared files'))
  fs.writeFileSync(path.join(dir, 'index.md'), '# Index\n\n[Project](project/) [Empty](empty/) [Settings](settings.yaml)\n\n[Shared files](<./shared files/>)\n')
  fs.writeFileSync(path.join(dir, 'project', 'README.md'), '# Project overview\n')
  fs.writeFileSync(path.join(dir, 'project', 'reports', 'Status #1.md'), '# Status report\n')
  fs.writeFileSync(path.join(dir, 'shared files', 'Notes.md'), '# Shared notes\n')
  fs.writeFileSync(path.join(dir, 'settings.yaml'), 'folder: ./project\n')
  const { app, page } = await launchElectron([path.join(dir, 'index.md')], {
    preferences: { language: 'en', defaultOpenMode: 'read' }
  })
  try {
    await waitForEditor(page)
    await rest(page, 'Project')
    const entries = (index: number) => panes(page).nth(index).locator('.folder-preview-entry')
    await expect(entries(0)).toHaveText(['reports', 'README.md'])

    await entries(0).filter({ hasText: 'reports' }).hover()
    await expect(entries(1)).toHaveText(['Status #1.md'])
    await entries(1).filter({ hasText: 'Status #1.md' }).hover()
    await expect(panes(page).nth(2).getByRole('heading', { name: 'Status report' })).toBeVisible()

    await page.keyboard.press('Escape')
    await rest(page, 'Empty')
    await expect(panes(page).first()).toContainText('Empty folder')

    await page.keyboard.press('Escape')
    await rest(page, 'Settings')
    await panes(page).first().locator('.link-preview-path').filter({ hasText: './project' }).hover()
    await expect(entries(1)).toHaveText(['reports', 'README.md'])

    await page.keyboard.press('Escape')
    await rest(page, 'Shared files')
    await expect(entries(0)).toHaveText(['Notes.md'])
    await expectNoRendererErrors(app)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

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

test('URLs in JSON, YAML and TOML use the web preview and its whitelist', async() => {
  const web = 'https://config-preview.example'
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-config-urls-'))
  const index = path.join(dir, 'index.md')
  fs.writeFileSync(index, '[JSON](settings.json) · [YAML](settings.yaml) · [TOML](settings.toml)\n')
  fs.writeFileSync(path.join(dir, 'settings.json'),
    JSON.stringify({ endpoint: `${web}/docs/json#details`, outside: `${web}/private` }, null, 2).replaceAll('/', '\\/'))
  fs.writeFileSync(path.join(dir, 'settings.yaml'), `endpoint: ${web}/docs/yaml\n`)
  fs.writeFileSync(path.join(dir, 'settings.toml'), `endpoint = '${web}/docs/toml'\n`)
  const { app, page } = await launchElectron([index], {
    preferences: { language: 'en', defaultOpenMode: 'read', urlPreviewWhitelist: [`${web}/docs/*`] },
    suppressErrorDialog: true
  })
  try {
    await mockWebResponses(app, {
      [`${web}/docs/json`]: { status: 200, html: '<main><p id="details">JSON endpoint</p></main>' },
      [`${web}/docs/yaml`]: { status: 200, html: '<main><p>YAML endpoint</p></main>' },
      [`${web}/docs/toml`]: { status: 200, html: '<main><p>TOML endpoint</p></main>' },
      [`${web}/private`]: { status: 200, html: '<main><p>Blocked content</p></main>' }
    })
    for (const name of ['JSON', 'YAML', 'TOML']) {
      await page.keyboard.press('Escape')
      await rest(page, name)
      const urls = panes(page).first().locator('.link-preview-url')
      await expect(urls).toHaveCount(name === 'JSON' ? 2 : 1)
      await urls.first().hover()
      const preview = panes(page).nth(1)
      await expect(preview).toContainText(`${name} endpoint`)
      await expect(preview.getByRole('button', { name: 'Open' })).toBeVisible()

      if (name === 'JSON') {
        await expect(preview.locator('.link-preview-target')).toHaveText(`${web}/docs/json#details`)
        await panes(page).first().locator('.link-preview-header').hover()
        await expect(panes(page)).toHaveCount(1)
        await urls.last().hover()
        await expect(page.locator('.link-card').getByRole('button', { name: 'Open' })).toBeVisible()
        await expect(panes(page)).toHaveCount(1)
      }
    }
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('hover panes fit their content inside the docked side panes', async() => {
  test.setTimeout(90000)
  const web = 'https://preview-fixture.example'
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-preview-width-'))
  fs.writeFileSync(path.join(dir, 'index.md'),
    `# Index\n\n[Short](short.md) · [Wide](wide.toml) · [Short web](${web}/short) · [Wide web](${web}/wide)\n`)
  fs.writeFileSync(path.join(dir, 'short.md'), 'A short note.\n')
  fs.writeFileSync(
    path.join(dir, 'wide.toml'),
    Array.from({ length: 60 }, (_, i) => `item${i} = "${'0123456789'.repeat(35)}"\n`).join('')
  )
  const { app, page } = await launchElectron([path.join(dir, 'index.md')], {
    preferences: {
      language: 'en', defaultOpenMode: 'read', followSystemTheme: false, theme: 'graphite',
      urlPreviewWhitelist: [`${web}/*`]
    },
    windowLayout: { showSideBar: true },
    suppressErrorDialog: true
  })
  try {
    await mockWebResponses(app, {
      [`${web}/short`]: { status: 200, html: '<main><p>A short web note.</p></main>' },
      [`${web}/wide`]: { status: 200, html: '<main><pre>' + ('Wide web line '.repeat(40) + '\n').repeat(60) + '</pre></main>' }
    })
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1536, 850))
    await clickMenuById(app, 'contentsPaneRight')
    await waitForEditor(page)
    await expect(page.locator('.side-bar')).toBeVisible()
    await expect(page.locator('.document-outline.is-expanded.is-right')).toBeVisible()

    const size = () => page.evaluate(() => {
      const bounds = (selector: string) => {
        const element = document.querySelector(selector)
        if (!element) throw new Error(`Missing ${selector}`)
        const { width, left, right } = element.getBoundingClientRect()
        return { width, left, right }
      }
      return { pane: bounds('.link-preview'), area: bounds('.document-body'), page: bounds('.editor-component .mu-container') }
    })

    await rest(page, 'Short')
    await expect(panes(page).first()).toContainText('A short note.')
    const short = await size()
    await page.keyboard.press('Escape')
    await rest(page, 'Wide')
    const pane = panes(page).first()
    await expect(pane.locator('.token.property').first()).toBeVisible()
    const wide = await size()

    const scrolled = await pane.locator('.link-preview-body').evaluate((body) => {
      body.scrollLeft = body.scrollWidth
      const pane = body.closest('.link-preview')
      const text = body.querySelector('.link-preview-text')
      if (!pane || !text) throw new Error('Missing text preview surface')
      return {
        offset: body.scrollLeft,
        textWidth: text.getBoundingClientRect().width,
        scrollWidth: body.scrollWidth,
        surface: getComputedStyle(pane).backgroundColor,
        track: getComputedStyle(body, '::-webkit-scrollbar').backgroundColor,
        corner: getComputedStyle(body, '::-webkit-scrollbar-corner').backgroundColor,
        text: getComputedStyle(text).backgroundColor,
        horizontalOverscroll: getComputedStyle(body).overscrollBehaviorX
      }
    })

    expect(short.pane.width).toBeLessThan(short.page.width)
    expect(wide.pane.width).toBeGreaterThan(wide.page.width)
    expect(wide.pane.width).toBeGreaterThanOrEqual(wide.area.width - 34)
    expect(wide.pane.left).toBeGreaterThanOrEqual(wide.area.left)
    expect(wide.pane.right).toBeLessThanOrEqual(wide.area.right)
    expect(scrolled.offset).toBeGreaterThan(0)
    expect(scrolled.textWidth).toBeGreaterThanOrEqual(scrolled.scrollWidth - 1)
    expect([scrolled.track, scrolled.corner, scrolled.text]).toEqual(Array(3).fill(scrolled.surface))
    expect(scrolled.horizontalOverscroll).toBe('none')

    await pane.locator('.link-preview-header').hover()
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1320, 850))
    await expect.poll(async() => {
      const { pane, area } = await size()
      return Math.abs(pane.width - (area.width - 32))
    }).toBeLessThanOrEqual(1)
    expect((await size()).pane.width).toBeLessThan(wide.pane.width)

    await page.keyboard.press('Escape')
    await rest(page, 'Short web')
    await expect(pane).toContainText('A short web note.')
    const shortWeb = await size()
    expect(shortWeb.pane.width).toBeLessThan(shortWeb.page.width)
    for (const contentsSide of ['right', 'left']) {
      await page.keyboard.press('Escape')
      if (contentsSide === 'left') {
        await clickMenuById(app, 'filePaneRight')
        await clickMenuById(app, 'contentsPaneLeft')
        await expect(page.locator('.side-bar.is-right')).toBeVisible()
        await expect(page.locator('.document-outline.is-expanded:not(.is-right)')).toBeVisible()
      }
      await rest(page, 'Wide web')
      await expect(pane.locator('.link-preview-web')).toBeVisible()
      await expect.poll(async() => {
        const { pane, area } = await size()
        return Math.abs(pane.width - (area.width - 32))
      }).toBeLessThanOrEqual(1)
      const wideWeb = await size()
      expect(wideWeb.pane.left).toBeGreaterThanOrEqual(wideWeb.area.left)
      expect(wideWeb.pane.right).toBeLessThanOrEqual(wideWeb.area.right)
      expect(await pane.locator('.link-preview-body').evaluate(body => body.scrollHeight > body.clientHeight)).toBe(true)
    }
    await expectNoRendererErrors(app)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a large Mermaid hover preview fills the available width and scrolls vertically', async() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-preview-diagram-'))
  const indexPath = path.join(dir, 'index.md')
  fs.writeFileSync(indexPath, [
    '# Index', '', '```mermaid', 'flowchart TD', 'A[Open large chart]',
    'click A href "./chart.md#graph"', '```', ''
  ].join('\n'))
  const branches = Array.from({ length: 10 }, (_, i) => `Start --> B${i}[Review branch ${i + 1}]`)
  const steps = Array.from({ length: 20 }, (_, i) => `S${i}[Review step ${i + 1}]`)
  fs.writeFileSync(path.join(dir, 'chart.md'), [
    '## Graph', '', '```mermaid', 'flowchart TD', ...branches,
    ['Start', ...steps, 'Finish'].join(' --> '), '```', ''
  ].join('\n'))
  const { app, page } = await launchElectron([indexPath], {
    preferences: { defaultOpenMode: 'read' }, suppressErrorDialog: true
  })
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 850))
    await page.locator('.editor-component .mu-diagram-preview a.mu-diagram-link').hover()
    const pane = panes(page).first()
    const chart = pane.locator('.mu-diagram-preview > svg')
    await expect(chart).toBeVisible()
    const measure = () => pane.evaluate((element) => {
      const body = element.querySelector('.link-preview-body')
      const svg = body?.querySelector('.mu-diagram-preview > svg')
      const area = document.querySelector('.document-body')
      if (!body || !svg || !area) throw new Error('Missing Mermaid preview layout')
      const preview = element.getBoundingClientRect()
      const bounds = area.getBoundingClientRect()
      return {
        paneWidth: preview.width,
        areaWidth: bounds.width,
        chartWidth: svg.getBoundingClientRect().width,
        bodyWidth: body.clientWidth,
        verticalOverflow: body.scrollHeight - body.clientHeight,
        horizontalOverflow: body.scrollWidth - body.clientWidth
      }
    })
    await expect.poll(async() => {
      const { paneWidth, areaWidth } = await measure()
      return Math.abs(paneWidth - (areaWidth - 32))
    }).toBeLessThanOrEqual(1)
    const size = await measure()
    expect(size.chartWidth).toBeGreaterThan(size.bodyWidth * 0.85)
    expect(size.verticalOverflow).toBeGreaterThan(0)
    expect(size.horizontalOverflow).toBeLessThanOrEqual(1)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('scrolling the document moves the preview window and keeps its contents in place', async() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-preview-scroll-'))
  const indexPath = path.join(dir, 'index.md')
  fs.writeFileSync(indexPath, [
    '# Index', ...Array(5).fill('Before the link'), '[Preview](preview.md)', ...Array(40).fill('After the link')
  ].join('\n\n'))
  fs.writeFileSync(path.join(dir, 'preview.md'), Array(40).fill('Preview content').join('\n\n'))
  const { app, page } = await launchElectron([indexPath], { preferences: { defaultOpenMode: 'read' } })
  try {
    const link = editorLink(page, 'Preview')
    await link.hover()
    const pane = panes(page).first()
    const body = pane.locator('.link-preview-body')
    await expect(body).toContainText('Preview content')
    await body.evaluate(element => { element.scrollTop = 90 })

    const measure = async() => {
      const [source, preview] = await Promise.all([link.boundingBox(), pane.boundingBox()])
      if (!source || !preview) throw new Error('Missing preview or source link')
      return { linkTop: source.y, paneTop: preview.y, innerScroll: await body.evaluate(element => element.scrollTop) }
    }
    const before = await measure()
    expect(before.innerScroll).toBeGreaterThan(0)
    await page.mouse.wheel(0, 120)
    await expect.poll(async() => (await measure()).linkTop).toBeLessThan(before.linkTop - 50)
    await page.waitForTimeout(600)

    const after = await measure()
    expect(after.paneTop - before.paneTop).toBeCloseTo(after.linkTop - before.linkTop, 0)
    expect(after.innerScroll).toBe(before.innerScroll)
    await page.mouse.move(1, 1)
    await expect(panes(page)).toHaveCount(0)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('pressing a link cancels its pending hover preview and releasing follows it', async() => {
  const dir = writeDocs()
  const { app, page } = await launchElectron([path.join(dir, 'index.md')], {
    preferences: { defaultOpenMode: 'read' }
  })
  try {
    await waitForEditor(page)
    await page.clock.install()
    await rest(page, 'the flow')
    await page.clock.fastForward(750)
    await expect(panes(page)).toHaveCount(0)
    await page.mouse.down()
    await page.clock.fastForward(1000)
    await expect(panes(page)).toHaveCount(0)
    await page.mouse.up()
    await expect(page.locator('.editor-component')).toContainText('Intro text.')
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

for (const mode of ['read', 'edit'] as const) {
  test(`metadata keys and values open the document link preview (${mode})`, async() => {
    const dir = writeDocs()
    const source = path.join(dir, 'metadata.md')
    fs.mkdirSync(path.join(dir, 'reference files'))
    fs.copyFileSync(path.join(dir, 'flows', 'prepare.md'), path.join(dir, 'reference files', 'prepare.md'))
    fs.writeFileSync(source, '---\nsubstitutions:\n  ./reference files/prepare.md#harness-flow: "**[Next][next]**"\n---\n\n# Metadata\n\n[next]: flows/next.md\n')
    const { app, page } = await launchElectron([source], {
      preferences: { language: 'en', defaultOpenMode: mode, frontmatterCollapsed: false }
    })
    try {
      await waitForEditor(page)
      const metadata = page.locator('.editor-component .mu-frontmatter-preview')
      const keyLink = metadata.locator('th .mu-frontmatter-link')
      const valueLink = metadata.locator('td[data-path] > .mu-frontmatter-link')
      for (const link of [keyLink, valueLink]) {
        const cellColor = await link.locator('..').evaluate(cell => getComputedStyle(cell).color)
        await expect(link).toHaveCSS('color', cellColor)
        await expect(link).toHaveCSS('text-decoration-line', 'none')
      }

      await keyLink.hover()
      await expect(panes(page).getByText('Flow text')).toBeVisible()
      await expect(panes(page).getByText('Intro text.')).toBeHidden()
      await page.mouse.move(1, 1)
      await expect(panes(page)).toHaveCount(0)

      await valueLink.hover()
      await expect(panes(page).getByText('Next text.')).toBeVisible()
    } finally {
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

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
      // A narrow section needs less room than the page holding its link.
      const sizes = await page.evaluate(() => {
        const rect = (selector: string) => document.querySelector(selector)?.getBoundingClientRect()
        return { pane: rect('.link-preview'), page: rect('.editor-component .mu-container'), view: window.innerHeight }
      })
      expect(sizes.pane?.width ?? 0).toBeLessThan(sizes.page?.width ?? 0)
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

      // A numbered fragment previews the matching section of the same document.
      await rest(page, 'local')
      await expect(panes(page)).toHaveCount(1, { timeout: 4000 })
      await expect(pane.getByText('Third template.')).toBeVisible()
      await expect(pane.getByText('First template.')).toBeHidden()
      await expect(pane.getByText('Second template.')).toBeHidden()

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
