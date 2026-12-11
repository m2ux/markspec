import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it, vi } from 'vitest'
import { entryRoutesMissingTarget, readBundleChoices, readRequiredChoices, requestedChoiceLabels } from '../../../src/main/bundles/choices'
import { bundleOutputPath } from '../../../src/main/bundles/generate'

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

  it('uses the Prosiform folder under the OS temporary folder when the setting is blank', () => {
    expect(bundleOutputPath(' ', path.join(base, 'Guide.md'), 'entry', 'link', null, new Date()))
      .toBe(path.join(tmpdir(), 'prosiform-bundles'))
  })
})

describe('pf choice diagnostics', () => {
  it('requires an available replacement for the decoded reference in the scope of the missing link', async() => {
    const directory = await mkdtemp(path.join(tmpdir(), 'markspec-choice-routing-'))
    const entry = path.join(directory, 'entry.md')
    try {
      await mkdir(path.join(directory, 'settings'))
      await writeFile(entry, [
        '---', 'prosiform:',
        '  local:',
        '    choice: A local choice.',
        '    subst: {pairs: [{local.md: available.md}]}',
        '  same:',
        '    choice: The same replacement.',
        '    subst: {pairs: [{local.md: ./available.md}]}',
        '  shared:',
        '    choice: A shared choice.',
        '    subst: {scope: run, pairs: []}',
        '    imports: [{path: settings/rules.yaml, preset: Strict}]',
        '---', '# Entry', ''
      ].join('\n'))
      await writeFile(path.join(directory, 'settings', 'rules.yaml'),
        'strict: {subst: {pairs: [{"../shared.md#ru%6Ces": alternate.md}]}}\n')
      const check = (reference: string, source: string) =>
        entryRoutesMissingTarget(entry, directory, { reference, source }, async() => true)
      await writeFile(path.join(directory, 'available.md'), '---\nprosiform: {}\n---\n')
      await expect(check('local.md', 'entry.md:4')).resolves.toBe(true)
      const rejectsReplacement = vi.fn(async() => false)
      await expect(entryRoutesMissingTarget(entry, directory, { reference: 'local.md', source: 'entry.md:4' }, rejectsReplacement))
        .resolves.toBe(false)
      expect(rejectsReplacement).toHaveBeenCalledExactlyOnceWith(path.join(directory, 'available.md'), '')
      await expect(check('local.md', 'stage.md:4')).resolves.toBe(false)
      await expect(check('shared.md#rules', 'stage.md:4')).resolves.toBe(false)
      await writeFile(path.join(directory, 'alternate.md'), '---\nprosiform: {}\n---\n')
      await expect(check('shared.md#rules', 'stage.md:4')).resolves.toBe(true)
      await expect(check('shared.md#other', 'stage.md:4')).resolves.toBe(false)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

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
