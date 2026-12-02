import type { Muya } from '../muya';
import { getLinkInfo } from '../utils/getLinkInfo';
import { LINK_SELECTOR } from './linkMouseEvents';

export function prepareReadingLinks(container: HTMLElement): void {
    for (const link of container.querySelectorAll<HTMLElement>(`${LINK_SELECTOR}, a[href]`)) {
        const href = getLinkInfo(link)?.href ?? link.getAttribute('href');
        if (!href)
            continue;
        link.setAttribute('href', href);
        link.setAttribute('tabindex', '0');
        link.setAttribute('role', 'link');
    }
}

// The link a pointer is over while reading, and the title it had before its target was added.
interface IHoveredLink { link: HTMLElement; ownTitle: string | null }

// Hovering a link shows where it goes, fragment included, under the link's own title if it has
// one, unless the host previews it; diagram links carry their own <title> tooltip. The title is restored when the pointer
// leaves, so the attribute keeps meaning the link's own title.
function showLinkTarget(link: HTMLElement, previewable?: (href: string) => boolean): IHoveredLink | null {
    const href = getLinkInfo(link)?.href ?? link.getAttribute('href');
    if (!href || previewable?.(href))
        return null;
    const ownTitle = link.getAttribute('title');
    link.setAttribute('title', ownTitle ? `${ownTitle}\n${href}` : href);
    return { link, ownTitle };
}

function restoreLinkTitle({ link, ownTitle }: IHoveredLink): void {
    if (ownTitle === null)
        link.removeAttribute('title');
    else
        link.setAttribute('title', ownTitle);
}

function getReadingImage(target: Element): HTMLImageElement | null {
    const image = target.closest<HTMLImageElement>('img');
    return image && !image.closest('button, [role="button"], .mu-icon') ? image : null;
}

export function attachReadingEvents(muya: Muya): () => void {
    const { domNode, eventCenter } = muya;
    let linkTimer: ReturnType<typeof setTimeout> | undefined;
    const cancelLink = () => clearTimeout(linkTimer);
    const attach = (type: string, handler: EventListener) => {
        eventCenter.attachDOMEvent(domNode, type, (event) => {
            if (muya.isReadOnly)
                handler(event);
        }, true);
    };
    const blockMutation = (event: Event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
    };
    const activate = (event: Event) => {
        if (!(event.target instanceof Element))
            return;
        // DiagramPreview owns activation, including links and PlantUML images inside it.
        if (event.target.closest('.mu-diagram-preview'))
            return;
        const link = event.target.closest<HTMLElement>(`${LINK_SELECTOR}, a[href]`);
        if (!link) {
            const image = getReadingImage(event.target);
            if (event instanceof MouseEvent && image)
                eventCenter.emit('preview-image', { data: image.src });
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        cancelLink();
        const followLink = () => {
            if (muya.isReadOnly && domNode.isConnected && domNode.contains(link)) {
                eventCenter.emit('format-click', {
                    event,
                    formatType: 'link',
                    data: getLinkInfo(link) ?? { href: link.getAttribute('href') },
                });
            }
        };
        if (event instanceof KeyboardEvent)
            followLink();
        else if (event instanceof MouseEvent && event.detail <= 1 && document.getSelection()?.isCollapsed !== false)
            linkTimer = setTimeout(followLink, 300);
    };

    for (const type of ['beforeinput', 'paste', 'cut', 'drop', 'dragover'])
        attach(type, blockMutation);
    attach('click', activate);
    attach('dblclick', cancelLink);
    attach('keydown', (event) => {
        if (!(event instanceof KeyboardEvent))
            return;
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
            event.preventDefault();
            muya.selectAll();
        }
        else if (event.key === 'Enter') {
            activate(event);
        }
    });
    let hovered: IHoveredLink | null = null;
    const leaveLink = () => {
        if (hovered)
            restoreLinkTitle(hovered);
        hovered = null;
    };
    attach('mouseover', (event) => {
        const link = event.target instanceof HTMLElement
            ? event.target.closest<HTMLElement>(`${LINK_SELECTOR}, a[href]`)
            : null;
        if (link === hovered?.link)
            return;
        leaveLink();
        // Diagram links are SVG anchors, which HTML labels inside them can match.
        if (link instanceof HTMLElement)
            hovered = showLinkTarget(link, muya.options.previewableLink);
    });
    // Not limited to reading mode: a title must also be restored when editing starts mid-hover.
    eventCenter.attachDOMEvent(domNode, 'mouseout', (event) => {
        if (!(event instanceof MouseEvent) || !hovered)
            return;
        if (!(event.relatedTarget instanceof Node) || !hovered.link.contains(event.relatedTarget))
            leaveLink();
    });
    attach('contextmenu', (event) => {
        if (!(event.target instanceof Element))
            return;
        const link = event.target.closest<HTMLElement>(`${LINK_SELECTOR}, a[href]`);
        event.preventDefault();
        eventCenter.emit('reading-context-menu', {
            event,
            href: link ? (getLinkInfo(link)?.href ?? link.getAttribute('href')) : null,
            image: getReadingImage(event.target)?.src,
        });
    });
    // EventCenter owns DOM listener cleanup; only the delayed activation needs separate disposal.
    return cancelLink;
}
