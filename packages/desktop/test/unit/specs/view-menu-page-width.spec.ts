import { describe, it, expect, vi, beforeEach } from 'vitest'
import { type MenuItemConstructorOptions } from 'electron'

const emit = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({
  ipcMain: { on: () => {}, emit, handle: () => {} },
  BrowserWindow: { fromWebContents: () => undefined, getAllWindows: () => [] }
}))
vi.mock('electron-log', () => ({ default: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }))
vi.mock('main_renderer/i18n', () => ({
  t: (key: string, params: Record<string, string> = {}) =>
    params.value ? `${key}:${params.value}` : key
}))

import viewTemplate from 'main_renderer/menu/templates/view'

const keybindings = { getAccelerator: () => undefined }

const find = (
  items: MenuItemConstructorOptions[],
  match: (item: MenuItemConstructorOptions) => boolean
): MenuItemConstructorOptions => {
  const item = items.find(match)
  if (!item) throw new Error('menu item not found')
  return item
}

const click = (item: MenuItemConstructorOptions): void => {
  item.click?.({} as never, undefined, {} as never)
}

const pageWidthMenu = (editorLineWidth: string | undefined): MenuItemConstructorOptions[] => {
  const preferences = { getItem: (key: string) => (key === 'editorLineWidth' ? editorLineWidth : undefined) }
  const view = (viewTemplate as unknown as (kb: unknown, prefs: unknown) => MenuItemConstructorOptions)(
    keybindings,
    preferences
  )
  const items = view.submenu as MenuItemConstructorOptions[]
  return find(items, (item) => item.id === 'pageWidthMenu').submenu as MenuItemConstructorOptions[]
}

const checkedIds = (items: MenuItemConstructorOptions[]): (string | undefined)[] =>
  items.filter((item) => item.checked).map((item) => item.id)

describe('View > Page Width', () => {
  beforeEach(() => emit.mockClear())

  it('checks the theme default when no width is set', () => {
    expect(checkedIds(pageWidthMenu(''))).toEqual(['pageWidthDefault'])
    expect(checkedIds(pageWidthMenu(undefined))).toEqual(['pageWidthDefault'])
  })

  it('checks the preset that matches the saved width', () => {
    expect(checkedIds(pageWidthMenu('120ch'))).toEqual(['pageWidthWide'])
  })

  it('lists a width set in Preferences as its own checked entry', () => {
    const items = pageWidthMenu('900px')

    expect(checkedIds(items)).toEqual(['pageWidthCurrent'])
    expect(find(items, (item) => item.id === 'pageWidthCurrent').label).toBe(
      'menu.view.pageWidthCurrent:900px'
    )
  })

  it('saves the chosen preset as the editor line width', () => {
    click(find(pageWidthMenu(''), (item) => item.id === 'pageWidthFull'))

    expect(emit).toHaveBeenCalledWith('set-user-preference', { editorLineWidth: '100%' })
  })

  it('opens the Appearance preferences for a custom width', () => {
    click(find(pageWidthMenu(''), (item) => item.label === 'menu.view.pageWidthCustom'))

    expect(emit).toHaveBeenCalledWith('app-create-settings-window', 'appearance')
  })

  it('Collapse Metadata by Default reflects and flips the saved preference', () => {
    const viewItems = (frontmatterCollapsed: boolean): MenuItemConstructorOptions[] => {
      const preferences = { getItem: (key: string) => (key === 'frontmatterCollapsed' ? frontmatterCollapsed : undefined) }
      const view = (viewTemplate as unknown as (kb: unknown, prefs: unknown) => MenuItemConstructorOptions)(
        keybindings,
        preferences
      )
      return view.submenu as MenuItemConstructorOptions[]
    }
    const item = find(viewItems(true), (entry) => entry.id === 'frontmatterCollapsedMenuItem')

    expect(item.checked).toBe(true)
    click(item)
    expect(emit).toHaveBeenCalledWith('set-user-preference', { frontmatterCollapsed: false })
  })
})

