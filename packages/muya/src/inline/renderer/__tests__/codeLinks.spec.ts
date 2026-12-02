// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { Muya } from '../../../muya';
import { findCodeLinks } from '../codeLinks';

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

describe('code links in documents', () => {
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
    it('leaves links in code blocks as raw text', () => {
        const markdown = 'Intro\n\n```sh\nsee [run membership](#run-membership)\n```\n';
        const muya = boot(markdown, true);
        expect(muya.domNode.querySelector('a.mu-code-link')).toBeNull();
        expect(muya.domNode.querySelector('.mu-code-block code')!.textContent).toContain('[run membership](#run-membership)');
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
