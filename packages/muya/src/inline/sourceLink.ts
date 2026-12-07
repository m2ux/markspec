import type { Token, Tokens } from 'marked';
import { Marked } from 'marked';
import { decodeMarkdownString } from '../utils/markdownEscape';
import referenceDefinitionTabs from '../utils/marked/extensions/referenceDefinitionTabs';
import getFrontMatterInfo from '../utils/marked/frontMatter';

interface ISourceLink {
    href: string;
    title: string;
    label: string;
}

// Nested block tokens omit source markers such as "> " and list indentation.
// Match their lines in order and translate the clicked offset into the token.
function locate(raw: string, source: string, from: number, offset: number) {
    const lines = raw.split('\n');
    const start = source.indexOf(lines[0], from);
    if (start < 0)
        return null;
    if (source.startsWith(raw, start))
        return { point: offset - start, end: start + raw.length };

    let end = start + lines[0].length;
    let point = offset >= start && offset < end ? offset - start : -1;
    let length = lines[0].length;
    for (const line of lines.slice(1)) {
        const newline = source.indexOf('\n', end);
        if (newline < 0)
            return null;
        const lineStart = source.indexOf(line, newline + 1);
        if (lineStart < 0 || source.slice(newline + 1, lineStart).includes('\n'))
            return null;
        end = lineStart + line.length;
        if (offset >= lineStart && offset < end)
            point = length + 1 + offset - lineStart;
        length += 1 + line.length;
    }
    return { point, end };
}

function linkInTable(table: Tokens.Table, offset: number): ISourceLink | null {
    const lines = table.raw.split('\n');
    let row = 0;
    while (row < lines.length && offset > lines[row].length) {
        offset -= lines[row].length + 1;
        row++;
    }
    const line = lines[row];
    const cells = row === 0 ? table.header : table.rows[row - 2];
    if (!line || !cells)
        return null;

    let start = 0;
    let column = 0;
    for (let end = 0; end <= line.length; end++) {
        if (line[end] === '\\' && end + 1 < line.length) {
            end++;
            continue;
        }
        if (end < line.length && line[end] !== '|')
            continue;
        const cellSource = line.slice(start, end);
        if (start > 0 || cellSource.trim()) {
            if (offset >= start && offset < end) {
                // Marked removes the backslash from escaped pipes inside cells.
                const rawOffset = offset - start;
                let point = rawOffset;
                const source = cellSource.replace(/\\\|/g, (_, index: number) => {
                    if (index < rawOffset)
                        point--;
                    return '|';
                });
                return linkIn(cells[column]?.tokens ?? [], source, point);
            }
            column++;
        }
        start = end + 1;
    }
    return null;
}

function linkIn(tokens: Token[], source: string, offset: number): ISourceLink | null {
    let from = 0;
    for (const token of tokens) {
        if (!token.raw)
            continue;
        const location = locate(token.raw, source, from, offset);
        if (!location)
            continue;
        from = location.end;
        if (location.point < 0 || location.point >= token.raw.length)
            continue;
        if (token.type === 'link') {
            const { href, title, text } = token as Tokens.Link;
            return { href: decodeMarkdownString(href), title: decodeMarkdownString(title ?? ''), label: text };
        }
        if (token.type === 'table')
            return linkInTable(token as Tokens.Table, location.point);
        const nested = token.type === 'list'
            ? (token as Tokens.List).items
            : 'tokens' in token && Array.isArray(token.tokens) ? token.tokens as Token[] : [];
        return linkIn(nested, token.raw, location.point);
    }
    return null;
}

export function sourceLinkAt(markdown: string, line: number, column: number): ISourceLink | null {
    const source = markdown.replace(/\r\n?/g, '\n');
    const lines = source.split('\n');
    if (line < 0 || line >= lines.length || column < 0 || column >= lines[line].length)
        return null;
    const { token, src } = getFrontMatterInfo(source);
    const offset = lines.slice(0, line).reduce((total, text) => total + text.length + 1, column)
        - (token?.raw.length ?? 0);
    if (offset < 0)
        return null;
    return linkIn(new Marked(referenceDefinitionTabs()).lexer(src), src, offset);
}
