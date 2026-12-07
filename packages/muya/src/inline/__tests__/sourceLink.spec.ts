import { describe, expect, it } from 'vitest';
import { sourceLinkAt } from '../sourceLink';

describe('bundle links in Source Mode', () => {
    it('gets link definitions from Markdown rather than fenced examples', () => {
        const fence = String.fromCharCode(96).repeat(3);
        const source = [
            fence,
            '[run]: wrong.md "wrong"',
            '[Fake](wrong.md)',
            fence,
            '',
            '[Run][run]',
            '',
            '[run]: right.md "right"',
        ].join('\n');
        expect(sourceLinkAt(source, 5, 2)).toEqual({ href: 'right.md', title: 'right', label: 'Run' });
        expect(sourceLinkAt(source, 2, 2)).toBeNull();
    });

    it('recognizes links spanning several lines, including in a quote', () => {
        const source = ['[Run](', '  entry.md', '  "?mode"', ')'].join('\n');
        const link = { href: 'entry.md', title: '?mode', label: 'Run' };
        expect(sourceLinkAt(source, 0, 2)).toEqual(link);
        expect(sourceLinkAt(source, 2, 5)).toEqual(link);
        const quote = source.split('\n').map(line => `> ${line}`).join('\n');
        expect(sourceLinkAt(quote, 1, 6)).toEqual(link);
    });

    it('distinguishes links with the same label in one paragraph', () => {
        const source = '[Run](one.md) [Run](two.md)';
        expect(sourceLinkAt(source, 0, 16)?.href).toBe('two.md');
        expect(sourceLinkAt(source, 0, 13)).toBeNull();
    });

    it('maps source positions through escaped pipes in table cells', () => {
        const body = '| [A \\| B](entry.md "?mode") | [Later][ref] |';
        const source = ['First | Second', '--- | ---', body, '', '[ref]: next.md'].join('\n');
        const entry = { href: 'entry.md', title: '?mode', label: 'A | B' };
        expect(sourceLinkAt(source, 2, body.indexOf('A '))).toEqual(entry);
        expect(sourceLinkAt(source, 2, body.indexOf('B]'))).toEqual(entry);
        expect(sourceLinkAt(source, 2, body.indexOf(' | [Later]') + 1)).toBeNull();
        expect(sourceLinkAt(source, 2, body.indexOf('[Later]') + 1)?.href).toBe('next.md');
    });
});
