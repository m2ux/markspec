// @vitest-environment happy-dom

import type { Muya as MuyaType } from '../../../../muya';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Muya } from '../../../../muya';

const bootedHosts: HTMLElement[] = [];
let originalVersion: string | undefined;
let hadVersion = false;

beforeEach(() => {
    hadVersion = 'MUYA_VERSION' in window;
    originalVersion = window.MUYA_VERSION;
    window.MUYA_VERSION = 'test';
});

afterEach(() => {
    while (bootedHosts.length)
        bootedHosts.pop()!.remove();
    if (hadVersion)
        window.MUYA_VERSION = originalVersion as string;
    else
        delete (window as Partial<Window>).MUYA_VERSION;
});

function bootMuya(markdown: string): MuyaType {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const muya = new Muya(host, { markdown } as ConstructorParameters<typeof Muya>[1]);
    muya.init();
    bootedHosts.push(muya.domNode);
    return muya;
}

function preview(muya: MuyaType): HTMLElement {
    return muya.domNode.querySelector<HTMLElement>('pre.mu-frontmatter > .mu-frontmatter-preview')!;
}

const YAML = [
    '---',
    'prosiform:',
    '  claude:',
    '    choice:',
    '      group: harness',
    '      states: The run uses Claude Code.',
    '    subst:',
    '      pairs:',
    '        - a.md#flow: b.md#graph',
    '---',
    '',
    'Body',
    '',
].join('\n');

