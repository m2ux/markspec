import type { MarkedExtension, Token } from 'marked';
import type { IGithubAlertState } from '../../../state/types';
import { Lexer } from 'marked';
import { githubAlertIcon, githubAlertTitle, matchGithubAlertMarker } from '../../githubAlerts';

export interface IGithubAlertToken {
    type: 'githubAlert';
    raw: string;
    meta: IGithubAlertState['meta'];
    tokens: Token[];
}

function toGithubAlert(quote: Token, lexer: Lexer): IGithubAlertToken | null {
    if (quote.type !== 'blockquote' || !quote.tokens)
        return null;
    const firstIndex = quote.tokens.findIndex((token: Token) => token.type !== 'space');
    const first = quote.tokens[firstIndex];
    if (first?.type !== 'paragraph')
        return null;
    const newline = first.text.indexOf('\n');
    const marker = newline < 0 ? first.text : first.text.slice(0, newline);
    const type = matchGithubAlertMarker(marker);
    if (!type)
        return null;
    const inline = first.tokens?.length ? first.tokens : lexer.inlineTokens(first.text);
    if (inline[0]?.type === 'link')
        return null;
    const body = quote.tokens.slice(firstIndex + 1);
    if (newline >= 0) {
        const text = first.text.slice(newline + 1);
        if (text.trim())
            body.unshift({ ...first, raw: text, text, tokens: lexer.inlineTokens(text) });
    }
    if (!body.some((token: Token) => token.type !== 'space' && token.type !== 'def' && token.raw.trim()))
        return null;
    return {
        type: 'githubAlert',
        raw: quote.raw,
        meta: { type, ...(marker === `[!${type}]` ? {} : { marker }), ...(/\n[ \t]*\n/.test(first.raw) ? { blankLineAfterMarker: true } : {}) },
        tokens: body,
    };
}

/**
 * Unlike github.com, which only recognizes root alerts, alerts nested in list items, quotes and
 * other alerts are recognized too, as most other Markdown renderers do.
 */
export function normalizeGithubAlertTokens(tokens: Token[], lexer: Lexer): void {
    for (let index = 0; index < tokens.length; index++) {
        const alert = toGithubAlert(tokens[index], lexer);
        if (alert)
            tokens[index] = alert;
        const token = tokens[index];
        if (token.type === 'list') {
            for (const item of token.items)
                normalizeGithubAlertTokens(item.tokens, lexer);
        }
        else if ((token.type === 'blockquote' || token.type === 'githubAlert') && token.tokens) {
            normalizeGithubAlertTokens(token.tokens, lexer);
        }
    }
}

export default function githubAlertsExtension(enabled: boolean): MarkedExtension {
    if (!enabled)
        return {};
    return {
        hooks: {
            processAllTokens(tokens) {
                const lexer = new Lexer(this.options);
                if ('links' in tokens)
                    lexer.tokens.links = tokens.links;
                normalizeGithubAlertTokens(tokens, lexer);
                return tokens;
            },
        },
        extensions: [{
            name: 'githubAlert',
            childTokens: ['tokens'],
            renderer(token) {
                const { meta, tokens } = token as IGithubAlertToken;
                return `<div class="markdown-alert markdown-alert-${meta.type.toLowerCase()}"><p class="markdown-alert-title">${githubAlertIcon(meta.type)}${githubAlertTitle(meta.type)}</p>\n${this.parser.parse(tokens)}</div>\n`;
            },
        }],
    };
}
