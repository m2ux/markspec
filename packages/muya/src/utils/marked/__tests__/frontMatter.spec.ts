import { describe, expect, it } from 'vitest';
import getFrontMatterInfo from '../frontMatter';

describe('getFrontMatterInfo', () => {
    it('accepts a block that follows the closing fence directly', () => {
        const { token, src } = getFrontMatterInfo('---\ntitle: One\n---\n# Heading\n');

        expect(token?.text).toBe('title: One\n');
        expect(src).toBe('# Heading\n');
    });

    it('consumes blank lines after the closing fence', () => {
        const { token, src } = getFrontMatterInfo('---\ntitle: One\n---\n\n\nBody\n');

        expect(token?.text).toBe('title: One\n');
        expect(src).toBe('Body\n');
    });

    it('accepts front matter that ends the document', () => {
        expect(getFrontMatterInfo('---\ntitle: One\n---').token?.text).toBe('title: One\n');
    });

    it('ignores fence characters that do not fill their own line', () => {
        const { token } = getFrontMatterInfo('---\ntitle: a---b\n---\nBody\n');

        expect(token?.text).toBe('title: a---b\n');
        expect(getFrontMatterInfo('---\ntitle: One---\n\nBody\n').token).toBeNull();
    });
});
