import '@/lang'
import { render } from '@testing-library/react'
import BrewFilters from '@/components/brew/BrewFilters'
import { describeFilterToggle } from '@/__tests__/support/filterToggle'
import { useToggleFilters } from '@/hooks/toggleFilters'

const noop = () => {}

// The page's own toggle hook drives the panel.
function Page() {
    const { showFilters, toggleFilters } = useToggleFilters()
    return (
        <BrewFilters
            brews={[]}
            selectedInfusions={null}
            setSelectedInfusions={noop}
            selectedLength={null}
            setSelectedLength={noop}
            search=""
            setSearch={noop}
            showFilters={showFilters}
            toggleFilters={toggleFilters}
        />
    )
}

describeFilterToggle('BrewFilters', /^Filter brews/, () => render(<Page />))
