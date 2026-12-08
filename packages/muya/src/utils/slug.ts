// Unicode-aware like GitHub, so CJK and accented headings keep an anchor (#5292).
export function generateGithubSlug(text: string): string {
    return text
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\s-]/gu, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
}

export const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6';

export function createHeadingSlugger(container: Element): (text: string) => string {
    const nextSuffix = new Map<string, number>();
    for (const { id } of container.querySelectorAll('[id]')) {
        if (id)
            nextSuffix.set(id, 1);
    }

    return (text) => {
        const base = generateGithubSlug(text) || 'heading';
        let slug = base;
        let suffix = nextSuffix.get(base) ?? 1;
        while (nextSuffix.has(slug))
            slug = `${base}-${suffix++}`;

        nextSuffix.set(base, suffix);
        nextSuffix.set(slug, 1);
        return slug;
    };
}
