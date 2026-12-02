import type { VNode } from 'snabbdom';
import type { InlineCodeToken } from '../model/types';
import type Renderer from './index';
import type { ISyntaxRenderOptions } from './types';
import { CODE_LINK_CLASS, CODE_LINK_SYNTAX_CLASS, findCodeLinks } from '../../block/content/codeBlockContent/codeLinks';
import { CLASS_NAMES } from '../../config';
import { delimitedRanges } from '../model/ranges';

// While the code's markers are hidden, its Markdown links render as links: the link text becomes
// an anchor and the rest of the link syntax stays in the DOM, hidden. Editing the code shows it raw.
function linkedContent(
    renderer: Renderer,
    { h, block, token }: ISyntaxRenderOptions & { token: InlineCodeToken },
    from: number,
    to: number,
    showLinks: boolean,
): (VNode | string)[] {
    if (!showLinks)
        return renderer.highlight(h, block, from, to, token);
    const nodes: (VNode | string)[] = [];
    let pos = from;
    for (const link of findCodeLinks(block.text.slice(from, to))) {
        const [start, textStart, textEnd, end] = [link.start, link.textStart, link.textEnd, link.end].map(offset => from + offset);
        nodes.push(...renderer.highlight(h, block, pos, start, token));
        nodes.push(h(`span.${CODE_LINK_SYNTAX_CLASS}`, renderer.highlight(h, block, start, textStart, token)));
        nodes.push(h(
            `a.${CLASS_NAMES.MU_INLINE_RULE}.${CODE_LINK_CLASS}`,
            { attrs: { href: link.href, ...(link.title ? { title: link.title } : {}) } },
            renderer.highlight(h, block, textStart, textEnd, token),
        ));
        nodes.push(h(`span.${CODE_LINK_SYNTAX_CLASS}`, renderer.highlight(h, block, textEnd, end, token)));
        pos = end;
    }
    nodes.push(...renderer.highlight(h, block, pos, to, token));
    return nodes;
}

function codeContent(
    renderer: Renderer,
    options: ISyntaxRenderOptions & { token: InlineCodeToken },
    syntaxClass: string,
): (VNode | string)[] {
    const { h, block, token } = options;
    const { content: { start, end } } = delimitedRanges(token.range, token.marker.length, token.marker.length, token.contentRange);
    const source = block.text.slice(start, end);
    const hidden = syntaxClass === CLASS_NAMES.MU_HIDE;
    if (!/[\r\n]/.test(source))
        return linkedContent(renderer, options, start, end, hidden);

    // Keep every source character in the DOM: selection and input use UTF-16 source offsets.
    const nodes: (VNode | string)[] = [];

    let pos = start;
    for (const match of source.matchAll(/\r\n?|\n/g)) {
        const from = start + match.index;
        nodes.push(...linkedContent(renderer, options, pos, from, hidden));
        const to = from + match[0].length;
        nodes.push(h('span', {
            class: { [CLASS_NAMES.MU_SOFT_NEWLINE_AS_SPACE]: hidden },
        }, renderer.highlight(h, block, from, to, token)));
        pos = to;
    }
    nodes.push(...linkedContent(renderer, options, pos, end, hidden));

    return nodes;
}

export default function inlineCode(
    this: Renderer,
    {
        h,
        cursor,
        block,
        token,
        outerClass,
    }: ISyntaxRenderOptions & { token: InlineCodeToken },
) {
    const className = this.getClassName(outerClass, block, token, cursor);
    const { marker } = token;
    const { opening, closing } = delimitedRanges(token.range, marker.length, marker.length, token.contentRange);

    const startMarker = this.highlight(
        h,
        block,
        opening.start,
        opening.end,
        token,
    );
    const endMarker = this.highlight(h, block, closing.start, closing.end, token);
    const content = codeContent(this, { h, block, token, cursor }, className);

    return [
        h(`span.${className}.${CLASS_NAMES.MU_REMOVE}`, startMarker),
        h(
            `code.${CLASS_NAMES.MU_INLINE_RULE}`,
            {
                attrs: {
                    spellcheck: 'false',
                },
            },
            content,
        ),
        h(`span.${className}.${CLASS_NAMES.MU_REMOVE}`, endMarker),
    ];
}
