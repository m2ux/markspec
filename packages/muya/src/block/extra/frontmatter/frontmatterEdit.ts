import { Document, isCollection, isScalar, parse, parseDocument, Scalar } from 'yaml';

/** A front matter value cell; while it is being edited it acts as a separate text field. */
export const FRONTMATTER_VALUE_SELECTOR = '.mu-frontmatter-preview td[data-path]';

/** Whether `element` is a front matter value being edited in place. */
export function isEditingFrontmatterValue(element: Element | null): element is HTMLElement {
    return element instanceof HTMLElement && element.isContentEditable && element.matches(FRONTMATTER_VALUE_SELECTOR);
}

/** Keys and list indexes from the front matter root to one value. */
export type FrontmatterPath = Array<string | number>;

// Text typed over a number, boolean or empty value keeps that kind of value when it reads as one.
function scalarFromInput(input: string): unknown {
    const trimmed = input.trim();
    if (trimmed === '')
        return null;
    try {
        const value = parse(trimmed);
        if (typeof value === 'number' || typeof value === 'boolean')
            return value;
    }
    catch {
        // Not a YAML scalar on its own: keep it as text.
    }
    return input;
}

function renderScalar(value: unknown, like: Scalar): string {
    const scalar = new Scalar(value);
    // Quoting is kept when it can still hold the text; plain style is left to the stringifier,
    // which quotes text that would otherwise read as another type.
    if (typeof value === 'string' && (like.type === Scalar.QUOTE_DOUBLE || like.type === Scalar.QUOTE_SINGLE))
        scalar.type = like.type;
    return new Document(scalar).toString({ lineWidth: 0 }).replace(/\n$/, '');
}

/**
 * Returns the YAML front matter `text` with the scalar at `path` set to `input`, or null when
 * that value cannot be set: the text does not parse, or the path does not lead to a scalar.
 * Only the value's own characters change when possible, so comments and layout elsewhere stay.
 */
export function setYamlScalar(text: string, path: FrontmatterPath, input: string): string | null {
    const doc = parseDocument(text);
    if (doc.errors.length > 0)
        return null;
    const node = doc.getIn(path, true);
    if (!isScalar(node))
        return null;
    const value = typeof node.value === 'string' ? input : scalarFromInput(input);
    if (value === node.value)
        return text;

    const parent = path.length > 1 ? doc.getIn(path.slice(0, -1), true) : doc.contents;
    const inFlow = isCollection(parent) && !!parent.flow;
    const blockScalar = node.type === Scalar.BLOCK_LITERAL || node.type === Scalar.BLOCK_FOLDED;
    let result: string;
    if (!node.range || inFlow || blockScalar || input.includes('\n')) {
        node.value = value;
        if (typeof value === 'string' && value.includes('\n'))
            node.type = Scalar.BLOCK_LITERAL;
        result = doc.toString({ lineWidth: 0 });
        if (!text.endsWith('\n'))
            result = result.replace(/\n$/, '');
    }
    else {
        const [start, end] = node.range;
        let rendered = renderScalar(value, node);
        // An empty value (`key:`) has no space after its colon yet.
        if (start === end && !/\s$/.test(text.slice(0, start)))
            rendered = ` ${rendered}`;
        result = text.slice(0, start) + rendered + text.slice(end);
    }

    const check = parseDocument(result);
    if (check.errors.length > 0 || check.getIn(path) !== value)
        return null;
    return result;
}
