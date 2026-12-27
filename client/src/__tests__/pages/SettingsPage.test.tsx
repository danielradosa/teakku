import '@/lang'
import { act, render } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { fakeSupabase as server, type Row } from '@/__tests__/support/fakeSupabase'
import SettingsPage from '@/pages/SettingsPage'
import SyncOnReconnect from '@/components/SyncOnReconnect'
import { useAuthStore } from '@/stores/useAuthStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useTeasStore } from '@/stores/useTeasStore'
import { useJournalsStore } from '@/stores/useJournalsStore'
import { useBrewsStore } from '@/stores/useBrewsStore'
import { marker, switchToEnglish, switchToMarkerLanguage } from '@/__tests__/support/markerLanguage'

vi.mock('@/utils/supa', async () => ({
    default: (await import('@/__tests__/support/fakeSupabase')).fakeSupabase.client,
}))

vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }))

const USER = 'user-1'

async function settle() {
    for (let i = 0; i < 30; i++) {
        await act(() => new Promise(resolve => setTimeout(resolve, 0)))
    }
}

function settingsReads() {
    return server.reads.filter(r => r.table === 'settings').length
}

beforeEach(() => {
    server.reset()
    localStorage.clear()
    useAuthStore.setState({ user: { id: USER } as User })
    useSettingsStore.setState({ settings: null, loading: false })
    useSyncStore.setState(useSyncStore.getInitialState())
    useTeasStore.setState({ teas: [] })
    useJournalsStore.setState({ journals: [] })
    useBrewsStore.setState({ brews: [], presets: [] })
    // A row saved before the themes were renamed.
    server.seed('settings', [{ id: 'settings-1', user_id: USER, theme: 'Teanote Night', ai_enabled: true, language: 'en' }] as Row[])
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('SettingsPage', () => {
    it('opened as the first page after sign-in, makes one request for the settings row, and none on a token refresh', async () => {
        // The app shell (with SyncOnReconnect in its sidebar) and the page mount together.
        const view = render(<><SyncOnReconnect /><SettingsPage /></>)
        await settle()

        expect(settingsReads()).toBe(1)
        expect(useSettingsStore.getState().settings?.theme).toBe('Teanote Night')
        expect((view.container.querySelectorAll('select')[0] as HTMLSelectElement).value).toBe('Teakku Gyokuro')

        // A token refresh swaps in a new user object for the same account.
        act(() => useAuthStore.setState({ user: { id: USER } as User }))
        await settle()

        expect(settingsReads()).toBe(1)
        view.unmount()
    })

    it('opened later, after the first sync, loads the settings once more for that visit', async () => {
        const shell = render(<SyncOnReconnect />)
        await settle()
        expect(settingsReads()).toBe(1)

        const page = render(<SettingsPage />)
        await settle()
        act(() => useAuthStore.setState({ user: { id: USER } as User }))
        await settle()

        expect(settingsReads()).toBe(2)
        page.unmount()
        shell.unmount()
    })

    it('loads the settings itself when none are loaded for the user', async () => {
        const page = render(<SettingsPage />)
        await settle()

        expect(settingsReads()).toBe(1)
        expect(useSettingsStore.getState().settings?.theme).toBe('Teanote Night')
        page.unmount()
    })

    it('lists the themes by their names in the user\'s language, with the values the database accepts', async () => {
        await switchToMarkerLanguage()
        try {
            const page = render(<SettingsPage />)
            await settle()
            const options = [...page.container.querySelectorAll('select')[0].options].map(o => [o.value, o.text])

            expect(options).toEqual([
                ['Teakku Sencha', marker('settings_theme_sencha')],
                ['Teakku Hojicha', marker('settings_theme_hojicha')],
                ['Teakku Gyokuro', marker('settings_theme_gyokuro')],
                ['Teakku Sakura', marker('settings_theme_sakura')],
            ])
            page.unmount()
        } finally {
            await switchToEnglish()
        }
    })
})
