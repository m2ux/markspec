import type { IReferenceDefinition, Token } from './model/types';
import { tokenizer } from './lexer';
import { getReferenceDefinition } from './referenceDefinitions';
import { normalizeReferenceLabel } from './referenceLabel';

interface ISourceLink {
    href: string;
    title: string;
    label: string;
}

export function sourceLinkAt(markdown: string, line: number, column: number): ISourceLink | null {
    const lines = markdown.split('\n');
    const text = lines[line];
    if (!text)
        return null;
    const labels = new Map<string, IReferenceDefinition>();
    for (const text of lines) {
        const { label, info } = getReferenceDefinition({ text });
        if (label && info && !labels.has(label))
            labels.set(label, info);
    }
    const find = (tokens: Token[]): ISourceLink | null => {
        for (const token of tokens) {
            if (token.range.start > column || token.range.end <= column)
                continue;
            if (token.type === 'link')
                return { href: token.href, title: token.title, label: token.anchor };
            if (token.type === 'reference_link') {
                const target = labels.get(normalizeReferenceLabel(token.label + token.backlash.second));
                return target ? { ...target, label: token.anchor } : null;
            }
            if (token.type === 'auto_link' || token.type === 'auto_link_extension') {
                const href = token.type === 'auto_link' ? token.href || token.email : token.url || token.www || token.email;
                return { href, title: '', label: href };
            }
            if ('children' in token && Array.isArray(token.children))
                return find(token.children);
        }
        return null;
    };
    return find(tokenizer(text, { labels }));
}
