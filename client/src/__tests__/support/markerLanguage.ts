import i18n from '@/lang'
import en from '@/lang/en.json'

// A test language in which every key of the language files reads as its own
// name, ‹key›. Text a page shows in it that is not such a marker did not come
// from the language files. A value with <a>…</a> tags (a <Trans> sentence with
// a link) keeps its tags, each run of text between them becoming the marker,
// so the link is still drawn.

const MARKER_LANGUAGE = 'x-marker'

type Key = keyof typeof en

export function marker(key: Key): string {
    return `‹${key}›`
}

function markerValue(key: Key): string {
    return en[key]
        .split(/(<\/?[a-z0-9]+>)/)
        .map(part => (/^<\/?[a-z0-9]+>$/.test(part) || part.trim() === '' ? part : marker(key)))
        .join('')
}

export async function switchToMarkerLanguage(): Promise<void> {
    if (!i18n.hasResourceBundle(MARKER_LANGUAGE, 'translation')) {
        i18n.addResourceBundle(
            MARKER_LANGUAGE,
            'translation',
            Object.fromEntries((Object.keys(en) as Key[]).map(key => [key, markerValue(key)])),
        )
    }
    await i18n.changeLanguage(MARKER_LANGUAGE)
}

export async function switchToEnglish(): Promise<void> {
    await i18n.changeLanguage('en')
}

/** Letters left in a text once the markers are taken out: words that did not come from the language files. */
export function unmarkedWords(text: string): string[] {
    return text.replace(/‹[a-z0-9_]+›/g, ' ').match(/[\p{L}][\p{L}\p{M}'’-]*/gu) ?? []
}

/**
 * Every piece of text in the element a user can see or hear that holds words
 * not from the language files: text, placeholders, accessible labels, titles
 * and image descriptions. `skip` leaves out elements (and what is inside them)
 * a test does not judge.
 */
export function untranslatedText(root: Element, skip: (el: Element) => boolean = () => false): string[] {
    const found: string[] = []
    const visit = (node: Node) => {
        if (node.nodeType === Node.TEXT_NODE) {
            const text = node.textContent ?? ''
            if (unmarkedWords(text).length > 0) found.push(text.trim())
            return
        }
        if (!(node instanceof Element) || skip(node)) return
        for (const attr of ['placeholder', 'aria-label', 'title', 'alt']) {
            const value = node.getAttribute(attr)
            if (value !== null && unmarkedWords(value).length > 0) found.push(`${attr}="${value}"`)
        }
        node.childNodes.forEach(visit)
    }
    visit(root)
    return found
}
