import path from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
import { readBundleChoices, readRequiredChoices, requestedChoiceLabels } from '../../../src/main/bundles/choices'
import { bundleOutputPath, temporaryBundleRoot } from '../../../src/main/bundles/generate'

describe('bundle output paths', () => {
  const base = path.resolve('/tmp', 'bundle-output')

  it('expands project, source folder, filename, link and local time safely', () => {
    const template = path.join(base, '{project}', '{sourceFolder}', '{filename}', '{link}', '{dateTime}')
    const output = bundleOutputPath(
      template, path.join(base, 'Source folder', 'Guide.md'), 'An Entry', '../Click / Me',
      path.join(base, 'My Project'), new Date(2026, 11, 7, 14, 39, 2)
    )
    expect(output).toBe(path.join(base, 'my-project', 'source-folder', 'an-entry', 'click-me', '2026-12-07_14-39-02'))
  })

  it('rejects unknown tokens and relative destinations', () => {
    const args = [path.join(base, 'Guide.md'), 'entry', 'link', null, new Date()] as const
    expect(() => bundleOutputPath(path.join(base, '{unknown}'), ...args)).toThrow('Unknown bundle path placeholder')
    expect(() => bundleOutputPath('bundles/{link}', ...args)).toThrow('absolute')
    expect(bundleOutputPath(base, ...args)).toBe(base)
  })

  it('uses the OS temporary folder when the setting is blank', () => {
    expect(bundleOutputPath(' ', path.join(base, 'Guide.md'), 'entry', 'link', null, new Date())).toBe(tmpdir())
  })

  it('reserves a stable, separate temporary namespace for each profile', () => {
    const first = path.join(base, 'profile-a')
    const second = path.join(base, 'profile-b')
    expect(path.dirname(temporaryBundleRoot(first))).toBe(tmpdir())
    expect(temporaryBundleRoot(first)).toBe(temporaryBundleRoot(first))
    expect(temporaryBundleRoot(first)).not.toBe(temporaryBundleRoot(second))
  })
})

describe('pf choice diagnostics', () => {
  it('shows only the unanswered groups and preserves authored alternative names and descriptions', () => {
    const presets = { groups: [
      { name: 'harness', alternatives: [{ name: 'claude', choice: 'Use Claude.' }] },
      { name: 'profile', alternatives: [{ name: 'local  only', choice: 'Run on fixtures; keep the result: local.' }] },
      { name: null, alternatives: [{ name: 'other', choice: 'Use the unnamed group.' }] }
    ] }
    expect(readRequiredChoices({ required_groups: ['profile', null], presets })).toEqual([
      { name: 'profile', alternatives: [{ name: 'local  only', description: 'Run on fixtures; keep the result: local.' }] },
      { name: '', alternatives: [{ name: 'other', description: 'Use the unnamed group.' }] }
    ])
  })

  it('refuses disclosures with missing, duplicate, or malformed choices', () => {
    const presets = { groups: [{ name: 'harness', alternatives: [{ name: 'claude', choice: 'Use Claude.' }] }] }
    const unreadable = { groups: [{ name: 'harness', alternatives: [{ name: 'claude' }] }] }
    for (const diagnostic of [
      { required_groups: ['profile'], presets },
      { required_groups: ['harness', 'harness'], presets },
      { required_groups: ['harness'], presets: unreadable }
    ]) {
      expect(() => readRequiredChoices(diagnostic)).toThrow('pf returned an invalid list of required alternatives.')
    }
  })

  const listing = [
    'guide.md', '', 'default', '',
    'test  one in force wherever the bundled content depends on it',
    '  lab  only  Run on fixtures; keep the result: local.',
    '             subst  document',
    '  live       Run on production.',
    '',
    'alternatives  one in force wherever the bundled content depends on it',
    '  a  Use A.',
    '  b  Use B.'
  ].join('\n')

  it('matches exact alternatives with punctuation across multiple groups', () => {
    const labels = requestedChoiceLabels(
      "Select one alternative for group 'test' (lab  only: Run on fixtures; keep the result: local.; live: Run on production.) with one --pick.\n" +
      'Select one alternative for choice group (a: Use A.; b: Use B.) with one --pick.'
    )
    expect(readBundleChoices(listing, labels)).toEqual([
      { name: 'test', alternatives: [
        { name: 'lab  only', description: 'Run on fixtures; keep the result: local.' },
        { name: 'live', description: 'Run on production.' }
      ] },
      { name: '', alternatives: [
        { name: 'a', description: 'Use A.' },
        { name: 'b', description: 'Use B.' }
      ] }
    ])
  })

  it('keeps source errors and mismatched listings out of the chooser', () => {
    expect(requestedChoiceLabels('Select one alternative for choice group (a: Use A.) in the title.')).toEqual([])
    expect(() => readBundleChoices(listing, ['choice group (c: Use C.)'])).toThrow('Could not identify')
  })
})
