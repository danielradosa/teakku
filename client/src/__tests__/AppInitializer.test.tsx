import { act, render, screen, waitFor } from '@testing-library/react'
import toast from 'react-hot-toast'
import type { Session } from '@supabase/supabase-js'
import type { Settings } from '@/types/Settings'

vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }))

const auth = vi.hoisted(() => ({
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signOut: vi.fn(),
}))

vi.mock('@/utils/supa', () => ({ default: { auth } }))

// supabase-js 2.x keeps the session under `sb-<project ref>-auth-token`; the
// auth store reads it when its module loads.
const AUTH_KEY = 'sb-abcdefghijklmnopqrst-auth-token'

const cachedSession = { access_token: 'access-user-1', user: { id: 'user-1' } } as Session

const settings: Settings = {
    id: 'settings-1',
    user_id: 'user-1',
    theme: 'Teakku Gyokuro',
    ai_enabled: false,
    language: 'ja',
    updated_at: '2026-11-01T00:00:00Z',
}

// A fresh copy of the initializer and the stores, loaded from localStorage as
// a page load does.
async function loadApp() {
    vi.resetModules()
    const { default: AppInitializer } = await import('@/AppInitializer')
    const { useAuthStore } = await import('@/stores/useAuthStore')
    const { useSettingsStore } = await import('@/stores/useSettingsStore')
    const { MemoryRouter } = await import('react-router-dom')
    const renderApp = () => render(
        <MemoryRouter>
            <AppInitializer><p>the app</p></AppInitializer>
        </MemoryRouter>
    )
    return { renderApp, useAuthStore, useSettingsStore }
}

beforeEach(() => {
    localStorage.clear()
    document.getElementById('theme-css')?.remove()
    vi.mocked(toast.error).mockClear()
    auth.getSession.mockReset()
    auth.onAuthStateChange.mockReset()
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('AppInitializer', () => {
    it('renders the app once the auth check is done', async () => {
        auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
        const { renderApp, useAuthStore } = await loadApp()

        renderApp()

        expect(await screen.findByText('the app')).toBeInTheDocument()
        expect(useAuthStore.getState()).toMatchObject({ initialized: true, user: null })
    })

    describe('when the auth check at start-up fails', () => {
        it('logs the error and renders the app, signed in with the cached session', async () => {
            localStorage.setItem(AUTH_KEY, JSON.stringify(cachedSession))
            const failure = new Error('lock timeout')
            auth.getSession.mockRejectedValue(failure)
            const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
            const { renderApp, useAuthStore } = await loadApp()

            renderApp()

            expect(await screen.findByText('the app')).toBeInTheDocument()
            expect(document.querySelector('.sidebar')).toBeNull()
            expect(useAuthStore.getState()).toMatchObject({ initialized: true, user: { id: 'user-1' } })
            expect(logged).toHaveBeenCalledWith(expect.any(String), failure)
        })

        it('renders the app signed out when no session was cached', async () => {
            auth.getSession.mockRejectedValue(new Error('lock timeout'))
            vi.spyOn(console, 'error').mockImplementation(() => {})
            const { renderApp, useAuthStore } = await loadApp()

            renderApp()

            expect(await screen.findByText('the app')).toBeInTheDocument()
            expect(useAuthStore.getState()).toMatchObject({ initialized: true, user: null })
        })
    })

    describe('when the browser refuses localStorage', () => {
        const storageProto = () => Object.getPrototypeOf(localStorage) as Storage
        const themeLink = () => document.getElementById('theme-css') as HTMLLinkElement | null

        it('renders the app with the default theme when reading the cached theme throws', async () => {
            auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
            const { renderApp } = await loadApp()
            const refused = vi.spyOn(storageProto(), 'getItem').mockImplementation(() => {
                throw new DOMException('The operation is insecure.', 'SecurityError')
            })
            try {
                renderApp()

                expect(await screen.findByText('the app')).toBeInTheDocument()
                expect(themeLink()?.getAttribute('href')).toBe('/themes/sencha.css')
            } finally {
                refused.mockRestore()
            }
        })

        it('applies the theme from the settings, logs a warning and shows no toast when storing it throws', async () => {
            auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
            const { renderApp, useSettingsStore } = await loadApp()
            renderApp()
            await screen.findByText('the app')
            const refused = vi.spyOn(storageProto(), 'setItem').mockImplementation(() => {
                throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
            })
            const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
            try {
                act(() => useSettingsStore.setState({ settings }))

                await waitFor(() => expect(themeLink()?.getAttribute('href')).toBe('/themes/gyokuro.css'))
                expect(screen.getByText('the app')).toBeInTheDocument()
                expect(warned).toHaveBeenCalled()
                expect(toast.error).not.toHaveBeenCalled()
                expect(localStorage.getItem('theme')).toBeNull()
            } finally {
                refused.mockRestore()
            }
        })
    })

    it.each([
        ['Teakku Hojicha', '/themes/hojicha.css'],
        ['Teanote Night', '/themes/gyokuro.css'],
        [null, '/themes/sencha.css'],
    ])('starts in the theme this device has cached (%s), old names included', async (cached, file) => {
        if (cached) localStorage.setItem('theme', cached)
        auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
        const { renderApp } = await loadApp()
        renderApp()
        await screen.findByText('the app')

        expect(document.getElementById('theme-css')).toHaveAttribute('href', file)
    })

    it('caches the language of the settings, as it does the theme', async () => {
        auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
        const { renderApp, useSettingsStore } = await loadApp()
        renderApp()
        await screen.findByText('the app')

        useSettingsStore.setState({ settings })

        await waitFor(() => expect(localStorage.getItem('language')).toBe('ja'))
        expect(localStorage.getItem('theme')).toBe('Teakku Gyokuro')

        useSettingsStore.setState({ settings: { ...settings, language: 'sk' } })
        await waitFor(() => expect(localStorage.getItem('language')).toBe('sk'))
    })
})
