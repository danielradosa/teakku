import { Suspense, lazy, type ReactNode } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast, Toaster: () => null }))

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn() }))
vi.mock('@/utils/supa', () => ({ default: { auth, from: vi.fn(), channel: vi.fn(), removeChannel: vi.fn() } }))

// The shell's sync talks to the server; these tests are about the brew timer
// and the page fallback.
vi.mock('@/components/SyncOnReconnect', () => ({ default: () => null }))

// supabase-js 2.x keeps the session under `sb-<project ref>-auth-token`; the
// auth store reads the signed-in user from it when its module loads.
const AUTH_KEY = 'sb-abcdefghijklmnopqrst-auth-token'
const SESSION_KEY = 'brewSession'
const START = Date.parse('2026-11-14T09:00:00Z')

const brew = {
    id: 'brew-1',
    user_id: 'user-1',
    teaId: 'tea-1',
    startedAt: '2026-11-14T08:50:00.000Z',
    infusions: [],
    updated_at: '2026-11-14T08:50:00.000Z',
    deleted_at: null,
}

// A countdown of 60 s on brew-1, as the Brews page left it in localStorage.
function storeCountdown(endsAt: number) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
        userId: 'user-1',
        brewId: 'brew-1',
        presetId: null,
        run: { startedAt: endsAt - 60_000, endsAt },
    }))
}

// A fresh copy of the signed-in shell and its stores, hydrated from
// localStorage: what a reload gets. It is shown on the Journal page.
async function reloadOnJournal() {
    vi.resetModules()
    const { default: App } = await import('@/App')
    const { useBrewsStore } = await import('@/stores/useBrewsStore')
    const { MemoryRouter, Routes, Route } = await import('react-router-dom')
    const view = render(
        <MemoryRouter initialEntries={['/journal']}>
            <Routes>
                <Route path="/" element={<App />}>
                    <Route path="journal" element={<p>journal page</p>} />
                </Route>
            </Routes>
        </MemoryRouter>
    )
    await act(() => vi.dynamicImportSettled())
    return { view, useBrewsStore }
}

beforeAll(async () => {
    const { default: i18n } = await import('@/lang')
    if (!i18n.isInitialized) await new Promise<void>(resolve => i18n.on('initialized', () => resolve()))
})

beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(AUTH_KEY, JSON.stringify({ access_token: 'access-user-1', user: { id: 'user-1' } }))
    localStorage.setItem('brews', JSON.stringify([brew]))
    // Offline, so no store tries to sync.
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    toast.success.mockReset()
    vi.useFakeTimers({ now: START, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
})

afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(navigator, 'onLine')
})

describe('the signed-in shell completes the brew timer on any page', () => {
    it('records a countdown that ended before the reload once, without the Brews page', async () => {
        storeCountdown(START - 30_000)

        const { useBrewsStore } = await reloadOnJournal()

        expect(screen.getByText('journal page')).toBeInTheDocument()
        expect(useBrewsStore.getState().brews[0].infusions).toEqual([{ number: 1, actualTime: 60 }])
        expect(JSON.parse(localStorage.getItem('brews')!)[0].infusions).toEqual([{ number: 1, actualTime: 60 }])
        expect(JSON.parse(localStorage.getItem(SESSION_KEY)!).run).toBeNull()
        expect(toast.success).toHaveBeenCalledTimes(1)
        expect(toast.success).toHaveBeenCalledWith('Infusion finished!')

        act(() => { vi.advanceTimersByTime(120_000) })
        expect(useBrewsStore.getState().brews[0].infusions).toHaveLength(1)
        expect(toast.success).toHaveBeenCalledTimes(1)
    })

    it('records a countdown whose end passes after the reload, at its end, once', async () => {
        storeCountdown(START + 30_000)

        const { useBrewsStore } = await reloadOnJournal()
        expect(useBrewsStore.getState().brews[0].infusions).toEqual([])

        act(() => { vi.advanceTimersByTime(29_000) })
        expect(useBrewsStore.getState().brews[0].infusions).toEqual([])

        act(() => { vi.advanceTimersByTime(1_000) })
        expect(useBrewsStore.getState().brews[0].infusions).toEqual([{ number: 1, actualTime: 60 }])
        expect(toast.success).toHaveBeenCalledTimes(1)

        act(() => { vi.advanceTimersByTime(60_000) })
        expect(useBrewsStore.getState().brews[0].infusions).toHaveLength(1)
    })

    it('records nothing onto a brew that was ended, as on the Brews page', async () => {
        localStorage.setItem('brews', JSON.stringify([{ ...brew, finishedAt: '2026-11-14T08:58:00.000Z' }]))
        storeCountdown(START - 30_000)

        const { useBrewsStore } = await reloadOnJournal()

        expect(useBrewsStore.getState().brews[0].infusions).toEqual([])
        expect(toast.success).not.toHaveBeenCalled()
    })
})

describe('a page that fails', () => {
    function Broken(): never {
        throw new Error('page bug')
    }

    // The signed-in shell on /journal, inside a Suspense boundary as main.tsx has it.
    async function renderShell(journalPage: ReactNode) {
        vi.resetModules()
        const { default: App } = await import('@/App')
        const { MemoryRouter, Routes, Route } = await import('react-router-dom')
        return render(
            <MemoryRouter initialEntries={['/journal']}>
                <Suspense fallback={<p>loading</p>}>
                    <Routes>
                        <Route path="/" element={<App />}>
                            <Route path="journal" element={journalPage} />
                            <Route path="teas" element={<p>teas page</p>} />
                        </Route>
                    </Routes>
                </Suspense>
            </MemoryRouter>
        )
    }

    beforeEach(() => {
        vi.useRealTimers()
        localStorage.removeItem(SESSION_KEY)
    })

    afterEach(() => {
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    it('shows a message and a reload button in place of a page that throws, and the next page after a route change', async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

        await renderShell(<Broken />)

        expect(screen.getByText('This page could not be shown.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
        // The shell around the page stays, so the user can go elsewhere.
        expect(document.querySelector('.sidebar')).not.toBeNull()
        expect(logged).toHaveBeenCalledWith('❌ Page failed to render:', expect.objectContaining({ message: 'page bug' }), expect.any(String))

        fireEvent.click(screen.getByRole('link', { name: /Teas/ }))

        expect(screen.getByText('teas page')).toBeInTheDocument()
        expect(screen.queryByText('This page could not be shown.')).toBeNull()
    })

    it('shows the message in place of a page whose chunk fails to load', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const Missing = lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')))

        await renderShell(<Missing />)

        expect(await screen.findByText('This page could not be shown.')).toBeInTheDocument()
        expect(document.querySelector('.sidebar')).not.toBeNull()
    })

    it('reloads the page from the button', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const reload = vi.fn()
        vi.stubGlobal('location', { ...window.location, reload })

        await renderShell(<Broken />)
        fireEvent.click(screen.getByRole('button', { name: 'Reload page' }))

        expect(reload).toHaveBeenCalledOnce()
    })
})
