import type Parent from '../../../base/parent';
// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { Muya } from '../../../../muya';
import { findCodeLinks, renderCodeLinks } from '../codeLinks';

describe('findCodeLinks', () => {
    it('finds inline links with their text, target and title, skipping images and escapes', () => {
        const text = 'run [run membership](#run-membership) then [docs](<my file.md#a b> "Docs") ![img](x.png) \\[no](y)';
        expect(findCodeLinks(text)).toEqual([
            { start: 4, textStart: 5, textEnd: 19, end: 37, href: '#run-membership', title: '' },
            { start: 43, textStart: 44, textEnd: 48, end: 74, href: 'my file.md#a b', title: 'Docs' },
        ]);
    });

    it('drops links whose target is unsafe', () => {
        expect(findCodeLinks('[x](javascript:alert(1))')).toEqual([]);
    });
});

describe('renderCodeLinks', () => {
    it('makes the link text an anchor and hides the syntax without changing the text', () => {
        const root = document.createElement('code');
        root.innerHTML = 'cd <span class="token string">\'[**folder**](#folder "○")\'</span> &amp;&amp; run';
        const text = root.textContent!;
        renderCodeLinks(root, text);

        expect(root.textContent).toBe(text);
        const anchor = root.querySelector('a.mu-code-link')!;
        expect(anchor.textContent).toBe('**folder**');
        expect(anchor.getAttribute('href')).toBe('#folder');
        expect(anchor.getAttribute('title')).toBe('○');
        expect([...root.querySelectorAll('.mu-code-link-syntax')].map(span => span.textContent)).toEqual(['[', '](#folder "○")']);
        // The anchor sits inside the highlighting token, which keeps its other text.
        expect(anchor.closest('.token.string')).not.toBeNull();
    });

    it('wraps each highlighted piece when link text spans several tokens', () => {
        const root = document.createElement('code');
        root.innerHTML = '[<span class="a">run</span> <span class="b">membership</span>](#m)';
        renderCodeLinks(root, root.textContent!);

        expect([...root.querySelectorAll('a.mu-code-link')].map(anchor => anchor.textContent)).toEqual(['run', ' ', 'membership']);
        expect(root.textContent).toBe('[run membership](#m)');
    });
});

describe('code blocks', () => {
    const editors: Muya[] = [];
    const boot = (markdown: string, readOnly = false) => {
        const host = document.createElement('div');
        document.body.append(host);
        const muya = new Muya(host, { markdown, readOnly });
        muya.init({ focus: false });
        editors.push(muya);
        return muya;
    };
    afterEach(() => {
        for (const muya of editors.splice(0)) {
            muya.destroy();
            muya.domNode.remove();
        }
    });
    const markdown = 'Intro\n\n```sh\nsee [run membership](#run-membership)\n```\n\n$$\n[not](#a link)\n$$\n';

    it('shows links in fenced code while reading, and nowhere else, without changing the document', () => {
        const muya = boot(markdown, true);
        const links = muya.domNode.querySelectorAll('a.mu-code-link');
        expect([...links].map(link => link.textContent)).toEqual(['run membership']);
        expect(muya.getMarkdown()).toBe(markdown);
    });

    it('shows raw code while the block is edited and links again once the cursor leaves', async () => {
        const muya = boot(markdown);
        const code = muya.domNode.querySelector<HTMLElement>('.mu-code-block code .mu-codeblock-content')!;
        expect(code.querySelector('a.mu-code-link')).not.toBeNull();

        const block = (muya.editor.scrollPage!.firstChild!.next as Parent).lastContentInDescendant()!;
        block.setCursor(6, 6, true);
        expect(code.querySelector('a.mu-code-link')).toBeNull();
        expect(code.textContent).toBe('see [run membership](#run-membership)');

        muya.editor.scrollPage!.firstContentInDescendant()!.setCursor(0, 0, true);
        expect(code.querySelector('a.mu-code-link')).not.toBeNull();
        expect(muya.getMarkdown()).toBe(markdown);
    });

    it('shows links in inline code while its markers are hidden and its raw text while edited', () => {
        const inline = 'Apply this: `Test: [run membership](#run-membership)` and return.\n';
        const muya = boot(inline);
        const paragraph = muya.domNode.querySelector<HTMLElement>('p .mu-content')!;
        const link = () => paragraph.querySelector('code a.mu-code-link');
        expect(link()?.textContent).toBe('run membership');
        expect(link()?.getAttribute('href')).toBe('#run-membership');
        expect(paragraph.querySelector('code')!.textContent).toBe('Test: [run membership](#run-membership)');

        muya.editor.scrollPage!.firstContentInDescendant()!.setCursor(20, 20, true);
        expect(link()).toBeNull();
        expect(muya.getMarkdown()).toBe(inline);
    });
});

