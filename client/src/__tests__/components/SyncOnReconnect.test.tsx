import '@/lang'
import i18n from 'i18next'
import toast from 'react-hot-toast'
import type { User } from '@supabase/supabase-js'
import { act, render, screen } from '@testing-library/react'
import { fakeSupabase as server, type Row } from '@/__tests__/support/fakeSupabase'
import SyncOnReconnect from '@/components/SyncOnReconnect'
import { useAuthStore } from '@/stores/useAuthStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useTeasStore } from '@/stores/useTeasStore'
import { useJournalsStore } from '@/stores/useJournalsStore'
import { useBrewsStore } from '@/stores/useBrewsStore'
import type { Tea } from '@/types/Tea'
import type { Journal } from '@/types/Journal'

vi.mock('@/utils/supa', async () => ({
    default: (await import('@/__tests__/support/fakeSupabase')).fakeSupabase.client,
}))

vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }))

const USER = 'user-1'
const T1 = '2026-11-02T00:00:00.000Z'

const rejected = { message: 'new row violates row-level security policy' }

async function settle() {
    for (let i = 0; i < 30; i++) {
        await act(() => new Promise(resolve => setTimeout(resolve, 0)))
    }
}

beforeEach(() => {
    server.reset()
    localStorage.clear()
    vi.mocked(toast.error).mockClear()
    useAuthStore.setState({ user: { id: USER } as User })
    useSyncStore.setState(useSyncStore.getInitialState())
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    const teas: Tea[] = [
        { id: 'tea-1', user_id: USER, name: 'Sencha', type: 'green', inventory: '', updated_at: T1, deleted_at: null },
        { id: 'tea-2', user_id: USER, name: 'Gyokuro', type: 'green', inventory: '', updated_at: T1, deleted_at: null },
    ]
    const journals: Journal[] = [
        { id: 'j-1', user_id: USER, teaId: 'tea-1', title: 'Morning', content: 'grassy', updated_at: T1, deleted_at: null },
    ]
    localStorage.setItem('teas', JSON.stringify(teas))
    localStorage.setItem('journals', JSON.stringify(journals))
    useTeasStore.setState({ teas })
    useJournalsStore.setState({ journals })
    useBrewsStore.setState({ brews: [], presets: [] })
    server.seed('settings', [{ id: 'settings-1', user_id: USER, theme: 'Teanote Default', ai_enabled: false, language: 'en' }] as Row[])
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('SyncOnReconnect', () => {
    it('shows one sync_failed_toast for a round in which writes of several rows and tables were rejected', async () => {
        server.failWrite = (call) => (call.table === 'teas' || call.table === 'journals' ? rejected : null)

        const view = render(<SyncOnReconnect />)
        await settle()

        expect(server.writes.filter(w => w.table === 'teas')).toHaveLength(2)
        expect(server.writes.filter(w => w.table === 'journals')).toHaveLength(1)
        expect(toast.error).toHaveBeenCalledTimes(1)
        expect(toast.error).toHaveBeenCalledWith(i18n.t('sync_failed_toast'), expect.anything())
        expect(useSyncStore.getState()).toMatchObject({ isSyncing: false, justSynced: false, lastSync: null })
        expect(JSON.parse(localStorage.getItem('teas')!)).toHaveLength(2)

        // The next round (here: the device comes back online) gets its own single toast.
        await act(async () => { window.dispatchEvent(new Event('online')) })
        await settle()
        expect(toast.error).toHaveBeenCalledTimes(2)

        view.unmount()
    })

    describe('the connection line', () => {
        // The sync rounds run on microtasks against the fake server; the 2 s
        // hide and the 5-minute round are timers the test moves on by hand.
        async function flush() {
            for (let i = 0; i < 200; i++) await act(() => Promise.resolve())
        }

        const backOnline = () => screen.queryByText(/Back online/)
        // Sync rounds so far: each one pulls the teas from the first page.
        const rounds = () => server.reads.filter(r => r.table === 'teas' && r.from === 0).length

        beforeEach(() => {
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
            Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
        })

        afterEach(() => {
            vi.useRealTimers()
            Reflect.deleteProperty(navigator, 'onLine')
        })

        it('says nothing about coming back online for the first sync and the 5-minute rounds', async () => {
            const view = render(<SyncOnReconnect />)
            expect(backOnline()).toBeNull()
            await flush()
            expect(rounds()).toBe(1)
            expect(backOnline()).toBeNull()

            act(() => { vi.advanceTimersByTime(5 * 60 * 1000) })
            expect(backOnline()).toBeNull()
            await flush()
            expect(rounds()).toBe(2)
            expect(backOnline()).toBeNull()

            view.unmount()
        })

        it('says "Back online" after the device comes back online, for 2 seconds after that round', async () => {
            const view = render(<SyncOnReconnect />)
            await flush()
            act(() => { vi.advanceTimersByTime(2000) })

            act(() => { window.dispatchEvent(new Event('offline')) })
            expect(screen.getByText(/Connection lost/)).toBeInTheDocument()

            act(() => { window.dispatchEvent(new Event('online')) })
            expect(backOnline()).toBeInTheDocument()
            expect(screen.queryByText(/Connection lost/)).toBeNull()
            await flush()
            expect(rounds()).toBe(2)
            expect(backOnline()).toBeInTheDocument()

            act(() => { vi.advanceTimersByTime(1999) })
            expect(backOnline()).toBeInTheDocument()
            act(() => { vi.advanceTimersByTime(1) })
            expect(backOnline()).toBeNull()

            view.unmount()
        })
    })

    it('shows no toast and sets no line for a round that a sign-out overtook, which sends no write after it', async () => {
        // The user signs out while the round's first teas upload is in flight; with nobody
        // signed in the server refuses every write after that. The brews pull is answered
        // only after the sign-out, so that sync has nothing to write and ends after it.
        let signingOut: Promise<void> | null = null
        let signedOut = false
        let releaseBrews!: () => void
        const brewsHeld = new Promise<void>(resolve => { releaseBrews = resolve })
        const sentAfterSignOut: string[] = []
        server.hold = request => {
            if (signedOut) sentAfterSignOut.push(`${request.op} ${request.table}`)
            if (request.table === 'brews' && request.op === 'select') return brewsHeld
            if (request.table !== 'teas' || request.op !== 'upsert' || signingOut) return null
            signingOut = useAuthStore.getState().signOut().then(() => {
                signedOut = true
                releaseBrews()
            })
            return signingOut
        }

        const view = render(<SyncOnReconnect />)
        await settle()

        expect(signedOut).toBe(true)
        expect(sentAfterSignOut.filter(request => !request.startsWith('select'))).toEqual([])
        // Of the teas, only the upload in flight at the sign-out reached the server (refused).
        expect(server.writes.filter(w => w.table === 'teas')).toHaveLength(1)
        expect(server.reads.some(r => r.table === 'brews')).toBe(true)
        expect(toast.error).not.toHaveBeenCalled()
        expect(screen.queryByText(/Connection lost/)).toBeNull()
        expect(useTeasStore.getState()).toMatchObject({ teas: [], lastSync: null })
        expect(useJournalsStore.getState()).toMatchObject({ journals: [], lastSync: null })
        expect(useBrewsStore.getState()).toMatchObject({ brews: [], presets: [], lastSync: null })
        expect(useSyncStore.getState()).toMatchObject({ isSyncing: false, justSynced: false, lastSync: null, activeSyncs: 0 })

        view.unmount()
    })

    it('shows no toast when every write went through', async () => {
        const view = render(<SyncOnReconnect />)
        await settle()

        expect(server.writes.filter(w => w.table === 'teas')).toHaveLength(2)
        expect(toast.error).not.toHaveBeenCalled()
        expect(useSyncStore.getState().justSynced).toBe(true)

        view.unmount()
    })
})
