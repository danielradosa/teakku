import '@/lang'
import { fireEvent, render, screen } from '@testing-library/react'
import PresetItem from '@/components/brew/PresetItem'
import type { Preset } from '@/types/Brew'
import { marker, switchToEnglish, switchToMarkerLanguage } from '@/__tests__/support/markerLanguage'

const preset: Preset = {
    id: 'preset-1',
    name: 'Gongfu',
    teaType: 'oolong',
    infusionsAmount: 2,
    infusionTimes: [10, 15],
    updated_at: '2026-11-01T00:00:00.000Z',
    deleted_at: null,
}

function renderItem(onEdit = vi.fn(), onDelete = vi.fn()) {
    return render(<PresetItem preset={preset} teas={[]} onEdit={onEdit} onDelete={onDelete} onSyncType={() => {}} />)
}

afterEach(async () => {
    await switchToEnglish()
})

describe('PresetItem: the icon-only buttons', () => {
    it('have names a screen reader can say, from the language files', async () => {
        const onEdit = vi.fn()
        const onDelete = vi.fn()
        const { unmount } = renderItem(onEdit, onDelete)

        fireEvent.click(screen.getByRole('button', { name: 'Edit preset' }))
        fireEvent.click(screen.getByRole('button', { name: 'Delete preset' }))
        for (const button of screen.getAllByRole('button')) expect(button).toHaveAccessibleName()
        fireEvent.click(screen.getByRole('button', { name: 'delete' }))
        expect(onEdit).toHaveBeenCalledWith(preset)
        expect(onDelete).toHaveBeenCalledWith('preset-1')
        for (const button of screen.getAllByRole('button')) expect(button).toHaveAccessibleName()
        unmount()

        await switchToMarkerLanguage()
        renderItem()
        expect(screen.getByRole('button', { name: marker('preset_edit_title') })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: marker('preset_delete_aria') })).toBeInTheDocument()
    })
})
