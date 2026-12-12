import type { Muya } from '../muya';
import { findDiagramLink, getDiagramLinkHref, getDiagramLinkTooltip } from '../utils/diagram/links';
import { getLinkInfo } from '../utils/getLinkInfo';
import { LINK_SELECTOR } from './linkMouseEvents';

/** The link under the pointer, as `link-hover` reports it. */
export interface ILinkHover {
    href: string;
    /** The link's own title or diagram tooltip, without its target. */
    title: string;
    element: Element;
    /** Controls the native tooltip for this hover. */
    setTooltipVisible: (visible: boolean) => void;
}

interface IActiveLinkHover extends ILinkHover {
    restoreTooltip: () => void;
}

const authoredTitles = new WeakMap<Element, string>();
const HOVER_LINK_SELECTOR = `${LINK_SELECTOR}, a[href], .mu-frontmatter-link[data-preview-href]`;

export function renderedLinkAt(target: EventTarget | null) {
    const diagram = findDiagramLink(target);
    if (diagram) {
        const href = getDiagramLinkHref(diagram);
        if (!href)
            return null;
        return { href, title: getDiagramLinkTooltip(diagram), label: diagram.querySelector('.nodeLabel, text')?.textContent ?? '', element: diagram };
    }
    const link = target instanceof Element ? target.closest<HTMLElement>(HOVER_LINK_SELECTOR) : null;
    if (!(link instanceof HTMLElement))
        return null;
    const href = getLinkInfo(link)?.href ?? link.getAttribute('href') ?? link.dataset.previewHref;
    return href
        ? { href, title: authoredTitles.get(link) ?? link.getAttribute('title') ?? '', label: link.textContent ?? '', element: link }
        : null;
}

function setLinkTitle(link: HTMLElement, title: string | null): void {
    if (title === null)
        link.removeAttribute('title');
    else
        link.setAttribute('title', title);
}

function hoveredLink(target: EventTarget | null, readOnly: boolean): IActiveLinkHover | null {
    const diagramLink = findDiagramLink(target);
    if (diagramLink) {
        const href = getDiagramLinkHref(diagramLink);
        if (!href)
            return null;
        const tooltip = diagramLink.querySelector(':scope > title');
        const setTooltipVisible = (visible: boolean) => {
            if (!tooltip)
                return;
            if (visible && !tooltip.parentNode)
                diagramLink.prepend(tooltip);
            else if (!visible)
                tooltip.remove();
        };
        return {
            href,
            title: getDiagramLinkTooltip(diagramLink),
            element: diagramLink,
            setTooltipVisible,
            restoreTooltip: () => setTooltipVisible(true),
        };
    }
    const link = target instanceof HTMLElement ? target.closest<HTMLElement>(HOVER_LINK_SELECTOR) : null;
    if (!(link instanceof HTMLElement))
        return null;
    const href = getLinkInfo(link)?.href ?? link.getAttribute('href') ?? link.dataset.previewHref;
    if (!href)
        return null;
    const title = link.getAttribute('title');
    const tooltip = readOnly ? (title ? `${title}\n${href}` : href) : title;
    return {
        href,
        title: title ?? '',
        element: link,
        setTooltipVisible: (visible) => {
            authoredTitles.set(link, title ?? '');
            setLinkTitle(link, visible ? tooltip : '');
        },
        restoreTooltip: () => {
            authoredTitles.delete(link);
            setLinkTitle(link, title);
        },
    };
}

/**
 * Emits `link-hover` when the pointer moves onto a link, text or diagram, in either mode, and
 * `link-hover-end` with the same element when it leaves.
 */
export function attachLinkHoverEvents(muya: Muya): void {
    const { domNode, eventCenter } = muya;
    let current: IActiveLinkHover | null = null;
    const leave = () => {
        if (current) {
            current.restoreTooltip();
            eventCenter.emit('link-hover-end', current);
        }
        current = null;
    };

    eventCenter.attachDOMEvent(domNode, 'mouseover', (event) => {
        const link = hoveredLink(event.target, muya.isReadOnly);
        if (link?.element === current?.element)
            return;
        leave();
        current = link;
        if (current) {
            current.setTooltipVisible(true);
            eventCenter.emit('link-hover', current);
        }
    });
    eventCenter.attachDOMEvent(domNode, 'mouseout', (event) => {
        if (!current || !(event instanceof MouseEvent))
            return;
        if (!(event.relatedTarget instanceof Node) || !current.element.contains(event.relatedTarget))
            leave();
    });
}
