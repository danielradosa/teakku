import '@/lang'
import i18n from 'i18next'
import { render, screen } from '@testing-library/react'
import JournalList from '@/components/journal/JournalList'
import type { Journal } from '@/types/Journal'
import { ADDED_ORDER_EXPECTED, ADDED_ORDER_RECORDS, orderings } from '@/__tests__/support/addedOrder'
import { daysNewestFirst, goNext } from '@/__tests__/support/longList'

function journals(): Journal[] {
    return ADDED_ORDER_RECORDS.map(({ id, dateAdded, updated_at }) => ({
        id,
        user_id: 'user-1',
        teaId: 'tea-1',
        brew_preset_id: null,
        title: `Journal ${id}`,
        rating: null,
        content: '',
        images: [],
        ...(dateAdded === undefined ? {} : { dateAdded }),
        updated_at,
        deleted_at: null,
    }))
}

function shownOrder(): string[] {
    return screen.getAllByText(/^Journal /).map(el => el.textContent!.replace('Journal ', ''))
}

describe('JournalList order', () => {
    it('shows dated and undated journals in one order, newest added first, whatever order they came in', () => {
        const seen = new Map<string, string[]>()
        for (const ordering of orderings(journals())) {
            const { unmount } = render(
                <JournalList journals={ordering} teas={[]} brews={[]} presets={[]} getBrewName={() => ''} onEdit={() => {}} onDelete={() => {}} />
            )
            seen.set(ordering.map(j => j.id).join(','), shownOrder())
            unmount()
        }

        for (const [input, shown] of seen) {
            expect({ input, shown }).toEqual({ input, shown: ADDED_ORDER_EXPECTED })
        }
    })
})

describe('JournalList pages', () => {
    const list = (entries: Journal[], total?: number) => (
        <JournalList journals={entries} total={total} teas={[]} brews={[]} presets={[]} getBrewName={() => ''} onEdit={() => {}} onDelete={() => {}} />
    )

    it('shows six entries and the next ones on a click', () => {
        const entries = daysNewestFirst(7).map((date, i): Journal => ({
            ...journals()[0], id: `j-${i + 1}`, title: `Journal ${i + 1}`, dateAdded: date, updated_at: date,
        }))
        render(list(entries))
        expect(shownOrder()).toEqual(['1', '2', '3', '4', '5', '6'])
        goNext()
        expect(shownOrder()).toEqual(['7'])
    })

    it('tells an empty journal from filters that match nothing', () => {
        const { rerender } = render(list([], 0))
        expect(screen.getByText(i18n.t('journals_none'))).toBeInTheDocument()
        rerender(list([], 2))
        expect(screen.getByText(i18n.t('general_no_matches'))).toBeInTheDocument()
    })
})
