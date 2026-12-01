import type { Muya } from '../../../muya';
import type { IFrontmatterMeta, IFrontmatterState, TState } from '../../../state/types';
import { parse } from 'yaml';
import logger from '../../../utils/logger';
import Parent from '../../base/parent';

const debug = logger('frontmatterPreview:');

type Structured = Record<string, unknown> | unknown[];

function isStructured(value: unknown): value is Structured {
    return typeof value === 'object' && value !== null && !(value instanceof Date);
}

// `{`-style JSON front matter is stored without its outer braces.
function parseFrontmatter(text: string, meta: IFrontmatterMeta): unknown {
    if (meta.lang === 'json')
        return JSON.parse(meta.style === '{' ? `{${text}}` : text);
    if (meta.lang === 'yaml')
        return parse(text);
    return null;
}

const COLLAPSED_CLASS = 'mu-frontmatter-collapsed';

// Key header → the cell holding that key's value; in nested mappings they sit in different rows.
const toggleTargets = new WeakMap<Element, HTMLTableCellElement>();

function makeToggle(header: HTMLTableCellElement, valueCell: HTMLTableCellElement, value: unknown) {
    if (!isStructured(value))
        return;
    header.setAttribute('role', 'button');
    header.setAttribute('tabindex', '0');
    header.setAttribute('aria-expanded', 'true');
    toggleTargets.set(header, valueCell);
}

function setExpanded(header: Element, expanded: boolean) {
    const valueCell = toggleTargets.get(header);
    if (!valueCell)
        return;
    valueCell.classList.toggle(COLLAPSED_CLASS, !expanded);
    header.setAttribute('aria-expanded', String(expanded));
}

function toggle(header: Element) {
    setExpanded(header, header.getAttribute('aria-expanded') !== 'true');
}

/** Expands or collapses every key of the front matter tables under `root`. */
export function setFrontmatterExpanded(root: ParentNode, expanded: boolean) {
    for (const header of root.querySelectorAll('.mu-frontmatter-preview th[aria-expanded]'))
        setExpanded(header, expanded);
}

function cell(tag: 'td' | 'th', value: unknown): HTMLTableCellElement {
    const node = document.createElement(tag);
    if (isStructured(value))
        node.append(renderValue(value, false));
    else if (value instanceof Date)
        node.textContent = value.toISOString();
    else if (value != null)
        node.textContent = String(value);
    return node;
}

// The root mapping lists keys down the left; nested mappings list keys across
// the top, so each level alternates direction and deep trees stay compact.
function renderValue(value: Structured, isRoot: boolean): HTMLTableElement {
    const table = document.createElement('table');
    const body = table.createTBody();

    if (Array.isArray(value)) {
        for (const item of value)
            body.insertRow().append(cell('td', item));
    }
    else if (isRoot) {
        for (const [key, item] of Object.entries(value)) {
            const row = body.insertRow();
            const header = cell('th', key);
            const valueCell = cell('td', item);
            makeToggle(header, valueCell, item);
            row.append(header, valueCell);
        }
    }
    else {
        const entries = Object.entries(value);
        const head = table.createTHead().insertRow();
        const row = body.insertRow();
        for (const [key, item] of entries) {
            const header = cell('th', key);
            const valueCell = cell('td', item);
            makeToggle(header, valueCell, item);
            head.append(header);
            row.append(valueCell);
        }
    }

    return table;
}

/**
 * Reading-mode view of front matter as nested tables. It stays empty when the
 * text does not parse to a mapping or list, and CSS then keeps the source visible.
 */
class FrontmatterPreview extends Parent {
    private _meta: IFrontmatterMeta;

    static override blockName = 'frontmatter-preview';

    static create(muya: Muya, state: IFrontmatterState) {
        return new FrontmatterPreview(muya, state);
    }

    override get path() {
        debug.warn('You can never call `get path` in frontmatterPreview');
        return [];
    }

    constructor(muya: Muya, { text, meta }: IFrontmatterState) {
        super(muya);
        this.tagName = 'div';
        this._meta = meta;
        this.classList = ['mu-frontmatter-preview'];
        this.attributes = {
            spellcheck: 'false',
            contenteditable: 'false',
        };
        this.createDomNode();
        this._attachDOMEvents();
        this.update(text);
    }

    private _attachDOMEvents() {
        const domNode = this.domNode!;
        // Focusing on mousedown would scroll the header into view and shift the table under the pointer.
        domNode.addEventListener('mousedown', (event) => {
            if (event.target instanceof Element && event.target.closest('th[aria-expanded]'))
                event.preventDefault();
        });
        domNode.addEventListener('click', (event) => {
            const header = event.target instanceof Element ? event.target.closest('th[aria-expanded]') : null;
            if (header)
                toggle(header);
        });
        domNode.addEventListener('keydown', (event) => {
            const header = event.target instanceof Element ? event.target.closest('th[aria-expanded]') : null;
            if (!header || (event.key !== 'Enter' && event.key !== ' '))
                return;
            event.preventDefault();
            toggle(header);
        });
    }

    override getState(): TState {
        debug.warn('You can never call `getState` in frontmatterPreview');
        return {} as TState;
    }

    update(text: string) {
        let value: unknown = null;
        try {
            value = parseFrontmatter(text, this._meta);
        }
        catch (error) {
            debug.warn(error);
        }

        const table = isStructured(value) && Object.keys(value).length > 0
            ? renderValue(value, true)
            : null;
        this.domNode!.replaceChildren(...(table ? [table] : []));
        if (this.muya.options.frontmatterCollapsed)
            setFrontmatterExpanded(this.domNode!, false);
    }
}

export default FrontmatterPreview;
