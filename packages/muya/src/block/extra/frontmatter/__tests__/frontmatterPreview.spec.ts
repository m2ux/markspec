// @vitest-environment happy-dom

import type { Muya as MuyaType } from '../../../../muya';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
});
