import '@/lang'
import { fireEvent, render, screen } from '@testing-library/react'
import TeaItem from '@/components/tea/TeaItem'
import type { Tea } from '@/types/Tea'
import { marker, switchToEnglish, switchToMarkerLanguage } from '@/__tests__/support/markerLanguage'

const tea: Tea = { id: 'tea-1', name: 'Dan Cong', type: 'oolong', inventory: '', updated_at: '2026-11-01T00:00:00.000Z', deleted_at: null }

function renderItem(onEdit = vi.fn(), deleteTea = vi.fn()) {
    return render(<TeaItem tea={tea} deleteTea={deleteTea} onEdit={onEdit} />)
}

afterEach(async () => {
    await switchToEnglish()
})

describe('TeaItem: the icon-only buttons', () => {
    it('have names a screen reader can say, from the language files', async () => {
        const onEdit = vi.fn()
        const deleteTea = vi.fn()
        const { unmount } = renderItem(onEdit, deleteTea)

        fireEvent.click(screen.getByRole('button', { name: 'Edit tea' }))
        fireEvent.click(screen.getByRole('button', { name: 'Delete tea' }))
        for (const button of screen.getAllByRole('button')) expect(button).toHaveAccessibleName()
        fireEvent.click(screen.getByRole('button', { name: 'delete' }))
        expect(onEdit).toHaveBeenCalledWith(tea)
        expect(deleteTea).toHaveBeenCalledWith('tea-1')
        for (const button of screen.getAllByRole('button')) expect(button).toHaveAccessibleName()
        unmount()

        await switchToMarkerLanguage()
        renderItem()
        expect(screen.getByRole('button', { name: marker('tea_edit_aria') })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: marker('tea_delete_aria') })).toBeInTheDocument()
    })
})
