import { t } from 'i18next'

interface PaginationProps {
    page: number
    pageCount: number
    goToPage: (page: number) => void
    /** What is being paged, for screen readers: the list's own title. */
    label: string
}

export default function Pagination({ page, pageCount, goToPage, label }: PaginationProps) {
    if (pageCount < 2) return null

    const isFirst = page === 1
    const isLast = page === pageCount

    return (
        <nav className="pagination" aria-label={label}>
            <button
                type="button"
                className={`btn btn-ghost ${isFirst ? 'disabled' : ''}`}
                disabled={isFirst}
                onClick={() => goToPage(page - 1)}
            >
                {t('general_page_previous')}
            </button>
            <span className="num" aria-live="polite">{page} / {pageCount}</span>
            <button
                type="button"
                className={`btn btn-ghost ${isLast ? 'disabled' : ''}`}
                disabled={isLast}
                onClick={() => goToPage(page + 1)}
            >
                {t('general_page_next')}
            </button>
        </nav>
    )
}
