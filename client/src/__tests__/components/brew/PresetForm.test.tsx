import '@/lang'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PresetForm from '@/components/brew/PresetForm'
import type { Tea } from '@/types/Tea'

const teas: Tea[] = [
    { id: 'tea-1', name: 'Dan Cong', type: 'oolong', inventory: '', updated_at: '2026-11-01T00:00:00.000Z', deleted_at: null },
]

function setup() {
    const onSubmit = vi.fn()
    const { container, unmount } = render(<PresetForm teas={teas} onSubmit={onSubmit} />)
    const [name, amount, times] = [...container.querySelectorAll('input')]
    const [teaSelect] = [...container.querySelectorAll('select')]
    return { user: userEvent.setup(), onSubmit, container, unmount, name, amount, times, teaSelect }
}

describe('PresetForm', () => {
    it('is a form whose button submits it', () => {
        const { container } = setup()

        expect(container.querySelector('form')).not.toBeNull()
        expect(screen.getByRole('button', { name: /add preset/ })).toHaveAttribute('type', 'submit')
    })

    it('adds the preset on Enter in a field, and empties the form', async () => {
        const { user, onSubmit, name, amount, times } = setup()

        await user.type(name, 'Morning')
        await user.clear(amount)
        await user.type(amount, '3')
        await user.type(times, '5, 10, 15{Enter}')

        expect(screen.queryByRole('alert')).toBeNull()
        expect(onSubmit.mock.calls).toEqual([[{
            name: 'Morning',
            teaId: undefined,
            teaType: undefined,
            infusionsAmount: 3,
            infusionTimes: [5, 10, 15],
        }]])
        expect([name, amount, times].map(input => (input as HTMLInputElement).value)).toEqual(['', '1', ''])
    })

    it('adds the preset with the button, a chosen tea giving its type, as before', async () => {
        const { user, onSubmit, name, times, teaSelect } = setup()

        await user.type(name, '  Dan Cong daily ')
        await user.selectOptions(teaSelect, 'tea-1')
        await user.type(times, '20')
        await user.click(screen.getByRole('button', { name: /add preset/ }))

        expect(onSubmit.mock.calls).toEqual([[{
            name: 'Dan Cong daily',
            teaId: 'tea-1',
            teaType: 'oolong',
            infusionsAmount: 1,
            infusionTimes: [20],
        }]])
    })

    it('adds nothing, and shows no message of its own, while a required field is empty: the browser stops the submit', async () => {
        for (const empty of ['name', 'amount', 'times'] as const) {
            const fields = setup()
            const { user, onSubmit, name, amount, times } = fields
            if (empty !== 'name') await user.type(name, 'Morning')
            await user.clear(amount)
            if (empty !== 'amount') await user.type(amount, '1')
            if (empty !== 'times') await user.type(times, '10')

            await user.click(screen.getByRole('button', { name: /add preset/ }))
            await user.type(empty === 'times' ? name : times, '{Enter}')

            expect({ empty, added: onSubmit.mock.calls.length, messages: screen.queryAllByRole('alert').length, valid: fields[empty].validity.valid })
                .toEqual({ empty, added: 0, messages: 0, valid: false })
            fields.unmount()
        }
    })

    it('still runs its own checks on what the browser lets through', async () => {
        const { user, onSubmit, name, amount, times } = setup()

        await user.type(name, '   ')
        await user.type(times, '10')
        await user.click(screen.getByRole('button', { name: /add preset/ }))
        expect(screen.getByRole('alert')).toHaveTextContent('Name required')
        expect(name).toHaveFocus()
        expect(name).toHaveAccessibleDescription('Name required')

        await user.clear(name)
        await user.type(name, 'Morning')
        expect(screen.queryByRole('alert')).toBeNull()
        expect(name).not.toHaveAttribute('aria-invalid')
        await user.clear(amount)
        await user.type(amount, '2')
        await user.click(screen.getByRole('button', { name: /add preset/ }))
        expect(screen.getByRole('alert')).toHaveTextContent('Number of times must match infusion amount')
        expect(times).toHaveFocus()
        expect(onSubmit).not.toHaveBeenCalled()
    })
})
