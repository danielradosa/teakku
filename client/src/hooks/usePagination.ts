import { useRef, useState } from 'react'

export const ITEMS_PER_PAGE = 6

/**
 * Splits a list into pages of six. A new `resetKey` (other filters, a record
 * just added) goes back to page 1; a list that shrinks shows its last page.
 * Put `headingRef` on the list's heading, with the `list-heading` class: a page
 * change scrolls back up to it when it is out of view.
 */
export function usePagination<T>(items: T[], resetKey = '') {
    const headingRef = useRef<HTMLHeadingElement>(null)
    const [wantedPage, setWantedPage] = useState(1)
    const [currentKey, setCurrentKey] = useState(resetKey)

    if (currentKey !== resetKey) {
        setCurrentKey(resetKey)
        setWantedPage(1)
    }

    const pageCount = Math.max(1, Math.ceil(items.length / ITEMS_PER_PAGE))
    const page = Math.min(wantedPage, pageCount)
    const pageItems = items.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE)

    const goToPage = (next: number) => {
        setWantedPage(next)
        const heading = headingRef.current
        if (!heading) return
        // The scroll margin is the height the sticky bars cover.
        const covered = parseFloat(getComputedStyle(heading).scrollMarginTop) || 0
        if (heading.getBoundingClientRect().top < covered) heading.scrollIntoView()
    }

    return { pageItems, page, pageCount, goToPage, headingRef }
}
