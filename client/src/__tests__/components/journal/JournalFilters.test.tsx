import '@/lang'
import { render } from '@testing-library/react'
import JournalFilters from '@/components/journal/JournalFilters'
import { describeFilterToggle } from '@/__tests__/support/filterToggle'
import { useToggleFilters } from '@/hooks/toggleFilters'

const noop = () => {}

// The page's own toggle hook drives the panel.
function Page() {
    const { showFilters, toggleFilters } = useToggleFilters()
    return (
        <JournalFilters
            journals={[]}
            teas={[]}
            typeFilter=""
            setTypeFilter={noop}
            ratingFilter=""
            setRatingFilter={noop}
            search=""
            setSearch={noop}
            showFilters={showFilters}
            toggleFilters={toggleFilters}
        />
    )
}

describeFilterToggle('JournalFilters', /^Filter journals/, () => render(<Page />))
