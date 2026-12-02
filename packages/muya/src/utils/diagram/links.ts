const XLINK_NS = 'http://www.w3.org/1999/xlink';

// Mermaid writes `xlink:href`; SVG 2 and other renderers may use plain `href`.
export function getDiagramLinkHref(link: Element): string | null {
    return link.getAttribute('href') || link.getAttributeNS(XLINK_NS, 'href') || null;
}

export function findDiagramLink(target: EventTarget | null): Element | null {
    if (!(target instanceof Element))
        return null;
    const link = target.closest('svg a');
    return link && getDiagramLinkHref(link) ? link : null;
}

/** A diagram link's own tooltip, as its source gave it, without the target added to it. */
export function getDiagramLinkTooltip(link: Element): string {
    return link.getAttribute('data-link-tooltip') ?? '';
}

// Replace Mermaid's body-level tooltip, which only reads a node's `title`
// attribute, with a native SVG <title> that shows the tooltip and the target.
// A target the host previews is left out, as for text links.
export function prepareDiagramLinks(target: HTMLElement, previewable?: (href: string) => boolean): void {
    const doc = target.ownerDocument;
    for (const link of target.querySelectorAll('svg a')) {
        const href = getDiagramLinkHref(link);
        if (!href)
            continue;

        const titled = link.querySelector('[title]');
        const tooltip = titled?.getAttribute('title')?.trim();
        titled?.removeAttribute('title');

        link.setAttribute('data-link-tooltip', tooltip ?? '');
        link.querySelector(':scope > title')?.remove();
        const text = previewable?.(href) ? tooltip : tooltip ? `${tooltip}\n${href}` : href;
        if (text) {
            const title = doc.createElementNS('http://www.w3.org/2000/svg', 'title');
            title.textContent = text;
            link.prepend(title);
        }

        // Reading-mode handlers such as Copy Link match `a[href]`. The host
        // resolves the link, so a `target` would only let Chromium open a window.
        link.removeAttribute('target');
        link.setAttribute('href', href);
        link.classList.add('mu-diagram-link');
    }
}
