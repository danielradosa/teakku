import '@/lang'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fireEvent, render, screen } from '@testing-library/react'
import JournalForm from '@/components/journal/JournalForm'
import PresetForm from '@/components/brew/PresetForm'
import NewSessionForm from '@/components/brew/NewSessionForm'
import PresetEditForm from '@/components/brew/PresetEditForm'
import TeaForm from '@/components/tea/TeaForm'
import type { Preset } from '@/types/Brew'
import { marker, switchToEnglish, switchToMarkerLanguage } from '@/__tests__/support/markerLanguage'

vi.mock('@/utils/supa', async () => ({
    default: (await import('@/__tests__/support/fakeSupabase')).fakeSupabase.client,
}))

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
        const file = join(dir, name)
        if (statSync(file).isDirectory()) return name === '__tests__' ? [] : sourceFiles(file)
        return /\.(ts|tsx)$/.test(name) ? [file] : []
    })
}

const preset: Preset = {
    id: 'preset-1',
    name: 'Gongfu',
    infusionsAmount: 2,
    infusionTimes: [10, 15],
    updated_at: '2026-11-01T00:00:00.000Z',
    deleted_at: null,
}

beforeEach(async () => {
    await switchToMarkerLanguage()
})

afterEach(async () => {
    await switchToEnglish()
})

/** The one message shown, the field it belongs to, and whether that field has the focus. */
function shownError() {
    const message = screen.getByRole('alert')
    const field = document.querySelector(`[aria-describedby="${message.id}"]`) as HTMLInputElement
    return { message: message.textContent, invalid: field.getAttribute('aria-invalid'), focused: field === document.activeElement, field }
}

describe('form messages', () => {
    it('the app opens no browser pop-up', () => {
        const popups = sourceFiles(SRC).flatMap(file =>
            readFileSync(file, 'utf8')
                .split('\n')
                .map((line, i) => ({ where: `${relative(SRC, file)}:${i + 1}`, line: line.trim() }))
                .filter(({ line }) => /(?<![\w.])(window\.)?(alert|confirm|prompt)\(/.test(line)))

        expect(popups).toEqual([])
    })

    it('JournalForm: first the title, then the notes, each at its own field', () => {
        const onSubmit = vi.fn()
        render(<JournalForm journal={null} onSubmit={onSubmit} />)
        const add = () => fireEvent.click(screen.getByRole('button', { name: marker('journal_add_btn') }))

        add()
        expect(shownError()).toMatchObject({ message: marker('journal_alert_title'), invalid: 'true', focused: true })
        const title = shownError().field
        fireEvent.change(title, { target: { value: 'Morning cup' } })
        expect(screen.queryByRole('alert')).toBeNull()

        add()
        expect(shownError()).toMatchObject({ message: marker('journal_alert_content'), invalid: 'true', focused: true })
        expect(shownError().field.tagName).toBe('TEXTAREA')
        expect(title).not.toHaveAttribute('aria-invalid')
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it('TeaForm: a tea without a name', () => {
        const onSubmit = vi.fn()
        render(<TeaForm tea={null} onChange={() => {}} onSubmit={onSubmit} />)
        fireEvent.click(screen.getByRole('button', { name: marker('teas_add_tea_btn') }))

        expect(shownError()).toMatchObject({ message: marker('tea_alert_name_required'), focused: true })
        expect(shownError().field).toHaveAttribute('placeholder', marker('teas_form_name_p'))
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it('NewSessionForm: no tea chosen', () => {
        const onStart = vi.fn()
        render(
            <NewSessionForm teas={[]} presets={[]} activeBrewId={null} activePresetId={null} onStart={onStart} onClose={() => {}} reportLive={() => {}} />
        )
        fireEvent.click(screen.getByRole('button', { name: marker('session_start_btn') }))

        expect(shownError()).toMatchObject({ message: marker('session_alert_tea_select'), focused: true })
        expect(shownError().field.tagName).toBe('SELECT')
        expect(onStart).not.toHaveBeenCalled()
    })

    it('PresetForm and PresetEditForm: each check of a preset', () => {
        const forms = [
            () => render(<PresetForm teas={[]} onSubmit={() => {}} />),
            () => render(<PresetEditForm preset={preset} teas={[]} onSubmit={() => {}} onCancel={() => {}} />),
        ]
        const cases: [string, Partial<Record<'name' | 'amount' | 'times', string>>, string][] = [
            ['a blank name', { name: '   ', amount: '1', times: '10' }, marker('preset_alert_name')],
            ['no infusions', { name: 'Gongfu', amount: '0', times: '10' }, marker('preset_alert_infusions_amount')],
            ['no times', { name: 'Gongfu', amount: '1', times: '' }, marker('preset_alert_set_times')],
            ['times that do not match the amount', { name: 'Gongfu', amount: '2', times: '10' }, marker('preset_alert_times_count')],
        ]

        for (const renderForm of forms) {
            for (const [, values, message] of cases) {
                const { container, unmount } = renderForm()
                const [name, amount, times] = [...container.querySelectorAll('input')]
                fireEvent.change(name, { target: { value: values.name } })
                fireEvent.change(amount, { target: { value: values.amount } })
                fireEvent.change(times, { target: { value: values.times } })
                // The submit event itself: the checks run in the handler, past the browser's own.
                fireEvent.submit(container.querySelector('form')!)

                expect(shownError()).toMatchObject({ message, focused: true })
                unmount()
            }
        }
    })
})
