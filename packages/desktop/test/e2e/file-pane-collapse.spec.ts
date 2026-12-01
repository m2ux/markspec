import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { clickMenuById, launchElectron } from './helpers'

test('the selected folder icon collapses the file pane, previews it on hover and docks it on click', async() => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-file-pane-collapse-'))
  const folder = path.join(fixture, 'notes')
  fs.mkdirSync(folder)
  fs.writeFileSync(path.join(folder, 'a.md'), '# A\n')
  const { app, page } = await launchElectron([folder], {
    windowLayout: { showSideBar: true },
    preferences: { language: 'en' }
  })
  const pane = page.locator('.side-bar')
  const icon = page.locator('.folder-rail__item[aria-current="true"]')
  const sidebarMenuChecked = (): Promise<boolean | undefined> =>
    app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('sideBarMenuItem')?.checked)
  try {
    await expect(icon).toHaveClass(/is-pane-open/)
    await icon.click()
    await expect(pane).toBeHidden()
    await expect(icon).not.toHaveClass(/is-pane-open/)
    await expect.poll(sidebarMenuChecked).toBe(false)

    // Like the table of contents, the collapsed pane takes no space; only the folder rail remains.
    await expect
      .poll(() => page.locator('.editor-with-tabs').evaluate((el) => Math.round(el.getBoundingClientRect().width - window.innerWidth)))
      .toBe(-48)

    // The pointer is still on the icon after the click, so it leaves before hovering again.
    await page.mouse.move(900, 500)
    await icon.hover()
    await expect(pane).toBeVisible()
    await page.mouse.move(900, 500)
    await expect(pane).toBeHidden()

    // Keyboard: focus reveals the flyout and Escape dismisses it.
    await icon.blur()
    await icon.focus()
    await expect(pane).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(pane).toBeHidden()

    await icon.click()
    await expect(pane).toBeVisible()
    await expect(icon).toHaveClass(/is-pane-open/)
    await expect.poll(sidebarMenuChecked).toBe(true)

    // On the right the flyout opens beside the folder rail at the right edge.
    await clickMenuById(app, 'filePaneRight')
    await icon.click()
    await expect(pane).toBeHidden()
    await page.mouse.move(400, 500)
    await icon.hover()
    await expect(pane).toBeVisible()
    // The flyout slides 8px into place, so wait for it to settle against the folder rail.
    await expect
      .poll(() => pane.evaluate((el) => Math.round(window.innerWidth - el.getBoundingClientRect().right)))
      .toBe(48)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})