describe('frontmatterPreview', () => {
    it('renders the root mapping as rows and nested mappings as columns', () => {
        const root = preview(bootMuya(YAML)).querySelector(':scope > table')!;

        const rootRow = root.querySelector(':scope > tbody > tr')!;
        expect(rootRow.querySelector(':scope > th')!.textContent).toBe('prosiform');

        const claude = rootRow.querySelector(':scope > td > table')!;
        expect(claude.querySelector('thead th')!.textContent).toBe('claude');

        const sections = claude.querySelector(':scope > tbody > tr > td > table')!;
        const headers = [...sections.querySelectorAll(':scope > thead th')].map(th => th.textContent);
        expect(headers).toEqual(['choice', 'subst']);

        const choice = sections.querySelector(':scope > tbody > tr > td > table')!;
        expect([...choice.querySelectorAll('td')].map(td => td.textContent))
            .toEqual(['harness', 'The run uses Claude Code.']);

        const pairs = sections.querySelector(':scope > tbody > tr > td:nth-child(2) table table table')!;
        expect(pairs.querySelector('th')!.textContent).toBe('a.md#flow');
        expect(pairs.querySelector('td')!.textContent).toBe('b.md#graph');
    });

    it('renders values as text, never as markup', () => {
        const el = preview(bootMuya('---\nkey: "<img src=x onerror=alert(1)>"\n---\n\nBody\n'));

        expect(el.querySelector('img')).toBeNull();
        expect(el.querySelector('td')!.textContent).toBe('<img src=x onerror=alert(1)>');
    });

    it('preserves literal text while adding previews for structured metadata links', () => {
        const el = preview(bootMuya(YAML));
        expect(el.querySelector('th [data-preview-href]')?.getAttribute('data-preview-href')).toBe('a.md#flow');
        expect(el.querySelector('td[data-path] > [data-preview-href]')?.getAttribute('data-preview-href')).toBe('b.md#graph');

        const text = 'See [guide](<some file.md> "Guide") and https://example.com/.';
        const links = JSON.stringify([
            text,
            '**[Styled](styled.md)**',
            '`[Code](code.md)`',
            './Reference Files/guide.md#start',
            '[bad](javascript:alert(1))',
            'ordinary text',
        ]);
        const json = preview(bootMuya(`{\n"links": ${links}\n}\n\nBody\n`));
        expect([...json.querySelectorAll('.mu-frontmatter-link')]
            .map(link => link.getAttribute('href') ?? link.getAttribute('data-preview-href')))
            .toEqual(['some file.md', 'https://example.com/', 'styled.md', 'code.md', './Reference Files/guide.md#start']);
        expect([...json.querySelectorAll('td[data-path]')].map(cell => cell.textContent)).toEqual(JSON.parse(links));
        expect(json.querySelector('a')?.title).toBe('Guide');
    });

    it('expands a linked key by clicking its text in reading mode', () => {
        const muya = bootMuya('---\n"[Guide](guide.md)":\n  status: draft\n---\n\nBody\n');
        muya.setReadOnly(true);
        muya.setOptions({ frontmatterCollapsed: true });
        const header = preview(muya).querySelector('th[aria-expanded]')!;
        const link = header.querySelector<HTMLElement>('.mu-frontmatter-link')!;
        const hovered = vi.fn();
        muya.on('link-hover', hovered);

        link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        expect(hovered).toHaveBeenCalledWith(expect.objectContaining({ href: 'guide.md' }));
        expect(link.hasAttribute('href')).toBe(false);
        link.click();
        expect(header.getAttribute('aria-expanded')).toBe('true');
        header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        expect(header.getAttribute('aria-expanded')).toBe('false');
    });

    it('uses the document reference definitions and refreshes links after edits', () => {
        const muya = bootMuya('---\nresource: "[Guide][docs]"\n---\n\n[docs]: docs/setup.md\n');
        const content = muya.editor.scrollPage!.lastContentInDescendant()!;
        const changeDefinition = (text: string) => muya.editor.transact(() => {
            content.text = text;
            content.update();
        }, true);
        const metadataLink = () => preview(muya).querySelector('td a');

        expect(metadataLink()?.getAttribute('href')).toBe('docs/setup.md');
        changeDefinition('[docs]: docs/next.md');
        expect(metadataLink()?.getAttribute('href')).toBe('docs/next.md');
        changeDefinition('No definition');
        expect(metadataLink()).toBeNull();
        changeDefinition('[docs]: docs/final.md');
        expect(metadataLink()?.getAttribute('href')).toBe('docs/final.md');
    });

    it('emits a hover for a bare Windows drive path', () => {
        const muya = bootMuya('---\nsource: C:\\docs\\setup.md#start\n---\n\nBody\n');
        const link = preview(muya).querySelector<HTMLElement>('td .mu-frontmatter-link')!;
        const hovered = vi.fn();
        muya.on('link-hover', hovered);

        link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        expect(hovered).toHaveBeenCalledWith(expect.objectContaining({ href: 'C:\\docs\\setup.md#start' }));
        expect(link.hasAttribute('href')).toBe(false);
    });

    it('stays empty for invalid YAML or a bare scalar so the source shows instead', () => {
        expect(preview(bootMuya('---\nkey: [unclosed\n---\n\nBody\n')).childElementCount).toBe(0);
        expect(preview(bootMuya('---\njust text\n---\n\nBody\n')).childElementCount).toBe(0);
    });

    it('parses JSON front matter stored without its braces', () => {
        const el = preview(bootMuya('{\n"title": "Hello"\n}\n\nBody\n'));

        expect(el.querySelector('th')!.textContent).toBe('title');
        expect(el.querySelector('td')!.textContent).toBe('Hello');
    });

    it('re-renders when the front matter text changes', () => {
        const muya = bootMuya('---\ntitle: One\n---\n\nBody\n');
        const content = muya.editor.scrollPage!.firstContentInDescendant()!;
        content.text = 'title: Two\n';
        content.update();

        expect(preview(muya).querySelector('td')!.textContent).toBe('Two');
    });

    it('renders front matter followed directly by a heading', () => {
        const muya = bootMuya('---\ntitle: One\n---\n# Heading\n');

        expect(preview(muya).querySelector('td')!.textContent).toBe('One');
        expect(muya.domNode.querySelector('h1')!.textContent).toBe('# Heading');
        expect(muya.getMarkdown()).toBe('---\ntitle: One\n---\n\n# Heading\n');
    });

    it('is not part of the serialized document', () => {
        const muya = bootMuya('---\ntitle: One\n---\n\nBody\n');

        expect(muya.getMarkdown()).toBe('---\ntitle: One\n---\n\nBody\n');
    });

    it('collapses and expands a nested value from its key', () => {
        const el = preview(bootMuya(YAML));
        const header = [...el.querySelectorAll('th')].find(th => th.textContent === 'choice')!;
        const valueCell = header.closest('table')!.querySelector(':scope > tbody > tr > td')!;

        expect(header.getAttribute('role')).toBe('button');
        expect(header.getAttribute('aria-expanded')).toBe('true');

        header.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(header.getAttribute('aria-expanded')).toBe('false');
        expect(valueCell.classList.contains('mu-frontmatter-collapsed')).toBe(true);

        const key = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        header.dispatchEvent(key);
        expect(key.defaultPrevented).toBe(true);
        expect(header.getAttribute('aria-expanded')).toBe('true');
        expect(valueCell.classList.contains('mu-frontmatter-collapsed')).toBe(false);
    });

    it('does not make scalar keys toggles', () => {
        const el = preview(bootMuya(YAML));
        const header = [...el.querySelectorAll('th')].find(th => th.textContent === 'group')!;

        expect(header.hasAttribute('aria-expanded')).toBe(false);
    });

    it('starts every key collapsed when the option asks for it', () => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        const muya = new Muya(host, { markdown: YAML, frontmatterCollapsed: true } as ConstructorParameters<typeof Muya>[1]);
        muya.init();
        bootedHosts.push(muya.domNode);

        const headers = [...preview(muya).querySelectorAll('th[aria-expanded]')];
        expect(headers.length).toBeGreaterThan(0);
        expect(headers.every(th => th.getAttribute('aria-expanded') === 'false')).toBe(true);
    });

    it('applies a changed default to the open document', () => {
        const muya = bootMuya(YAML);
        const headers = () => [...preview(muya).querySelectorAll('th[aria-expanded]')];

        muya.setOptions({ frontmatterCollapsed: true });
        expect(headers().every(th => th.getAttribute('aria-expanded') === 'false')).toBe(true);

        muya.setOptions({ frontmatterCollapsed: false });
        expect(headers().every(th => th.getAttribute('aria-expanded') === 'true')).toBe(true);
    });

    describe('editing values in place', () => {
        const valueCell = (muya: MuyaType, text: string) =>
            [...preview(muya).querySelectorAll<HTMLElement>('td[data-path]')].find(td => td.textContent === text)!;

        const edit = (cell: HTMLElement, text: string, key = 'Enter') => {
            cell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
            cell.focus();
            cell.textContent = text;
            cell.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
        };

        it('writes an edited value to the front matter as one undoable change', () => {
            const muya = bootMuya('---\ntitle: One  # kept\ntags:\n  - a\n---\n\nBody\n');

            edit(valueCell(muya, 'One'), 'Two');
            expect(muya.getMarkdown()).toBe('---\ntitle: Two  # kept\ntags:\n  - a\n---\n\nBody\n');
            expect(valueCell(muya, 'Two')).toBeTruthy();

            edit(valueCell(muya, 'a'), 'b');
            expect(muya.getMarkdown()).toBe('---\ntitle: Two  # kept\ntags:\n  - b\n---\n\nBody\n');

            muya.undo();
            expect(muya.getMarkdown()).toBe('---\ntitle: Two  # kept\ntags:\n  - a\n---\n\nBody\n');
            expect(valueCell(muya, 'a')).toBeTruthy();
        });

        it('drops the edit on Escape', () => {
            const muya = bootMuya('---\ntitle: one.md\n---\n\nBody\n');
            const cell = valueCell(muya, 'one.md');

            edit(cell, 'Two', 'Escape');
            expect(cell.textContent).toBe('one.md');
            expect(cell.querySelector('[data-preview-href]')?.getAttribute('data-preview-href')).toBe('one.md');
            expect(muya.getMarkdown()).toBe('---\ntitle: one.md\n---\n\nBody\n');
        });

        it('leaves values read-only in reading mode and in JSON front matter', () => {
            const reading = bootMuya('---\ntitle: One\n---\n\nBody\n');
            reading.setReadOnly(true);
            const cell = valueCell(reading, 'One');
            edit(cell, 'Two');
            expect(cell.getAttribute('contenteditable')).toBe('false');
            expect(reading.getMarkdown()).toBe('---\ntitle: One\n---\n\nBody\n');

            const json = bootMuya('{\n"title": "Hello"\n}\n\nBody\n');
            const jsonCell = valueCell(json, 'Hello');
            edit(jsonCell, 'Bye');
            expect(jsonCell.getAttribute('contenteditable')).toBe('false');
            expect(json.getMarkdown()).toBe('{\n"title": "Hello"\n}\n\nBody\n');
        });

        it('opens the source from the edit source button', async () => {
            const muya = bootMuya('---\ntitle: One\n---\n\nBody\n');
            preview(muya).querySelector<HTMLButtonElement>('.mu-frontmatter-edit-source')!.click();
            await new Promise(resolve => requestAnimationFrame(resolve));

            expect(muya.domNode.querySelector('pre.mu-frontmatter')!.classList.contains('mu-active')).toBe(true);
        });
    });
});
