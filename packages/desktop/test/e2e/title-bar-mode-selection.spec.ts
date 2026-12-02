import { expect, test, type Page } from '@playwright/test'
import { launchWithMarkdown } from './helpers'

const MODES = ['Reading Mode', 'WYSIWYG Editing', 'Source Code Mode', 'Source and Preview']

const modeButton = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) })

const pressedModes = (page: Page) =>
  Promise.all(MODES.map(async(name) => [name, await modeButton(page, name).getAttribute('aria-pressed')] as const))
    .then((states) => states.filter(([, pressed]) => pressed === 'true').map(([name]) => name))

test('the title bar always shows exactly one document mode as selected', async() => {
  const { app, page } = await launchWithMarkdown('# Modes\n\nText.\n', { preferences: { language: 'en' } })
  const select = async(name: string, expected: string): Promise<void> => {
    await modeButton(page, name).click()
    await expect.poll(() => pressedModes(page)).toEqual([expected])
  }
  try {
    await expect.poll(() => pressedModes(page)).toEqual(['WYSIWYG Editing'])
    // Choosing the selected mode again keeps it.
    await select('WYSIWYG Editing', 'WYSIWYG Editing')
    await select('Source Code Mode', 'Source Code Mode')
    await select('WYSIWYG Editing', 'WYSIWYG Editing')
    await expect(page.locator('.source-code')).toHaveCount(0)
    await select('Source and Preview', 'Source and Preview')
    await select('WYSIWYG Editing', 'WYSIWYG Editing')
    await expect(page.locator('.split-preview')).toHaveCount(0)
    await select('Reading Mode', 'Reading Mode')
    await select('WYSIWYG Editing', 'WYSIWYG Editing')
    await expect(page.locator('.editor-component [contenteditable="true"]').first()).toBeVisible()

    // Switching Source or Reading off falls back to WYSIWYG editing rather than to no mode.
    await select('Source Code Mode', 'Source Code Mode')
    await select('Source Code Mode', 'WYSIWYG Editing')
    await select('Reading Mode', 'Reading Mode')
    await select('Reading Mode', 'WYSIWYG Editing')
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
