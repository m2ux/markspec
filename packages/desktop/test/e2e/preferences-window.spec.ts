import { expect, test } from '@playwright/test'
import en from '../../static/locales/en.json'
import type { ElectronApplication, Page } from 'playwright'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expectNoRendererErrors, launchWithMarkdown } from './helpers'

const openSettings = async(app: ElectronApplication, editor: Page): Promise<Page> => {
  const opened = app.waitForEvent('window')
  await editor.evaluate(() => window.electron.ipcRenderer.send('mt::open-setting-window'))
  const settings = await opened
  await expect(settings.locator('.pref-general h4')).toBeVisible()
  await expect(settings.locator('.pref-sidebar input')).toBeVisible()
  return settings
}

const closeSettings = async(app: ElectronApplication, settings: Page): Promise<void> => {
  const window = await app.browserWindow(settings)
  const closed = settings.waitForEvent('close')
  await window.evaluate(window => window.close())
  await closed
}

const preferences = async(app: ElectronApplication): Promise<Record<string, unknown>> => {
  const directory = await app.evaluate(({ app }) => app.getPath('userData'))
  return JSON.parse(readFileSync(join(directory, 'preferences.json'), 'utf8'))
}

test('the full settings window indexes searchable controls without renderer exceptions', async() => {
  const { app, page } = await launchWithMarkdown('# Preferences\n', {
    preferences: { language: 'en', autoSave: false },
    suppressErrorDialog: true
  })
  try {
    const settings = await openSettings(app, page)
    await settings.locator('.pref-sidebar input').fill('auto')
    await expect(settings.locator('.pref-autocomplete li').first()).toBeVisible()
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('settings search focuses the exact control, including repeated selections', async() => {
  const { app, page } = await launchWithMarkdown('# Search preferences\n', {
    preferences: { language: 'en' }, suppressErrorDialog: true
  })
  try {
    const settings = await openSettings(app, page)
    const search = settings.locator('.pref-sidebar input')
    for (let attempt = 0; attempt < 2; attempt++) {
      await search.fill('editorLineWidth')
      await settings.locator('.pref-autocomplete').getByText(en.preferences.editor.textEditor.maxWidth, { exact: true }).click()
      await expect(settings.locator('#setting-editorLineWidth')).toBeFocused()
      await expect(settings.locator('#setting-editorLineWidth input')).toBeVisible()
      // Autocomplete defers blur handling; finish closing before the next search.
      await expect(settings.locator('.pref-autocomplete')).toBeHidden()
    }
    await search.fill('imageRelativeDirectoryName')
    await settings.locator('.pref-autocomplete').getByText(en.preferences.image.folderSetting.relativeFolderName, { exact: true }).click()
    await expect(settings.locator('#setting-imageRelativeDirectoryName')).toBeFocused()
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('bundle output settings validate and persist a path template', async() => {
  const { app, page } = await launchWithMarkdown('# Bundle settings\n', {
    preferences: { language: 'en' }, suppressErrorDialog: true
  })
  try {
    const settings = await openSettings(app, page)
    const row = settings.locator('#setting-bundleOutputRoot')
    const input = row.getByRole('textbox', { name: 'Bundle output root' })
    await expect(input).toHaveAttribute('placeholder', tmpdir())
    await input.fill(join(tmpdir(), '{unknown}'))
    await row.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(row.getByRole('alert')).toContainText('Unknown bundle path placeholder')

    const template = join(tmpdir(), '{sourceFolder}', '{link}', '{dateTime}')
    await input.fill(template)
    await row.getByRole('button', { name: 'Save', exact: true }).click()
    await expect.poll(async() => (await preferences(app)).bundleOutputRoot).toBe(template)
    await closeSettings(app, settings)
    const reopened = await openSettings(app, page)
    await expect(reopened.getByRole('textbox', { name: 'Bundle output root' })).toHaveValue(template)
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('unified search finds shortcuts before their page opens and reveals their functional group', async() => {
  const { app, page } = await launchWithMarkdown('# Shortcut search\n', {
    preferences: { language: 'en' }, suppressErrorDialog: true
  })
  try {
    const settings = await openSettings(app, page)
    await settings.locator('.pref-sidebar input').fill('file.save')
    await settings.locator('.pref-autocomplete li').first().click()
    const command = settings.locator('[id="setting-keybinding-file.save"]')
    await expect(command).toBeFocused()
    await expect(settings.getByRole('region', { name: 'File', exact: true }).locator('[id="setting-keybinding-file.save"]')).toBeVisible()
    await expect(settings.locator('.pref-keybindings input:not([type="hidden"]):visible')).toHaveCount(0)
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('shortcut conflict notices name and reveal the command occupying the binding', async() => {
  const { app, page } = await launchWithMarkdown('# Conflicting shortcuts\n', {
    preferences: { language: 'en' }, suppressErrorDialog: true
  })
  try {
    const settings = await openSettings(app, page)
    await settings.locator('.pref-sidebar input').fill('file.save')
    await settings.locator('.pref-autocomplete li').first().click()
    const row = settings.locator('[id="setting-keybinding-file.save"]').locator('xpath=ancestor::li')
    await row.getByRole('button', { name: 'Edit shortcut for Save', exact: true }).click()
    const recorder = settings.locator('.shortcut-recorder')
    await recorder.press(process.platform === 'darwin' ? 'Meta+O' : 'Control+O')
    const notice = settings.locator('.mt-notification')
    await expect(notice.locator('.mt-notification__text')).toContainText('Open')
    await notice.getByRole('button', { name: /^View / }).click()
    await expect(settings.locator('[id="setting-keybinding-file.open-file"]')).toBeFocused()
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('theme picker keeps fixed and system theme choices separate and preserves custom CSS', async() => {
  const { app, page } = await launchWithMarkdown('# Theme choices\n', {
    preferences: {
      language: 'en', theme: 'light', followSystemTheme: false,
      lightModeTheme: 'light', darkModeTheme: 'dark', customCss: '/* retained */'
    }, suppressErrorDialog: true
  })
  try {
    const settings = await openSettings(app, page)
    await settings.getByRole('button', { name: 'Appearance', exact: true }).click()
    await settings.locator('#setting-theme .selected-theme').click()
    await expect(settings.locator('.theme-option')).toHaveCount(34)
    await settings.getByRole('textbox', { name: 'Search themes', exact: true }).fill('Dracula')
    await expect(settings.locator('.theme-option')).toHaveCount(1)
    await settings.getByRole('button', { name: 'Dracula', exact: true }).click()
    await expect.poll(async() => (await preferences(app)).theme).toBe('dracula')
    await expect(page.locator('body')).toHaveClass(/dark/)
    await settings.getByRole('switch', { name: 'Follow system appearance', exact: true }).locator('..').click()
    await settings.locator('#setting-lightModeTheme .selected-theme').click()
    await expect(settings.getByRole('button', { name: 'Dracula', exact: true })).toHaveCount(0)
    await settings.getByRole('button', { name: 'Solarized Light', exact: true }).click()
    await expect.poll(() => preferences(app)).toMatchObject({ lightModeTheme: 'solarized-light', darkModeTheme: 'dark' })
    await settings.locator('#setting-darkModeTheme .selected-theme').click()
    await expect(settings.getByRole('button', { name: 'Solarized Light', exact: true })).toHaveCount(0)
    await settings.getByRole('button', { name: 'Nord', exact: true }).click()
    await expect.poll(() => preferences(app)).toMatchObject({ lightModeTheme: 'solarized-light', darkModeTheme: 'nord' })
    await settings.locator('.pref-sidebar input').fill('customCss')
    await settings.locator('.pref-autocomplete li').first().click()
    await expect(settings.locator('#setting-customCss')).toHaveAttribute('open', '')
    await expect(settings.locator('.custom-css-input')).toHaveValue('/* retained */')
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('Pandoc and PicGo share explicit checking, found, missing and failed states', async() => {
  const { app, page } = await launchWithMarkdown('# Command detection\n', {
    preferences: { language: 'en', imageInsertAction: 'upload' }, suppressErrorDialog: true
  })
  try {
    const probes = await app.evaluateHandle(({ ipcMain }) => {
      const state = {
        picgo: false,
        pandoc: null as string | null,
        fail: false,
        block: false,
        release: undefined as ((found: boolean) => void) | undefined
      }
      ipcMain.removeHandler('mt::pandoc::command')
      ipcMain.handle('mt::pandoc::command', () => ({ command: state.pandoc }))
      ipcMain.removeHandler('mt::cmd::exists')
      ipcMain.handle('mt::cmd::exists', (_event, name: string) => {
        if (name !== 'picgo') return true
        if (state.fail) throw new Error('Simulated command detection failure')
        if (state.block) return new Promise<boolean>(resolve => { state.release = resolve })
        return state.picgo
      })
      return state
    })
    const settings = await openSettings(app, page)
    await settings.getByRole('button', { name: 'Images & export', exact: true }).click()
    const pandoc = settings.locator('.pref-general .command-detection')
    const picgo = settings.locator('.picgo .command-detection')
    await expect(pandoc).toHaveAttribute('data-state', 'not-found')
    await expect(picgo).toHaveAttribute('data-state', 'not-found')
    await probes.evaluate(state => { state.picgo = true; state.pandoc = '/test/pandoc'; state.block = true })
    await picgo.getByRole('button', { name: 'Check again', exact: true }).click()
    await expect(picgo).toHaveAttribute('data-state', 'checking')
    await expect(picgo.getByRole('status')).toHaveText('Checking…')
    await expect(picgo.getByRole('button')).toBeDisabled()
    await probes.evaluate(state => { state.block = false; state.release?.(state.picgo) })
    await expect(picgo).toHaveAttribute('data-state', 'found')
    await pandoc.getByRole('button', { name: 'Check again', exact: true }).click()
    await expect(pandoc).toHaveAttribute('data-state', 'found')
    await expect(pandoc.getByRole('status')).toContainText('/test/pandoc')
    await probes.evaluate(state => { state.fail = true })
    await picgo.getByRole('button', { name: 'Check again', exact: true }).click()
    await expect(picgo).toHaveAttribute('data-state', 'failed')
    await settings.locator('.debug-info summary').click()
    await expect(settings.locator('.debug-info pre')).toContainText('Simulated command detection failure')
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('uploader keeps its complete offline guide and persists a custom script', async() => {
  const { app, page } = await launchWithMarkdown('# Uploader settings\n', {
    preferences: { language: 'en', imageInsertAction: 'path' }, suppressErrorDialog: true
  })
  try {
    let settings = await openSettings(app, page)
    await settings.locator('.pref-sidebar input').fill('imageUploader')
    await settings.locator('.pref-autocomplete li').first().click()
    const guide = settings.locator('.uploader-guide')
    await expect(guide).not.toHaveAttribute('open', '')
    await guide.locator('summary').click()
    await expect(guide.locator('code').filter({ hasText: 'picgo set uploader' })).toBeVisible()
    await expect(guide.locator('code').filter({ hasText: 'picgo config' })).toBeVisible()
    await settings.locator('#setting-imageUploader .el-select__wrapper').click()
    await settings.getByRole('option', { name: 'CLI Script', exact: true }).click()
    const script = settings.locator('#setting-cliScript input')
    await script.fill(process.execPath)
    const dataDirectory = await app.evaluate(({ app }) => app.getPath('userData'))
    const savedScript = () => JSON.parse(readFileSync(join(dataDirectory, 'dataCenter.json'), 'utf8')).cliScript
    await expect.poll(savedScript).toBe(process.execPath)
    await expect(settings.locator('#setting-imageUploader').getByRole('button', { name: 'Save', exact: true })).toHaveCount(0)
    await expect(settings.locator('#setting-cliScript .el-input__wrapper')).toHaveCSS('height', '36px')
    await expect(settings.locator('#setting-imageUploader .el-select__wrapper')).toHaveCSS('height', '36px')
    await script.fill(join(dataDirectory, 'missing-script'))
    await expect(settings.locator('#setting-cliScript [role="alert"]')).toBeVisible()
    expect(savedScript()).toBe(process.execPath)
    await expect.poll(async() => (await preferences(app)).imageInsertAction).toBe('path')
    await closeSettings(app, settings)
    await expect.poll(() => app.windows().length).toBe(1)
    settings = await openSettings(app, page)
    await settings.locator('.pref-sidebar input').fill('imageUploader')
    await settings.locator('.pref-autocomplete li').first().click()
    await expect(settings.locator('#setting-cliScript input')).toHaveValue(process.execPath)
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('image insertion behavior switches its related settings and preserves search access', async() => {
  const { app, page } = await launchWithMarkdown('# Image settings\n', {
    preferences: { language: 'en', imageInsertAction: 'path' }, suppressErrorDialog: true
  })
  try {
    const settings = await openSettings(app, page)
    await settings.getByRole('button', { name: 'Images & export', exact: true }).click()
    await expect(settings.getByRole('heading', { name: 'Image', exact: true })).toBeVisible()
    const folder = settings.locator('.image-folder')
    const uploader = settings.locator('#setting-imageUploader')
    await expect(folder).toBeVisible()
    await expect(uploader).toHaveCount(0)
    const chooseAction = async(label: string) => {
      await settings.locator('#setting-imageInsertAction .el-select__wrapper').click()
      await settings.getByRole('option', { name: label, exact: true }).click()
    }
    await chooseAction('Upload to cloud')
    await expect(uploader).toBeVisible()
    await expect(folder).toHaveCount(0)
    await expect.poll(async() => (await preferences(app)).imageInsertAction).toBe('upload')
    await settings.locator('.pref-sidebar input').fill('imageRelativeDirectoryBase')
    await settings.locator('.pref-autocomplete li').first().click()
    const copyLocation = settings.locator('#setting-imageRelativeDirectoryBase')
    await expect(copyLocation).toBeFocused()
    await expect(copyLocation.getByRole('combobox', { name: 'Copy image relative to', exact: true })).toBeVisible()
    await expect.poll(async() => (await preferences(app)).imageInsertAction).toBe('upload')
    await chooseAction('Copy to folder')
    await expect(folder).toBeVisible()
    await expect(uploader).toHaveCount(0)
    await chooseAction('Use absolute path')
    await expect(folder).toBeVisible()
    await expect(uploader).toHaveCount(0)
    await settings.locator('.pref-sidebar input').fill('imageUploader')
    await settings.locator('.pref-autocomplete li').first().click()
    await expect(uploader).toBeFocused()
    await expect.poll(async() => (await preferences(app)).imageInsertAction).toBe('path')
    await chooseAction('Copy to folder')
    await expect(uploader).toHaveCount(0)
    await expect(folder).toBeVisible()
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('file-tree rule tags retain glob commas when adding and reopening settings', async() => {
  const { app, page } = await launchWithMarkdown('# Exclusion rules\n', {
    preferences: { language: 'en', treePathExcludePatterns: ['**/{drafts,archive}/**'] },
    suppressErrorDialog: true
  })
  try {
    let settings = await openSettings(app, page)
    await settings.getByRole('button', { name: 'General', exact: true }).click()
    const rules = settings.locator('.exclude-patterns')
    await expect(rules.locator('.el-tag__content')).toHaveText(['**/{drafts,archive}/**'])
    const input = rules.getByRole('textbox', { name: 'New exclusion rule', exact: true })
    await input.fill(' **/{cache,backup}/** ')
    await input.press('Enter')
    await expect.poll(async() => (await preferences(app)).treePathExcludePatterns)
      .toEqual(['**/{drafts,archive}/**', ' **/{cache,backup}/** '])
    await rules.locator('.el-tag__close').first().click()
    await expect.poll(async() => (await preferences(app)).treePathExcludePatterns)
      .toEqual([' **/{cache,backup}/** '])
    await closeSettings(app, settings)
    await expect.poll(() => app.windows().length).toBe(1)
    settings = await openSettings(app, page)
    await settings.locator('.pref-sidebar input').fill('treePathExcludePatterns')
    await settings.locator('.pref-autocomplete li').first().click()
    await expect(settings).toHaveURL(/preference\/general/)
    await expect(settings.locator('#setting-treePathExcludePatterns')).toBeFocused()
    await expect(settings.locator('.exclude-patterns .el-tag__content'))
      .toHaveText([' **/{cache,backup}/** '])
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('web preview whitelist adds, edits and removes exact URLs and path wildcards', async() => {
  const { app, page } = await launchWithMarkdown('# Web previews\n', {
    preferences: { language: 'en' }, suppressErrorDialog: true
  })
  try {
    let settings = await openSettings(app, page)
    const label = en.preferences.general.webPreviews.whitelist
    const address = 'https://example.com/guide?a=1,2'
    const wildcard = 'https://example.com/docs/*'
    const revised = 'https://example.com/guides/*'
    const input = settings.getByRole('textbox', { name: label, exact: true })
    await input.fill('https://*.example.com/')
    await input.press('Enter')
    await expect(settings.locator('#setting-urlPreviewWhitelist [role="alert"]')).toBeVisible()
    await input.fill(address)
    await input.press('Enter')
    await expect.poll(async() => (await preferences(app)).urlPreviewWhitelist).toEqual([address])
    await input.fill(wildcard)
    await input.press('Enter')
    await expect.poll(async() => (await preferences(app)).urlPreviewWhitelist).toEqual([address, wildcard])

    await closeSettings(app, settings)
    settings = await openSettings(app, page)
    let list = settings.locator('#setting-urlPreviewWhitelist')
    await expect(list.locator('.el-tag__content')).toHaveText([address, wildcard])
    const entry = list.getByRole('button', { name: wildcard, exact: true })
    await entry.click()
    const edit = list.getByRole('textbox', { name: 'Edit', exact: true })
    await expect(edit).toBeFocused()
    await expect(edit).toHaveValue(wildcard)
    await edit.fill('https://*.example.com/')
    await edit.press('Enter')
    await expect(list.getByRole('alert')).toBeVisible()
    await edit.press('Escape')
    await expect(entry).toBeVisible()
    await expect.poll(async() => (await preferences(app)).urlPreviewWhitelist).toEqual([address, wildcard])

    await entry.click()
    await edit.fill(revised)
    await edit.press('Enter')
    await expect.poll(async() => (await preferences(app)).urlPreviewWhitelist).toEqual([address, revised])
    await closeSettings(app, settings)
    settings = await openSettings(app, page)
    list = settings.locator('#setting-urlPreviewWhitelist')
    await expect(list.locator('.el-tag__content')).toHaveText([address, revised])
    await list.locator('.el-tag__close').last().click()
    await expect.poll(async() => (await preferences(app)).urlPreviewWhitelist).toEqual([address])
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('the whitelist field and editable tags follow the Settings colour scheme', async() => {
  const rule = 'https://example.com/docs/*'
  const { app, page } = await launchWithMarkdown('# Web preview colours\n', {
    preferences: {
      language: 'en', theme: 'light', followSystemTheme: false,
      urlPreviewWhitelist: [rule], treePathExcludePatterns: ['drafts/**']
    },
    suppressErrorDialog: true
  })
  try {
    const settings = await openSettings(app, page)
    const whitelist = '#setting-urlPreviewWhitelist'
    const colours = (selector: string) => settings.locator(selector).evaluate((row) => {
      const field = row.querySelector('.el-input-tag')
      const tag = row.querySelector('.el-tag')
      const input = row.querySelector('.el-input-tag__input')
      if (!field || !tag || !input) throw new Error('Missing Settings tag field')
      return {
        fieldBackground: getComputedStyle(field).backgroundColor,
        fieldBorder: getComputedStyle(field).boxShadow,
        inputText: getComputedStyle(input).color,
        tagBackground: getComputedStyle(tag).backgroundColor,
        tagText: getComputedStyle(tag).color
      }
    })

    await expect(settings.locator(whitelist).getByRole('button', { name: rule, exact: true })).toBeVisible()
    const light = await colours('.exclude-patterns')
    expect(await colours(whitelist)).toEqual(light)

    await settings.getByRole('button', { name: 'Appearance', exact: true }).click()
    await settings.locator('#setting-theme .selected-theme').click()
    await settings.getByRole('button', { name: 'Dracula', exact: true }).click()
    await settings.getByRole('button', { name: 'General', exact: true }).click()
    await expect.poll(async() => (await colours('.exclude-patterns')).tagText).not.toBe(light.tagText)
    const dark = await colours('.exclude-patterns')
    await expect.poll(() => colours(whitelist)).toEqual(dark)

    await settings.locator(whitelist).getByRole('button', { name: rule, exact: true }).click()
    const editor = settings.locator(whitelist).getByRole('textbox', { name: 'Edit', exact: true })
    await expect(editor).toHaveCSS('color', dark.tagText)
    await expect(editor).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('actual settings clicks persist autosave and language and update the editor', async() => {
  const { app, page, filePath } = await launchWithMarkdown('# Before\n', {
    preferences: { language: 'en', autoSave: false, autoSaveDelay: 1000 },
    suppressErrorDialog: true
  })
  try {
    const settings = await openSettings(app, page)
    await settings.getByRole('button', { name: 'Files & saving', exact: true }).click()
    const autoSave = settings.getByRole('switch', { name: 'Auto save', exact: true })
    await expect(autoSave).not.toBeChecked()
    await autoSave.locator('..').click()
    await expect(autoSave).toBeChecked()
    await expect.poll(async() => (await preferences(app)).autoSave).toBe(true)

    await settings.getByRole('button', { name: 'General', exact: true }).click()
    const language = settings.locator('.pref-select-item').filter({
      has: settings.getByRole('combobox', { name: 'Interface language', exact: true })
    })
    await language.locator('.el-select__wrapper').click()
    await settings.getByRole('option', { name: '简体中文', exact: true }).click()
    await expect(settings.locator('.pref-general h4')).toHaveText('通用')
    await expect.poll(async() => (await preferences(app)).language).toBe('zh-CN')
    await settings.getByRole('button', { name: '文件与保存', exact: true }).click()
    await expect(settings.getByRole('switch', { name: '自动保存', exact: true })).toBeChecked()

    await page.locator('[contenteditable=true]').first().fill('Saved after enabling autosave')
    await expect.poll(() => readFileSync(filePath, 'utf8')).toContain('Saved after enabling autosave')
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})


test('startup settings use shared controls and persist policy, switches and folder selection', async() => {
  const { app, page, filePath } = await launchWithMarkdown('# Startup settings\n', {
    preferences: { language: 'en', autoSave: false },
    suppressErrorDialog: true
  })
  try {
    const settings = await openSettings(app, page)
    await settings.getByRole('button', { name: 'Files & saving', exact: true }).click()
    const startup = settings.locator('.recovery-settings')
    await expect(startup.locator('h6.title')).toHaveText('Startup and recovery')
    await expect(startup.locator('.el-switch')).toHaveCount(3)
    await expect(startup.locator('select')).toHaveCount(0)
    await expect(startup.locator('.startup-directory')).toHaveCount(0)
    await startup.locator('.el-select__wrapper').click()
    await settings.getByRole('option', { name: 'Restore the last active window', exact: true }).click()
    await expect.poll(async() => (await preferences(app)).startUpAction).toBe('restoreLastWindow')
    await expect(startup.locator('.startup-directory')).toHaveCount(0)
    const restoreFiles = startup.getByRole('switch', { name: 'Restore opened files', exact: true })
    await restoreFiles.locator('..').click()
    await expect(restoreFiles).not.toBeChecked()
    await expect.poll(async() => (await preferences(app)).restoreEditors).toBe(false)
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async() => ({ canceled: false, filePaths: [folder] })
    }, dirname(filePath))
    await startup.locator('.el-select__wrapper').click()
    await settings.getByRole('option', { name: 'Open the selected folder', exact: true }).click()
    await expect(startup.locator('.startup-directory')).toBeVisible()
    await startup.getByRole('button', { name: 'Select Folder', exact: true }).click()
    await expect.poll(() => preferences(app)).toMatchObject({
      startUpAction: 'folder', defaultDirectoryToOpen: dirname(filePath), restoreEditors: false
    })
    await expect(startup.locator('.startup-directory')).toContainText(dirname(filePath))
    await startup.locator('.el-select__wrapper').click()
    await settings.getByRole('option', { name: 'New blank document', exact: true }).click()
    await expect(startup.locator('.startup-directory')).toHaveCount(0)
    await expect.poll(() => preferences(app)).toMatchObject({
      startUpAction: 'blank', defaultDirectoryToOpen: dirname(filePath)
    })
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})
