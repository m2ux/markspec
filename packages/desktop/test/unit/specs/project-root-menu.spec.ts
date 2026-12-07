import { describe, expect, it, vi } from 'vitest'
const popup = vi.hoisted(() => vi.fn())
vi.mock('@/contextMenu/popupMenu', () => ({ popupContextMenu: popup }))
import { showContextMenu, showHomeContextMenu, showRootContextMenu } from '@/contextMenu/sideBar'
import type { ContextMenuItem } from '@/contextMenu/popupMenu'

const hiddenFiles = { checked: true, toggle: vi.fn() }

describe('sidebar context menu trigger', () => {
  it('opens the menu once after the right button is released', () => {
    popup.mockClear()
    showContextMenu(new MouseEvent('contextmenu', { button: 2, buttons: 2, clientX: 10, clientY: 12 }), false)
    expect(popup).not.toHaveBeenCalled()

    window.dispatchEvent(new MouseEvent('mouseup', { button: 2, clientX: 14, clientY: 16 }))
    expect(popup).toHaveBeenCalledExactlyOnceWith(expect.any(Array), { x: 14, y: 16 })
  })

  it('offers Set as Home only for folder rows', () => {
    const position = { clientX: 10, clientY: 12 }
    showContextMenu(position, false)
    expect(popup.mock.lastCall?.[0]).not.toContainEqual(expect.objectContaining({ label: 'Set as Home' }))

    showContextMenu(position, false, '/notes')
    expect(popup.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({ label: 'Set as Home' }))
    expect(popup.mock.lastCall?.[0]).not.toContainEqual(expect.objectContaining({ label: 'Reset Home to Default' }))
  })

  it('offers Home history and reset before and after opening its folder', () => {
    const position = { clientX: 10, clientY: 12 }
    const reset = { label: 'Reset Home to Default' }
    const previous = { label: 'Previous Home' }
    const home = { resetEnabled: true, previousEnabled: true }
    showHomeContextMenu(position, { resetEnabled: false, previousEnabled: false }, hiddenFiles)
    expect(popup.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({ ...reset, enabled: false }))
    expect(popup.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({ ...previous, enabled: false }))
    showHomeContextMenu(position, home, hiddenFiles)
    expect(popup.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({ ...reset, enabled: true }))
    expect(popup.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({ ...previous, enabled: true }))
    showRootContextMenu(position, false, true, vi.fn(), vi.fn(), { hiddenFiles, home })
    expect(popup.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({ ...reset, enabled: true }))
    expect(popup.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({ ...previous, enabled: true }))
  })

  it('offers a native checkbox for hidden files on Home and folder rail menus', () => {
    const position = { clientX: 10, clientY: 12 }
    const checkbox = { label: 'Show Hidden Files', type: 'checkbox' }
    showHomeContextMenu(position, { resetEnabled: false, previousEnabled: false }, hiddenFiles)
    expect(popup.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({ ...checkbox, checked: true }))

    showRootContextMenu(position, false, true, vi.fn(), vi.fn(), {
      hiddenFiles: { ...hiddenFiles, checked: false }
    })
    const items = popup.mock.lastCall?.[0] as ContextMenuItem[]
    const option = items.find(item => item.label === checkbox.label)
    expect(option).toMatchObject({ ...checkbox, checked: false })
    option?.click?.()
    expect(hiddenFiles.toggle).toHaveBeenCalledOnce()
  })
})

describe('root folder context menu (#2222)', () => {
  it('unloads roots without exposing disk deletion, rename or cut', () => {
    const remove = vi.fn()
    showRootContextMenu({ clientX: 1, clientY: 2 }, false, true, remove, vi.fn(), { hiddenFiles })
    const items = popup.mock.lastCall?.[0] as ContextMenuItem[]
    const labels = items.map((item) => item.label)
    expect(labels).toContain('Remove from Sidebar')
    expect(labels).not.toContain('Move to Trash')
    expect(labels).not.toContain('Rename')
    expect(labels).not.toContain('Cut')
    expect(labels).not.toContain('Previous Home')
    items.find((item) => item.label === 'Remove from Sidebar')?.click?.()
    expect(remove).toHaveBeenCalledOnce()
    expect(items.find((item) => item.label === 'Paste')?.enabled).toBe(false)
  })

  it('allows unavailable roots to retry or be removed without offering file creation', () => {
    const retry = vi.fn()
    showRootContextMenu({ clientX: 1, clientY: 2 }, true, false, vi.fn(), retry, { hiddenFiles })
    const items = popup.mock.lastCall?.[0] as ContextMenuItem[]
    expect(items.map((item) => item.label)).not.toContain('New File')
    items.find((item) => item.label === 'Retry')?.click?.()
    expect(retry).toHaveBeenCalledOnce()
  })
})
