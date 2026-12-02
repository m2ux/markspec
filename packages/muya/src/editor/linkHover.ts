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
}

function hoveredLink(target: EventTarget | null): ILinkHover | null {
    const diagramLink = findDiagramLink(target);
    if (diagramLink) {
        const href = getDiagramLinkHref(diagramLink);
        return href ? { href, title: getDiagramLinkTooltip(diagramLink), element: diagramLink } : null;
    }
    const link = target instanceof HTMLElement ? target.closest<HTMLElement>(`${LINK_SELECTOR}, a[href]`) : null;
    if (!(link instanceof HTMLElement))
        return null;
    const href = getLinkInfo(link)?.href ?? link.getAttribute('href');
    // Reading mode adds the target to a link's title only while it is hovered.
    const title = (link.getAttribute('title') ?? '').split('\n')[0];
    return href ? { href, title: title === href ? '' : title, element: link } : null;
}

/**
 * Emits `link-hover` when the pointer moves onto a link, text or diagram, in either mode, and
 * `link-hover-end` with the same element when it leaves.
 */
export function attachLinkHoverEvents(muya: Muya): void {
    const { domNode, eventCenter } = muya;
    let current: ILinkHover | null = null;
    const leave = () => {
        if (current)
            eventCenter.emit('link-hover-end', current);
        current = null;
    };

    eventCenter.attachDOMEvent(domNode, 'mouseover', (event) => {
        const link = hoveredLink(event.target);
        if (link?.element === current?.element)
            return;
        leave();
        current = link;
        if (current)
            eventCenter.emit('link-hover', current);
    });
    eventCenter.attachDOMEvent(domNode, 'mouseout', (event) => {
        if (!current || !(event instanceof MouseEvent))
            return;
        if (!(event.relatedTarget instanceof Node) || !current.element.contains(event.relatedTarget))
            leave();
    });
}
