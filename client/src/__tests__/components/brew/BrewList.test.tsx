import '@/lang'
import i18n from 'i18next'
import { render, screen } from '@testing-library/react'
import BrewList from '@/components/brew/BrewList'
import PresetList from '@/components/brew/PresetList'
import type { Brew, Preset } from '@/types/Brew'
import type { Tea } from '@/types/Tea'
import { orderings } from '@/__tests__/support/addedOrder'
import { daysNewestFirst, goNext } from '@/__tests__/support/longList'

const NONE = { activeBrewId: null, liveInfusionNumber: null, liveInfusionSecs: null, isLiveRunning: false }

const dates = daysNewestFirst(8)
const teas: Tea[] = dates.map((date, i) => ({ id: `tea-${i + 1}`, name: `Tea ${i + 1}`, type: 'green', inventory: '', updated_at: date }))
const brews: Brew[] = dates.map((date, i) => ({ id: `brew-${i + 1}`, teaId: `tea-${i + 1}`, startedAt: date, infusions: [], updated_at: date }))

const list = (ordered: Brew[], all = brews) => (
    <BrewList brews={all} filteredBrews={ordered} teas={teas} presets={[]} {...NONE} onToPreset={() => {}} onDelete={() => {}} />
)
const shown = () => screen.queryAllByText(/^Tea \d+$/).map(el => el.textContent!.replace('Tea ', ''))

describe('BrewList', () => {
    it('shows the last six brews started, whatever order a sync left them in, and the rest on a click', () => {
        for (const ordering of orderings(brews, 5)) {
            const { unmount } = render(list(ordering))
            expect(shown()).toEqual(['1', '2', '3', '4', '5', '6'])
            goNext()
            expect(shown()).toEqual(['7', '8'])
            unmount()
        }
    })

    it('tells no brews yet from filters that match nothing', () => {
        const { rerender } = render(list([], []))
        expect(screen.getByText(i18n.t('brews_no_yet'))).toBeInTheDocument()
        rerender(list([]))
        expect(screen.getByText(i18n.t('general_no_matches'))).toBeInTheDocument()
    })
})

describe('PresetList', () => {
    it('shows six presets and the next ones on a click', () => {
        const presets: Preset[] = dates.map((date, i) => ({
            id: `preset-${i + 1}`, name: `Preset ${i + 1}`, infusionsAmount: 1, infusionTimes: [10], updated_at: date,
        }))
        render(<PresetList presets={presets} teas={[]} onEdit={() => {}} onDelete={() => {}} onSyncType={() => {}} />)
        expect(screen.getAllByText(/^Preset \d+$/)).toHaveLength(6)
        goNext()
        expect(screen.getAllByText(/^Preset \d+$/).map(el => el.textContent)).toEqual(['Preset 7', 'Preset 8'])
    })
})
