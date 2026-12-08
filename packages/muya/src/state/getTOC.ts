import type Content from '../block/base/content';
import type Parent from '../block/base/parent';
import type { Muya } from '../muya';
import { CLASS_NAMES } from '../config';
import { parseInline } from '../inline/parser/lexer';
import { tokensToInlineHtml, tokensToPlainText } from '../inline/projection';
import { getUniqueId } from '../utils';
import { getBlock } from '../utils/dom';
import { createHeadingSlugger, HEADING_SELECTOR } from '../utils/slug';

export interface ITocItem {
    content: string;
    contentHtml: string;
    lvl: number;
    slug: string;
    githubSlug: string;
}

interface IHeadingBlock extends Parent {
    meta: { level: number };
}

const slugCache = new WeakMap<Parent, string>();

export function stableSlug(block: Parent): string {
    let slug = slugCache.get(block);
    if (slug == null) {
        slug = getUniqueId();
        slugCache.set(block, slug);
    }
    return slug;
}

export function getTOC(muya: Muya): ITocItem[] {
    const { scrollPage } = muya.editor;
    if (!scrollPage?.domNode)
        return [];

    // Headings are tokenized outside a rendered block, so the reference
    // definitions a heading may link to (`[text][ref]`) have to be collected
    // here instead of from the block's own inline renderer.
    const labels = muya.editor.inlineEngine.collectReferenceDefinitions();

    const items: ITocItem[] = [];
    const claimSlug = createHeadingSlugger(scrollPage.domNode);

    for (const heading of scrollPage.domNode.querySelectorAll(HEADING_SELECTOR)) {
        const node = getBlock(heading);
        const blockName = node?.blockName;
        if (blockName !== 'atx-heading' && blockName !== 'setext-heading') {
            if (!heading.id && heading.closest(`.${CLASS_NAMES.MU_HTML_PREVIEW}`))
                claimSlug(heading.textContent ?? '');
            continue;
        }

        const block = node as IHeadingBlock;
        const head = block.children.head as Content | null;
        const text = head?.text ?? '';

        // One token pass feeds both serializations so the outline's shown text
        // and its slug stay in step; `githubSlug` has to match the anchor id the
        // HTML export injects from `heading.textContent`.
        const { cjkEmphasis, superSubScript, footnote, texMathDollars, texMathGfm, texMathSingleBackslash, texMathDoubleBackslash, highlightSyntax, inlineDiff } = muya.options;
        const tokens = parseInline(text, {
            profile: blockName === 'atx-heading' ? 'atx-heading' : 'setext-heading',
            labels,
            options: { cjkEmphasis, superSubScript, footnote, texMathDollars, texMathGfm, texMathSingleBackslash, texMathDoubleBackslash, highlightSyntax, inlineDiff },
        });

        const content = tokensToPlainText(tokens).trim();
        const githubSlug = claimSlug(content);
        if (block.parent !== scrollPage)
            continue;

        items.push({
            content,
            contentHtml: tokensToInlineHtml(tokens).trim(),
            lvl: block.meta.level,
            slug: stableSlug(block),
            githubSlug,
        });
    }

    return items;
}
