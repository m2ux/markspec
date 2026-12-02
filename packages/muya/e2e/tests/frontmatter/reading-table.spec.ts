import { expect, test } from '../fixtures/muya';

const markdown = [
    '---',
    'prosiform:',
    '  claude:',
    '    choice:',
    '      group: harness',
    '      states: The run uses Claude Code.',
    '    levels:',
    '      retrieval: haiku',
    '      judgement: opus',
    '    subst:',
    '      pairs:',
    '        - flows/prepare.md#harness-flow: prepare-claude.md#graph',
    '  fixture:',
    '    choice:',
    '      group: profile',
    '      states: The run uses the fixture profile.',
    '---',
    '',
    'Body',
].join('\n');

test('front matter shows as nested tables until its source is edited', async ({ page }) => {
    await page.evaluate((content) => {
        window.muya!.setContent(content);
        window.muya!.setReadOnly(true);
    }, markdown);

    const frontmatter = page.locator('pre.mu-frontmatter');
    const source = frontmatter.locator('> .mu-code');
    const preview = frontmatter.locator('> .mu-frontmatter-preview');

    await expect(source).toBeHidden();
    await expect(preview).toBeVisible();
    await expect(preview.locator(':scope > table > tbody > tr > th')).toHaveText(['prosiform']);
    await expect(preview.getByRole('cell', { name: 'The run uses Claude Code.', exact: true })).toBeVisible();

    // Editing keeps the tables while the cursor is elsewhere; Edit source shows the source.
    await page.evaluate(() => window.muya!.setReadOnly(false));
    await expect(source).toBeHidden();
    await expect(preview).toBeVisible();
    await preview.hover();
    await preview.getByRole('button', { name: 'Edit source' }).click();
    await expect(source).toBeVisible();
    await expect(preview).toBeHidden();
});

test('reading mode collapses and expands a front matter key', async ({ page }) => {
    await page.evaluate((content) => {
        window.muya!.setContent(content);
        window.muya!.setReadOnly(true);
    }, markdown);

    const preview = page.locator('pre.mu-frontmatter > .mu-frontmatter-preview');
    const claude = preview.locator('th[aria-expanded]', { hasText: /^claude$/ });
    const states = preview.getByRole('cell', { name: 'The run uses Claude Code.', exact: true });

    await claude.click();
    await expect(claude).toHaveAttribute('aria-expanded', 'false');
    await expect(states).toBeHidden();

    await claude.focus();
    await page.keyboard.press('Enter');
    await expect(claude).toHaveAttribute('aria-expanded', 'true');
    await expect(states).toBeVisible();
});
