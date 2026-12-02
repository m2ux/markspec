import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveLinkPreview } from 'main_renderer/ipc/linkPreview'
import {
  CLOSE_DELAY_MS,
  OPEN_DELAY_MS,
  closeLinkPreviews,
  enterPane,
  hoverLink,
  isPreviewableHref,
  leaveLink,
  leavePane,
  linkPreviewState,
  type LinkPreviewSource
} from '@/services/linkPreview'

describe('isPreviewableHref', () => {
  it('previews fragments, local Markdown files and web pages', () => {
    expect(isPreviewableHref('#section')).toBe(true)
    expect(isPreviewableHref('https://example.com/a')).toBe(true)
    expect(isPreviewableHref('mailto:someone@example.com')).toBe(false)
    expect(isPreviewableHref('flows/prepare.md#harness-flow')).toBe(true)
    expect(isPreviewableHref('<My%20Notes.markdown>')).toBe(true)
    expect(isPreviewableHref('C:/docs/a.md')).toBe(true)
    expect(isPreviewableHref('#')).toBe(false)
    expect(isPreviewableHref('image.png')).toBe(false)
  })
})

describe('resolveLinkPreview', () => {
  let dir: string
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-link-preview-'))
    fs.mkdirSync(path.join(dir, 'flows'))
    fs.writeFileSync(path.join(dir, 'flows', 'prepare.md'), '# Prepare\n')
  })
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

  it('reads the Markdown file a click would open, with its fragment', async() => {
    expect(await resolveLinkPreview('flows/prepare.md#harness-flow', dir)).toEqual({
      kind: 'markdown',
      pathname: path.join(dir, 'flows', 'prepare.md'),
      anchor: 'harness-flow',
      markdown: '# Prepare\n'
    })
  })

  it('reports a missing Markdown file and refuses other targets', async() => {
    expect(await resolveLinkPreview('gone.md#x', dir)).toEqual({ kind: 'missing', pathname: path.join(dir, 'gone.md'), anchor: 'x' })
    expect(await resolveLinkPreview('https://example.com/a.md', dir)).toEqual({ kind: 'unsupported' })
    expect(await resolveLinkPreview('notes.txt.png', dir)).toEqual({ kind: 'unsupported' })
    expect(await resolveLinkPreview('has space.md', dir)).toEqual({ kind: 'unsupported' })
  })
})

describe('link preview panes', () => {
  const element = (name: string) => {
    const node = document.createElement('a')
    node.textContent = name
    document.body.append(node)
    return node
  }
  const source = (level: number, markdown = '# Top\n\n## Section\n'): LinkPreviewSource => ({
    level,
    pathname: '/docs/index.md',
    markdown: () => markdown
  })
  const hover = (level: number, node: Element, href: string) => hoverLink(source(level), { href, title: '', element: node })

  beforeEach(() => {
    vi.useFakeTimers()
    Object.assign(window, {
      path: path.posix,
      electron: {
        ipcRenderer: {
          invoke: vi.fn(async(_channel: string, href: string, dirname: string) => ({
            kind: 'markdown',
            pathname: path.posix.join(dirname, href.split('#')[0]),
            anchor: href.split('#')[1] ?? '',
            markdown: `# ${href}\n`
          }))
        }
      }
    })
  })
  afterEach(() => {
    closeLinkPreviews()
    vi.useRealTimers()
    document.body.replaceChildren()
  })

  it('opens a pane once the pointer has rested on a link, and not for a passing pointer', async() => {
    const passing = element('passing')
    hover(-1, passing, 'a.md')
    await vi.advanceTimersByTimeAsync(OPEN_DELAY_MS - 1)
    leaveLink(passing)
    await vi.advanceTimersByTimeAsync(OPEN_DELAY_MS)
    expect(linkPreviewState.panes).toHaveLength(0)

    const resting = element('resting')
    hover(-1, resting, 'flows/b.md#step')
    await vi.advanceTimersByTimeAsync(OPEN_DELAY_MS)
    expect(linkPreviewState.panes).toHaveLength(1)
    expect(linkPreviewState.panes[0]).toMatchObject({
      href: 'flows/b.md#step',
      pathname: '/docs/flows/b.md',
      anchor: 'step',
      status: 'ready'
    })
  })

  it('previews a fragment link from the document it is in', async() => {
    const link = element('section')
    hover(-1, link, '#section')
    await vi.advanceTimersByTimeAsync(OPEN_DELAY_MS)
    expect(linkPreviewState.panes[0]).toMatchObject({ pathname: '/docs/index.md', anchor: 'section', markdown: '# Top\n\n## Section\n' })
    expect(window.electron.ipcRenderer.invoke).not.toHaveBeenCalled()
  })

  it('stacks a pane for a link inside a pane and closes deeper panes when the pointer returns', async() => {
    const first = element('first')
    hover(-1, first, 'a.md')
    await vi.advanceTimersByTimeAsync(OPEN_DELAY_MS)
    leaveLink(first)
    enterPane(0)
    const inner = element('inner')
    hover(0, inner, 'b.md')
    await vi.advanceTimersByTimeAsync(OPEN_DELAY_MS)
    expect(linkPreviewState.panes.map((pane) => pane.href)).toEqual(['a.md', 'b.md'])

    // Moving from the inner link into the pane it opened keeps both.
    leaveLink(inner)
    leavePane(0)
    enterPane(1)
    await vi.advanceTimersByTimeAsync(CLOSE_DELAY_MS * 2)
    expect(linkPreviewState.panes).toHaveLength(2)

    // Back in the first pane, the pane opened from it closes after a moment.
    leavePane(1)
    enterPane(0)
    await vi.advanceTimersByTimeAsync(CLOSE_DELAY_MS)
    expect(linkPreviewState.panes.map((pane) => pane.href)).toEqual(['a.md'])

    // Leaving every pane closes the rest.
    leavePane(0)
    await vi.advanceTimersByTimeAsync(CLOSE_DELAY_MS)
    expect(linkPreviewState.panes).toHaveLength(0)
  })

  it('keeps a pane while the pointer crosses from its link into it', async() => {
    const link = element('link')
    hover(-1, link, 'a.md')
    await vi.advanceTimersByTimeAsync(OPEN_DELAY_MS)
    leaveLink(link)
    await vi.advanceTimersByTimeAsync(CLOSE_DELAY_MS - 50)
    enterPane(0)
    await vi.advanceTimersByTimeAsync(CLOSE_DELAY_MS)
    expect(linkPreviewState.panes).toHaveLength(1)
  })

  it('opens a card for a web link without reading a file', async() => {
    hover(-1, element('web'), 'https://example.com/docs')
    await vi.advanceTimersByTimeAsync(OPEN_DELAY_MS)
    expect(linkPreviewState.panes[0]).toMatchObject({ status: 'external', href: 'https://example.com/docs' })
    expect(window.electron.ipcRenderer.invoke).not.toHaveBeenCalled()
  })

  it('ignores relative links in an unsaved document and targets it cannot preview', async() => {
    hoverLink({ level: -1, pathname: null, markdown: () => '' }, { href: 'a.md', title: '', element: element('unsaved') })
    hover(-1, element('mail'), 'mailto:someone@example.com')
    await vi.advanceTimersByTimeAsync(OPEN_DELAY_MS * 2)
    expect(linkPreviewState.panes).toHaveLength(0)
  })
})
