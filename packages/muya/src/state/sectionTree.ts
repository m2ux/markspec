import type { TState } from './types';
import { atxHeadingBody } from './headings';
import { MarkdownToState } from './markdownToState';

/** Parser options, as the editor passes them to `MarkdownToState`. */
export type TSectionTreeOptions = NonNullable<ConstructorParameters<typeof MarkdownToState>[0]>;

/** One top-level block of a section with the hash of its canonical form. */
export interface ISectionBlock {
    state: TState;
    hash: string;
}

/**
 * One heading section. The root section has no heading, level 0 and an empty
 * path, and holds the blocks ahead of the first heading.
 */
export interface ISection {
    heading: string | null;
    level: number;
    /** Heading texts from the outermost enclosing section down to this one. */
    path: string[];
    /** Blocks after the heading, up to the first subsection. */
    blocks: ISectionBlock[];
    /** Covers the heading and `blocks`. */
    ownHash: string;
    /** Covers `ownHash` and every subsection's `subtreeHash`, in order. */
    subtreeHash: string;
    children: ISection[];
}

type TCanonical = string | number | boolean | null | TCanonical[];

const SOFT_BREAK = /[ \t]*\n[ \t]*/g;
const HARD_BREAK_SPACES = / {2,}$/;
const TRAILING_BACKSLASHES = /\\+$/;

function endsWithHardBreak(line: string): boolean {
    if (HARD_BREAK_SPACES.test(line))
        return true;
    const backslashes = TRAILING_BACKSLASHES.exec(line)?.[0].length ?? 0;
    return backslashes % 2 === 1;
}

/** Inline text with soft line breaks as single spaces and hard breaks as newlines. */
function canonicalInline(text: string): string {
    const lines = text.trim().split('\n');
    const parts: string[] = [];
    for (const [index, line] of lines.entries()) {
        const isLast = index === lines.length - 1;
        if (!isLast && endsWithHardBreak(line))
            parts.push(line.replace(HARD_BREAK_SPACES, '').replace(/\\$/, ''), '\n');
        else
            parts.push(line, isLast ? '' : ' ');
    }
    return parts.join('').replace(SOFT_BREAK, match => (match.includes('\n') ? '\n' : match)).replace(/ +\n/g, '\n').replace(/\n +/g, '\n');
}

function headingText(state: TState): string | null {
    if (state.name === 'atx-heading')
        return canonicalInline(atxHeadingBody(state.text));
    if (state.name === 'setext-heading')
        return canonicalInline(state.text);
    return null;
}

/** The rendering-relevant attributes of a block; marker and fence spelling are left out. */
function canonicalMeta(state: TState): TCanonical {
    switch (state.name) {
        case 'atx-heading':
        case 'setext-heading':
            return state.meta.level;
        case 'order-list':
            return [state.meta.start, state.meta.loose, state.meta.style ?? 'decimal'];
        case 'bullet-list':
            return state.meta.loose;
        case 'task-list':
            return state.meta.ordered
                ? [state.meta.start, state.meta.loose, state.meta.style ?? 'decimal']
                : state.meta.loose;
        case 'task-list-item':
            return state.meta.checked;
        case 'code-block':
            return state.meta.lang;
        case 'frontmatter':
            return state.meta.lang;
        case 'diagram':
            return [state.meta.type, state.meta.lang];
        case 'table.cell':
            return state.meta.align;
        case 'github-alert':
            return state.meta.type;
        case 'footnote':
            return state.meta.identifier;
        default:
            return null;
    }
}

function canonicalText(state: TState): string {
    if (!('text' in state))
        return '';
    switch (state.name) {
        case 'paragraph':
            return canonicalInline(state.text);
        case 'atx-heading':
        case 'setext-heading':
            return headingText(state) ?? '';
        case 'table.cell':
            return canonicalInline(state.text);
        case 'thematic-break':
            return '';
        default:
            return state.text;
    }
}

function canonicalName(state: TState): string {
    return state.name === 'atx-heading' || state.name === 'setext-heading' ? 'heading' : state.name;
}

/**
 * A block reduced to what it renders: paragraph soft breaks as spaces, table
 * cells trimmed, list and fence markers, heading style and break spelling
 * dropped.
 */
function canonicalBlock(state: TState): TCanonical {
    const content: TCanonical = 'children' in state
        ? (state.children as TState[]).map(canonicalBlock)
        : canonicalText(state);
    return [canonicalName(state), canonicalMeta(state), content];
}

/** cyrb53: a fast synchronous 53-bit non-cryptographic string hash. */
function hashString(text: string): string {
    let h1 = 0xDEADBEEF;
    let h2 = 0x41C6CE57;
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ code, 2654435761);
        h2 = Math.imul(h2 ^ code, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

function hashValue(value: TCanonical): string {
    return hashString(JSON.stringify(value));
}

function headingLevel(state: TState): number | null {
    return state.name === 'atx-heading' || state.name === 'setext-heading' ? state.meta.level : null;
}

function createSection(heading: string | null, level: number, path: string[]): ISection {
    return { heading, level, path, blocks: [], ownHash: '', subtreeHash: '', children: [] };
}

function isEmptyDocument(states: TState[]): boolean {
    return states.length === 1 && states[0].name === 'paragraph' && states[0].text === '';
}

function finalizeHashes(section: ISection): void {
    for (const child of section.children)
        finalizeHashes(child);
    section.ownHash = hashValue([section.heading, section.level, section.blocks.map(block => block.hash)]);
    section.subtreeHash = hashValue([section.ownHash, section.children.map(child => child.subtreeHash)]);
}

/**
 * Group a document's top-level blocks into heading sections. A section runs
 * from its heading to the block before the next heading of the same or a
 * higher level; ATX and Setext headings count alike.
 */
export function buildSectionTree(markdown: string, options?: TSectionTreeOptions): ISection {
    const states = new MarkdownToState(options).generate(markdown);
    const root = createSection(null, 0, []);
    const open: ISection[] = [root];

    for (const state of isEmptyDocument(states) ? [] : states) {
        const level = headingLevel(state);
        if (level === null) {
            open[open.length - 1].blocks.push({ state, hash: hashValue(canonicalBlock(state)) });
            continue;
        }
        while (open.length > 1 && open[open.length - 1].level >= level)
            open.pop();
        const parent = open[open.length - 1];
        const heading = headingText(state) ?? '';
        const section = createSection(heading, level, [...parent.path, heading]);
        parent.children.push(section);
        open.push(section);
    }

    finalizeHashes(root);
    return root;
}
