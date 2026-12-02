import { sanitizeHyperlink } from '../../../utils/url';

/** Hides a code link's brackets, target and title while keeping their characters in the text. */
export const CODE_LINK_SYNTAX_CLASS = 'mu-code-link-syntax';
export const CODE_LINK_CLASS = 'mu-code-link';

// `[text](target)` or `[text](target "title")`, not an image and not escaped. Link text holds no
// brackets or line breaks; a target in angle brackets may hold spaces.
const LINK = /(^|[^!\\])\[([^[\]\n]+)\]\((<[^>\n]*>|[^\s()]+)(?:[ \t]+("[^"\n]*"|'[^'\n]*'))?\)/g;

export interface ICodeLink {
    /** Offsets into the code text: the link starts at `start`, its text spans `textStart`–`textEnd`. */
    start: number;
    textStart: number;
    textEnd: number;
    end: number;
    href: string;
    title: string;
}

export function findCodeLinks(text: string): ICodeLink[] {
    const links: ICodeLink[] = [];
    for (const match of text.matchAll(LINK)) {
        const start = match.index + match[1].length;
        const textStart = start + 1;
        const textEnd = textStart + match[2].length;
        const href = sanitizeHyperlink(match[3].replace(/^<(.*)>$/, '$1'));
        if (!href)
            continue;
        links.push({ start, textStart, textEnd, end: match.index + match[0].length, href, title: match[4]?.slice(1, -1) ?? '' });
    }
    return links;
}

// The text nodes holding offsets `start`–`end` of `root`'s text, split so none extends past either.
function textNodesIn(root: HTMLElement, start: number, end: number): Text[] {
    const nodes: Text[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let offset = 0;
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        const nodeStart = offset;
        offset += node.data.length;
        if (offset <= start || nodeStart >= end)
            continue;
        let piece = node;
        if (nodeStart < start)
            piece = piece.splitText(start - nodeStart);
        if (offset > end)
            piece.splitText(end - Math.max(nodeStart, start));
        nodes.push(piece);
        // Splitting inserts the rest after `piece`; the walker visits it next and skips it.
        offset = Math.min(offset, end);
        walker.currentNode = piece;
    }
    return nodes;
}

// Wraps offsets `start`–`end` in elements made by `create`: one around the whole range when its
// text sits together under one parent, otherwise one per piece of highlighted text.
function wrap(root: HTMLElement, start: number, end: number, create: () => HTMLElement): void {
    const nodes = textNodesIn(root, start, end);
    if (!nodes.length)
        return;
    const together = nodes.every((node, i) => i === 0 || node.previousSibling === nodes[i - 1]);
    const groups = together ? [nodes] : nodes.map(node => [node]);
    for (const group of groups) {
        const element = create();
        group[0].before(element);
        element.append(...group);
    }
}

/**
 * Turns the Markdown links in a highlighted code block into links: the link text becomes an
 * anchor, and the surrounding syntax is hidden but kept, so the element's text, and every caret
 * offset into it, still matches the code.
 */
export function renderCodeLinks(root: HTMLElement, text: string): void {
    for (const link of findCodeLinks(text)) {
        const syntax = () => {
            const span = document.createElement('span');
            span.className = CODE_LINK_SYNTAX_CLASS;
            return span;
        };
        wrap(root, link.start, link.textStart, syntax);
        wrap(root, link.textStart, link.textEnd, () => {
            const anchor = document.createElement('a');
            anchor.className = `mu-inline-rule ${CODE_LINK_CLASS}`;
            anchor.setAttribute('href', link.href);
            if (link.title)
                anchor.setAttribute('title', link.title);
            return anchor;
        });
        wrap(root, link.textEnd, link.end, syntax);
    }
}
