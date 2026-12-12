import type { Labels, Token } from '../../../inline/model/types';
import type { Muya } from '../../../muya';
import type { IFrontmatterMeta, IFrontmatterState, TState } from '../../../state/types';
import type { FrontmatterPath } from './frontmatterEdit';
import type Frontmatter from './index';
import { parse } from 'yaml';
import { tokenizer } from '../../../inline/lexer';
import { normalizeReferenceLabel } from '../../../inline/referenceLabel';
import { findCodeLinks } from '../../../inline/renderer/codeLinks';
import logger from '../../../utils/logger';
import { sanitizeHyperlink } from '../../../utils/url';
import Parent from '../../base/parent';
import { setYamlScalar } from './frontmatterEdit';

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

// Cell showing a single value → where that value sits in the front matter.
const valuePaths = new WeakMap<Element, FrontmatterPath>();

const pathKey = (path: FrontmatterPath) => JSON.stringify(path);

// A bare file reference occupies the entire scalar.
const FILE_REFERENCE = /^(?:(?:\.{1,2}[/\\]|[/\\]|[a-z]:[/\\])(?:[^\s<>"'#[\]]| )+|[\p{L}\p{N}_%./\\-]+\.(?:md|markdown|json|yaml|yml|toml|txt))(?:#[^\s<>"']+)?$/iu;

function renderScalar(node: HTMLElement, text: string, labels: Labels): void {
    node.replaceChildren();
    let offset = 0;
    const appendLink = (start: number, end: number, href: string, title = '', localPath = false) => {
        if (!localPath && !sanitizeHyperlink(href))
            return;
        // Keys own the table toggle, and inferred paths are only preview candidates.
        const hoverOnly = node.tagName === 'TH' || localPath;
        const link = document.createElement(hoverOnly ? 'span' : 'a');
        link.className = 'mu-frontmatter-link';
        if (hoverOnly)
            link.dataset.previewHref = href;
        else
            link.setAttribute('href', href);
        link.draggable = false;
        link.textContent = text.slice(start, end);
        if (title)
            link.title = title;
        node.append(text.slice(offset, start), link);
        offset = end;
    };
    const reference = text.trim();
    if (FILE_REFERENCE.test(reference)) {
        const start = text.indexOf(reference);
        appendLink(start, start + reference.length, reference, '', true);
        node.append(text.slice(offset));
        return;
    }
    const appendTokens = (tokens: Token[]) => {
        for (const token of tokens) {
            const { start, end } = token.range;
            if (token.type === 'link') {
                appendLink(start, end, token.href, token.title);
            }
            else if (token.type === 'reference_link') {
                const target = labels.get(normalizeReferenceLabel(token.label));
                if (target)
                    appendLink(start, end, target.href, target.title);
            }
            else if (token.type === 'auto_link') {
                appendLink(start, end, token.isLink ? token.href : `mailto:${token.email}`);
            }
            else if (token.type === 'auto_link_extension') {
                const href = token.www ? `http://${token.www}` : token.url || `mailto:${token.email}`;
                appendLink(start, end, href);
            }
            else if (token.type === 'strong' || token.type === 'em' || token.type === 'del') {
                appendTokens(token.children);
            }
            else if (token.type === 'inline_code') {
                for (const link of findCodeLinks(token.raw))
                    appendLink(start + link.start, start + link.end, link.href, link.title);
            }
        }
    };
    appendTokens(tokenizer(text, { profile: 'inline', labels }));
    node.append(text.slice(offset));
}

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

// `path` is given for value cells and left out for key headers.
function cell(tag: 'td' | 'th', value: unknown, labels: Labels, path?: FrontmatterPath): HTMLTableCellElement {
    const node = document.createElement(tag);
    if (isStructured(value)) {
        node.append(renderValue(value, false, labels, path ?? []));
        return node;
    }
    if (typeof value === 'string')
        renderScalar(node, value, labels);
    else if (value instanceof Date)
        node.textContent = value.toISOString();
    else if (value != null)
        node.textContent = String(value);
    if (path) {
        valuePaths.set(node, path);
        node.dataset.path = pathKey(path);
    }
    return node;
}

// The root mapping lists keys down the left; nested mappings list keys across
// the top, so each level alternates direction and deep trees stay compact.
function renderValue(value: Structured, isRoot: boolean, labels: Labels, path: FrontmatterPath = []): HTMLTableElement {
    const table = document.createElement('table');
    const body = table.createTBody();

    if (Array.isArray(value)) {
        value.forEach((item, index) => body.insertRow().append(cell('td', item, labels, [...path, index])));
    }
    else if (isRoot) {
        for (const [key, item] of Object.entries(value)) {
            const row = body.insertRow();
            const header = cell('th', key, labels);
            const valueCell = cell('td', item, labels, [...path, key]);
            makeToggle(header, valueCell, item);
            row.append(header, valueCell);
        }
    }
    else {
        const entries = Object.entries(value);
        const head = table.createTHead().insertRow();
        const row = body.insertRow();
        for (const [key, item] of entries) {
            const header = cell('th', key, labels);
            const valueCell = cell('td', item, labels, [...path, key]);
            makeToggle(header, valueCell, item);
            head.append(header);
            row.append(valueCell);
        }
    }

    return table;
}

/**
 * Front matter shown as nested tables, in reading mode and while the cursor is outside the source.
 * It stays empty when the text does not parse to a mapping or list, and CSS then keeps the source
 * visible. While editing YAML, each value cell can be edited in place.
 */
class FrontmatterPreview extends Parent {
    private _meta: IFrontmatterMeta;
    private _labels: Labels = new Map();
    // The cell focus is moving to while an edit commits; committing re-renders the tables.
    private _nextFocusPath: string | undefined;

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

    private get _canEdit(): boolean {
        return !this.muya.isReadOnly && this._meta.lang === 'yaml';
    }

    private get _frontmatter(): Frontmatter {
        return this.parent as Frontmatter;
    }

    // Editability follows the document's mode at the moment a cell is entered.
    private _prepareCell(target: EventTarget | null): void {
        const valueCell = target instanceof Element ? target.closest('td[data-path]') : null;
        if (valueCell instanceof HTMLElement)
            valueCell.contentEditable = this._canEdit ? 'plaintext-only' : 'false';
    }

    private _commit(valueCell: HTMLElement, next: EventTarget | null): void {
        const path = valuePaths.get(valueCell);
        const input = valueCell.textContent ?? '';
        if (!path || !this._canEdit)
            return;
        if (input === valueCell.dataset.value) {
            renderScalar(valueCell, input, this._labels);
            return;
        }
        const content = this._frontmatter.lastContentInDescendant();
        const text = content ? setYamlScalar(content.text, path, input) : null;
        if (!content || text === null) {
            renderScalar(valueCell, valueCell.dataset.value ?? '', this._labels);
            return;
        }
        this._nextFocusPath = next instanceof HTMLElement && this.domNode!.contains(next)
            ? next.dataset.path
            : undefined;
        this.muya.editor.transact(() => {
            content.text = text;
            content.update();
        }, true);
        this._nextFocusPath = undefined;
    }

    /** Places the cursor in the front matter source, which then replaces the tables. */
    editSource(): void {
        this._frontmatter.lastContentInDescendant()?.setCursor(0, 0, true);
    }

    private _attachDOMEvents() {
        const domNode = this.domNode!;
        // Focusing on mousedown would scroll the header into view and shift the table under the pointer.
        domNode.addEventListener('mousedown', (event) => {
            if (event.target instanceof Element && event.target.closest('th[aria-expanded]'))
                event.preventDefault();
            this._prepareCell(event.target);
        });
        domNode.addEventListener('focusin', (event) => {
            const valueCell = event.target instanceof HTMLElement && event.target.matches('td[data-path]')
                ? event.target
                : null;
            if (valueCell)
                valueCell.dataset.value = valueCell.textContent ?? '';
        });
        domNode.addEventListener('focusout', (event) => {
            if (event.target instanceof HTMLElement && event.target.matches('td[data-path]'))
                this._commit(event.target, event.relatedTarget);
        });
        domNode.addEventListener('click', (event) => {
            if (event.target instanceof Element && event.target.closest('a.mu-frontmatter-link'))
                event.preventDefault();
            if (event.target instanceof Element && event.target.closest('.mu-frontmatter-edit-source'))
                this.editSource();
        });
        domNode.addEventListener('click', (event) => {
            const header = event.target instanceof Element ? event.target.closest('th[aria-expanded]') : null;
            if (header)
                toggle(header);
        });
        domNode.addEventListener('keydown', (event) => {
            const valueCell = event.target instanceof HTMLElement && event.target.matches('td[data-path]')
                ? event.target
                : null;
            if (valueCell && valueCell.isContentEditable && !event.isComposing) {
                // Native Select All reaches past the cell to the whole document.
                if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
                    event.preventDefault();
                    document.getSelection()?.selectAllChildren(valueCell);
                    return;
                }
                // Enter keeps the edit and Escape drops it; both leave the cell.
                if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    valueCell.blur();
                }
                else if (event.key === 'Escape') {
                    event.preventDefault();
                    valueCell.textContent = valueCell.dataset.value ?? '';
                    valueCell.blur();
                }
                return;
            }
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

    refreshReferenceLinks(): void {
        const previous = this._labels;
        const labels = this.muya.editor.inlineEngine.collectReferenceDefinitions();
        this._labels = labels;
        if (labels === previous || (labels.size === previous.size && [...labels].every(([label, target]) => {
            const old = previous.get(label);
            return old?.href === target.href && old.title === target.title;
        }))) {
            return;
        }

        for (const cell of this.domNode!.querySelectorAll<HTMLElement>('th, td[data-path]')) {
            const text = cell.textContent ?? '';
            if (text.includes('[') && !cell.contains(document.activeElement))
                renderScalar(cell, text, labels);
        }
    }

    update(text: string) {
        // Re-rendering keeps a focused cell, or the one focus was moving to, focused.
        const active = document.activeElement;
        const focusedPath = active instanceof HTMLElement && this.domNode!.contains(active)
            ? active.dataset.path
            : undefined;
        const nextFocusPath = this._nextFocusPath;
        this._nextFocusPath = undefined;
        let value: unknown = null;
        try {
            value = parseFrontmatter(text, this._meta);
        }
        catch (error) {
            debug.warn(error);
        }

        this._labels = this.muya.editor.inlineEngine.collectReferenceDefinitions();
        const table = isStructured(value) && Object.keys(value).length > 0
            ? renderValue(value, true, this._labels)
            : null;
        this.domNode!.replaceChildren(...(table ? [table, this._renderEditSourceButton()] : []));
        if (this.muya.options.frontmatterCollapsed)
            setFrontmatterExpanded(this.domNode!, false);
        if (focusedPath !== undefined)
            this._refocus(focusedPath);
        // The click moving focus finishes on the cell this render replaced, so focus follows after it.
        else if (nextFocusPath !== undefined)
            setTimeout(() => this._refocus(nextFocusPath));
    }

    private _renderEditSourceButton(): HTMLButtonElement {
        const button = document.createElement('button');
        const label = this.muya.i18n.t('Edit source');
        button.type = 'button';
        button.className = 'mu-frontmatter-edit-source';
        button.textContent = label;
        button.setAttribute('aria-label', label);
        return button;
    }

    private _refocus(path: string): void {
        const valueCell = [...this.domNode!.querySelectorAll<HTMLElement>('td[data-path]')]
            .find(node => node.dataset.path === path);
        if (!valueCell)
            return;
        this._prepareCell(valueCell);
        valueCell.focus();
        const range = document.createRange();
        range.selectNodeContents(valueCell);
        range.collapse(false);
        document.getSelection()?.removeAllRanges();
        document.getSelection()?.addRange(range);
    }
}

export default FrontmatterPreview;
