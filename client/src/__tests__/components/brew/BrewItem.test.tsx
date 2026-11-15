import '@/lang'
import { fireEvent, render, screen } from '@testing-library/react'
import BrewItem from '@/components/brew/BrewItem'
import type { Brew } from '@/types/Brew'
import { marker, switchToEnglish, switchToMarkerLanguage } from '@/__tests__/support/markerLanguage'

const brew: Brew = {
    id: 'brew-1',
    teaId: 'tea-1',
    startedAt: '2026-11-13T09:00:00Z',
    infusions: [{ number: 1, actualTime: 30 }],
    updated_at: '2026-11-13T09:00:00Z',
    deleted_at: null,
}

function renderItem(onToPreset = vi.fn(), onDelete = vi.fn()) {
    return render(
        <BrewItem
            brew={brew}
            teas={[]}
            presets={[]}
            activeBrewId={null}
            liveInfusionNumber={null}
            liveInfusionSecs={null}
            isLiveRunning={false}
            onToPreset={onToPreset}
            onDelete={onDelete}
        />
    )
}

afterEach(async () => {
    await switchToEnglish()
})

describe('BrewItem: the icon-only buttons', () => {
    it('have names a screen reader can say, from the language files', async () => {
        const onToPreset = vi.fn()
        const onDelete = vi.fn()
        const { unmount } = renderItem(onToPreset, onDelete)

        fireEvent.click(screen.getByRole('button', { name: 'Save brew as preset' }))
        fireEvent.click(screen.getByRole('button', { name: 'Delete brew' }))
        expect(onToPreset).toHaveBeenCalledWith(brew)
        expect(onDelete).toHaveBeenCalledWith('brew-1')
        for (const button of screen.getAllByRole('button')) expect(button).toHaveAccessibleName()
        unmount()

        await switchToMarkerLanguage()
        renderItem()
        expect(screen.getByRole('button', { name: marker('brew_to_preset_aria') })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: marker('brew_delete_aria') })).toBeInTheDocument()
    })
})
