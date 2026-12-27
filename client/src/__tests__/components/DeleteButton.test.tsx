import '@/lang'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import DeleteButton from '@/components/DeleteButton'
import TeaItem from '@/components/tea/TeaItem'
import JournalItem from '@/components/journal/JournalItem'
import BrewItem from '@/components/brew/BrewItem'
import PresetItem from '@/components/brew/PresetItem'
import type { Tea } from '@/types/Tea'

const T0 = '2026-11-01T00:00:00.000Z'
const tea: Tea = { id: 'tea-1', name: 'Tie Guan Yin "Iron" & co', type: 'oolong', inventory: '', updated_at: T0, deleted_at: null }

function setup() {
    const onDelete = vi.fn()
    render(<DeleteButton label="Delete tea" question="Delete the tea?" onDelete={onDelete} />)
    const trash = screen.getByRole('button', { name: 'Delete tea' })
    return { onDelete, trash, user: userEvent.setup() }
}

describe('DeleteButton', () => {
    it('asks first, and deletes only on "delete"', async () => {
        const { onDelete, trash, user } = setup()
        expect(screen.queryByRole('dialog')).toBeNull()

        await user.click(trash)
        const dialog = screen.getByRole('dialog', { name: 'Delete the tea?' })
        expect(dialog).toHaveAccessibleDescription("This can't be undone.")
        expect(onDelete).not.toHaveBeenCalled()

        await user.click(within(dialog).getByRole('button', { name: 'delete' }))
        expect(onDelete).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('keeps the record on "cancel", which has the focus, on Escape and on a click outside', async () => {
        const { onDelete, trash, user } = setup()

        await user.click(trash)
        expect(screen.getByRole('button', { name: 'cancel' })).toHaveFocus()
        await user.keyboard('{Enter}')
        expect(screen.queryByRole('dialog')).toBeNull()

        await user.click(trash)
        // Escape closes a modal dialog in the browser, which then fires `close`.
        fireEvent(screen.getByRole('dialog'), new Event('close'))
        expect(screen.queryByRole('dialog')).toBeNull()

        await user.click(trash)
        fireEvent.click(screen.getByText("This can't be undone."))
        expect(screen.getByRole('dialog')).toBeInTheDocument()
        fireEvent.click(screen.getByRole('dialog'))
        expect(screen.queryByRole('dialog')).toBeNull()

        expect(onDelete).not.toHaveBeenCalled()
    })

    it('stands before every delete: tea, journal entry, brew and preset, named as typed', () => {
        const deleted = vi.fn()
        const items: [React.ReactElement, string, string][] = [
            [<TeaItem tea={tea} deleteTea={deleted} onEdit={() => {}} />, 'Delete tea', 'Delete “Tie Guan Yin "Iron" & co”?'],
            [
                <JournalItem
                    journal={{ id: 'journal-1', user_id: 'u', teaId: 'tea-1', title: 'Morning cup', content: '', rating: null, updated_at: T0 }}
                    tea={tea} getBrewName={() => ''} onEdit={() => {}} onDelete={deleted}
                />,
                'Delete journal', 'Delete “Morning cup”?',
            ],
            [
                <BrewItem
                    brew={{ id: 'brew-1', teaId: 'tea-1', startedAt: T0, infusions: [], updated_at: T0 }}
                    teas={[tea]} presets={[]} activeBrewId={null} liveInfusionNumber={null} liveInfusionSecs={null}
                    isLiveRunning={false} onToPreset={() => {}} onDelete={deleted}
                />,
                'Delete brew', 'Delete this brew of “Tie Guan Yin "Iron" & co”?',
            ],
            [
                <PresetItem
                    preset={{ id: 'preset-1', name: 'Gongfu', infusionsAmount: 1, infusionTimes: [10], updated_at: T0 }}
                    teas={[]} onEdit={() => {}} onDelete={deleted} onSyncType={() => {}}
                />,
                'Delete preset', 'Delete the preset “Gongfu”?',
            ],
        ]
        for (const [item, label, question] of items) {
            const { unmount } = render(<ul>{item}</ul>)
            fireEvent.click(screen.getByRole('button', { name: label }))
            const dialog = screen.getByRole('dialog', { name: question })
            expect(deleted).not.toHaveBeenCalled()
            fireEvent.click(within(dialog).getByRole('button', { name: 'delete' }))
            expect(deleted).toHaveBeenCalledTimes(1)
            deleted.mockClear()
            unmount()
        }
    })
})
