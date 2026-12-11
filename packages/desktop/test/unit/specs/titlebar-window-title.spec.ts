import { describe, it, expect } from 'vitest'
import { buildWindowTitle } from '@/components/titleBar/windowTitle'

// KDE task switcher plugins that show application names derive them from the
// trailing "- AppName" of the window title; without it Prosiform Studio showed "1" for
// "Untitled-1".
describe('buildWindowTitle', () => {
  describe('on Linux/Windows', () => {
    it('appends the app name to the filename', () => {
      expect(buildWindowTitle('Untitled-1', '', false)).toBe('Untitled-1 - Prosiform Studio')
    })

    it('appends the app name after the project name', () => {
      expect(buildWindowTitle('notes.md', 'myproject', false)).toBe(
        'notes.md - myproject - Prosiform Studio'
      )
    })

    it('shows the project name when no file is open', () => {
      expect(buildWindowTitle('', 'myproject', false)).toBe('myproject - Prosiform Studio')
    })

    it('falls back to the app name when nothing is open', () => {
      expect(buildWindowTitle(undefined, '', false)).toBe('Prosiform Studio')
    })
  })

  describe('on macOS', () => {
    it('keeps the document-only title', () => {
      expect(buildWindowTitle('notes.md', 'myproject', true)).toBe('notes.md - myproject')
      expect(buildWindowTitle('Untitled-1', '', true)).toBe('Untitled-1')
      expect(buildWindowTitle(undefined, '', true)).toBe('')
    })
  })
})
