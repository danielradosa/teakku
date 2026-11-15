import '@/lang'
import { render, screen } from '@testing-library/react'
import TeaFilters from '@/components/tea/TeaFilters'
import type { Tea } from '@/types/Tea'
import { describeFilterToggle } from '@/__tests__/support/filterToggle'
import { useToggleFilters } from '@/hooks/toggleFilters'
import { marker, switchToEnglish, switchToMarkerLanguage } from '@/__tests__/support/markerLanguage'

function tea(id: string, type: Tea['type']): Tea {
    return { id, name: id, type, inventory: '', updated_at: '2026-11-01T00:00:00.000Z', deleted_at: null }
}

const noop = () => {}

// The page's own toggle hook drives the panel.
function Page() {
    const { showFilters, toggleFilters } = useToggleFilters()
    return (
        <TeaFilters
            teas={[]}
            typeFilter=""
            setTypeFilter={noop}
            yearFilter=""
            setYearFilter={noop}
            search=""
            setSearch={noop}
            showFilters={showFilters}
            toggleFilters={toggleFilters}
        />
    )
}

describeFilterToggle('TeaFilters', /^Filter teas/, () => render(<Page />))

describe('TeaFilters: the type filter', () => {
    afterEach(async () => {
        await switchToEnglish()
    })

    it('names the tea types as the Journal filter does, from the language files', async () => {
        await switchToMarkerLanguage()
        render(
            <TeaFilters
                teas={[tea('a', 'puerh'), tea('b', 'red'), tea('c', 'puerh')]}
                typeFilter=""
                setTypeFilter={noop}
                yearFilter=""
                setYearFilter={noop}
                search=""
                setSearch={noop}
                showFilters
                toggleFilters={noop}
            />
        )

        const typeSelect = screen.getAllByRole('combobox')[0]
        expect([...typeSelect.querySelectorAll('option')].map(o => [o.value, o.textContent])).toEqual([
            ['', marker('teas_select_type')],
            ['puerh', marker('tea_tag_puerh')],
            ['red', marker('tea_tag_red')],
        ])
    })
})
