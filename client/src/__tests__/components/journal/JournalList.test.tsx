import '@/lang'
import { render, screen } from '@testing-library/react'
import JournalList from '@/components/journal/JournalList'
import type { Journal } from '@/types/Journal'
import { ADDED_ORDER_EXPECTED, ADDED_ORDER_RECORDS, orderings } from '@/__tests__/support/addedOrder'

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
