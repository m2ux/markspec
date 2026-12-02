import { describe, expect, it } from 'vitest';
import { setYamlScalar } from '../frontmatterEdit';

describe('setYamlScalar', () => {
    it('changes only the value, keeping comments and layout', () => {
        const text = '# Header comment\ntitle:   Old title  # trailing\ntags:\n    - one\n    - two\n';
        expect(setYamlScalar(text, ['title'], 'New title'))
            .toBe('# Header comment\ntitle:   New title  # trailing\ntags:\n    - one\n    - two\n');
        expect(setYamlScalar(text, ['tags', 1], 'three'))
            .toBe('# Header comment\ntitle:   Old title  # trailing\ntags:\n    - one\n    - three\n');
    });

    it('keeps a quoted value quoted and quotes text that would read as another type', () => {
        expect(setYamlScalar('title: \'Old\'', ['title'], 'It\'s new')).toBe('title: \'It\'\'s new\'');
        expect(setYamlScalar('title: "Old"', ['title'], 'New')).toBe('title: "New"');
        expect(setYamlScalar('version: v1', ['version'], '2.0')).toBe('version: "2.0"');
        expect(setYamlScalar('note: plain', ['note'], 'a: b')).toBe('note: "a: b"');
    });

    it('keeps numbers, booleans and empty values typed when the input reads as one', () => {
        expect(setYamlScalar('count: 1', ['count'], '42')).toBe('count: 42');
        expect(setYamlScalar('draft: false', ['draft'], 'true')).toBe('draft: true');
        expect(setYamlScalar('count: 1', ['count'], 'many')).toBe('count: many');
        expect(setYamlScalar('owner:\nnext: 1', ['owner'], 'me')).toBe('owner: me\nnext: 1');
        expect(setYamlScalar('owner: me', ['owner'], 'me')).toBe('owner: me');
    });

    it('edits nested values and values in flow collections', () => {
        expect(setYamlScalar('a:\n  b:\n    c: x', ['a', 'b', 'c'], 'y')).toBe('a:\n  b:\n    c: y');
        expect(setYamlScalar('tags: [one, two]', ['tags', 0], 'a, b')).toBe('tags: [ "a, b", two ]');
    });

    it('keeps a block scalar a block scalar and writes several lines as one', () => {
        expect(setYamlScalar('body: |\n  one\n  two\nnext: 1\n', ['body'], 'single'))
            .toBe('body: |-\n  single\nnext: 1\n');
        expect(setYamlScalar('body: x', ['body'], 'one\ntwo')).toBe('body: |-\n  one\n  two');
    });

    it('refuses text that does not parse or a path that is not a scalar', () => {
        expect(setYamlScalar('key: [unclosed', ['key'], 'x')).toBeNull();
        expect(setYamlScalar('a:\n  b: 1', ['a'], 'x')).toBeNull();
        expect(setYamlScalar('a: 1', ['missing'], 'x')).toBeNull();
    });
});
