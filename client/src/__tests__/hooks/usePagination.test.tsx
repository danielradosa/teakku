import '@/lang'
import { render, screen } from '@testing-library/react'
import Pagination from '@/components/Pagination'
import { ITEMS_PER_PAGE, usePagination } from '@/hooks/usePagination'
import { goNext, goPrevious, nextButton, previousButton } from '@/__tests__/support/longList'

function List({ count, resetKey = '' }: { count: number; resetKey?: string }) {
    const items = Array.from({ length: count }, (_, i) => `item ${i + 1}`)
    const { pageItems, headingRef, ...paging } = usePagination(items, resetKey)
    return (
        <>
            <h2 ref={headingRef}>Items</h2>
            <ul>{pageItems.map(item => <li key={item}>{item}</li>)}</ul>
            <Pagination {...paging} label="Items" />
        </>
    )
}

const shown = () => screen.queryAllByRole('listitem').map(li => li.textContent!.replace('item ', ''))

afterEach(() => {
    vi.restoreAllMocks()
})

describe('usePagination', () => {
    it('shows six items a page and moves only on a click', () => {
        expect(ITEMS_PER_PAGE).toBe(6)
        render(<List count={14} />)
        expect(shown()).toEqual(['1', '2', '3', '4', '5', '6'])
        expect(screen.getByRole('navigation', { name: 'Items' })).toHaveTextContent('1 / 3')
        expect(previousButton()).toBeDisabled()

        goNext()
        expect(shown()).toEqual(['7', '8', '9', '10', '11', '12'])
        expect(previousButton()).toBeEnabled()

        goNext()
        expect(shown()).toEqual(['13', '14'])
        expect(screen.getByRole('navigation')).toHaveTextContent('3 / 3')
        expect(nextButton()).toBeDisabled()

        goPrevious()
        expect(shown()[0]).toBe('7')
    })

    it('shows no buttons when everything fits on one page', () => {
        const { rerender } = render(<List count={6} />)
        expect(screen.queryByRole('navigation')).toBeNull()
        rerender(<List count={0} />)
        expect(screen.queryByRole('navigation')).toBeNull()
        rerender(<List count={7} />)
        expect(screen.getByRole('navigation')).toBeInTheDocument()
    })

    it('goes back to the first page when the reset key changes, and only then', () => {
        const { rerender } = render(<List count={14} resetKey="a" />)
        goNext()
        rerender(<List count={15} resetKey="a" />)
        expect(shown()[0]).toBe('7')
        rerender(<List count={15} resetKey="b" />)
        expect(shown()[0]).toBe('1')
    })

    it('falls back to the last page when the page it is on disappears', () => {
        const { rerender } = render(<List count={13} />)
        goNext()
        goNext()
        expect(shown()).toEqual(['13'])
        rerender(<List count={12} />)
        expect(shown()[0]).toBe('7')
        goPrevious()
        expect(shown()[0]).toBe('1')
    })

    it('scrolls up to the heading on a page change only when it is out of view', () => {
        render(<List count={14} />)
        const heading = screen.getByRole('heading')
        const scrollIntoView = vi.fn()
        heading.scrollIntoView = scrollIntoView
        const rect = vi.spyOn(heading, 'getBoundingClientRect')

        rect.mockReturnValue({ top: 120 } as DOMRect)
        goNext()
        expect(scrollIntoView).not.toHaveBeenCalled()

        rect.mockReturnValue({ top: -400 } as DOMRect)
        goNext()
        expect(scrollIntoView).toHaveBeenCalledTimes(1)
    })
})
