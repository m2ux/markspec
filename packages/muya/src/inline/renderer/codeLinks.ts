import { sanitizeHyperlink } from '../../utils/url';

/** Hides an inline code link's brackets, target and title while keeping their characters in the text. */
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
