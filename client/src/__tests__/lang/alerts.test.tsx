import '@/lang'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fireEvent, render, screen } from '@testing-library/react'
import JournalForm from '@/components/journal/JournalForm'
import PresetForm from '@/components/brew/PresetForm'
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

let alert: ReturnType<typeof vi.fn>

beforeEach(async () => {
    alert = vi.fn()
    vi.stubGlobal('alert', alert)
    await switchToMarkerLanguage()
})

afterEach(async () => {
    vi.unstubAllGlobals()
    await switchToEnglish()
})

describe('alert messages', () => {
    it('every alert() in the app takes its text from the language files', () => {
        const fixed = sourceFiles(SRC).flatMap(file =>
            readFileSync(file, 'utf8')
                .split('\n')
                .map((line, i) => ({ where: `${relative(SRC, file)}:${i + 1}`, line: line.trim() }))
                .filter(({ line }) => /\balert\(/.test(line) && !/\balert\(\s*(`\$\{)?t\(/.test(line)))

        expect(fixed).toEqual([])
    })

    it('JournalForm: a journal without title or content', () => {
        render(<JournalForm journal={null} onSubmit={() => {}} />)
        fireEvent.click(screen.getByRole('button', { name: marker('journal_add_btn') }))

        expect(alert).toHaveBeenCalledWith(marker('journal_alert_title_content'))
    })

    it('TeaForm: a tea without a name', () => {
        render(<TeaForm tea={null} onChange={() => {}} onSubmit={() => {}} />)
        fireEvent.click(screen.getByRole('button', { name: marker('teas_add_tea_btn') }))

        expect(alert).toHaveBeenCalledWith(marker('tea_alert_name_required'))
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
                alert.mockClear()
                // The submit event itself: the checks run in the handler, past the browser's own.
                fireEvent.submit(container.querySelector('form')!)

                expect(alert.mock.calls).toEqual([[message]])
                unmount()
            }
        }
    })
})
