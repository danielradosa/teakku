import { act, render, screen } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import type { DashboardInsights } from '@/helpers/ai'
import type { Settings } from '@/types/Settings'

const ai = vi.hoisted(() => ({ getDashboardInsights: vi.fn() }))
vi.mock('@/helpers/ai', () => ai)

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn() }))
vi.mock('@/utils/supa', () => ({ default: { auth } }))

const settings: Settings = {
    id: 'settings-1',
    user_id: 'user-a',
    theme: 'Teanote Default',
    ai_enabled: true,
    language: 'en',
    updated_at: '2026-11-01T00:00:00Z',
}

function insightsFor(name: string): DashboardInsights {
    return { profile: [`${name} profile`], patterns: [`${name} patterns`] }
}

function user(id: string) {
    return { id } as User
}

// The shared result lives in the module, so each test loads a fresh copy of
// the cards and the stores: what a full page load gets.
async function loadDashboard() {
    vi.resetModules()
    // i18next is loaded afresh too, so it needs its language files again.
    await import('@/lang')
    const { default: AiInsights } = await import('@/components/dashboard/AiInsights')
    const { useAuthStore } = await import('@/stores/useAuthStore')
    const { useSettingsStore } = await import('@/stores/useSettingsStore')
    const renderCards = () => render(
        <>
            <AiInsights slot="profile" />
            <AiInsights slot="patterns" />
        </>
    )
    return { renderCards, useAuthStore, useSettingsStore }
}

function deferred<T>() {
    let resolve!: (value: T) => void
    let reject!: (reason: unknown) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

beforeEach(() => {
    localStorage.clear()
    ai.getDashboardInsights.mockReset()
    auth.signOut.mockReset()
    auth.signOut.mockResolvedValue({ error: null })
})

describe('AiInsights', () => {
    it('serves both cards from one request, and reuses a good result on a later visit by the same user', async () => {
        const { renderCards, useAuthStore, useSettingsStore } = await loadDashboard()
        useAuthStore.setState({ user: user('user-a') })
        useSettingsStore.setState({ settings })
        ai.getDashboardInsights.mockResolvedValue(insightsFor('A'))

        const first = renderCards()
        expect(await screen.findByText('A profile')).toBeInTheDocument()
        expect(screen.getByText('A patterns')).toBeInTheDocument()
        first.unmount()

        // A token refresh swaps in a new user object for the same account.
        act(() => useAuthStore.setState({ user: user('user-a') }))
        renderCards()

        expect(screen.getByText('A profile')).toBeInTheDocument()
        expect(ai.getDashboardInsights).toHaveBeenCalledTimes(1)
    })

    it('shows the loading line on both cards as soon as the request starts', async () => {
        const { renderCards, useAuthStore, useSettingsStore } = await loadDashboard()
        useAuthStore.setState({ user: user('user-a') })
        useSettingsStore.setState({ settings })
        const request = deferred<DashboardInsights>()
        ai.getDashboardInsights.mockReturnValue(request.promise)

        renderCards()

        expect(screen.getAllByText('Brewing your overview…')).toHaveLength(2)
        expect(screen.queryByText('Nothing to summarise yet.')).not.toBeInTheDocument()
        await act(async () => request.resolve(insightsFor('A')))
        expect(screen.getByText('A profile')).toBeInTheDocument()
    })

    it('never shows one account the commentary cached for another after sign-out and sign-in, and fetches again', async () => {
        const { renderCards, useAuthStore, useSettingsStore } = await loadDashboard()
        useAuthStore.setState({ user: user('user-a') })
        useSettingsStore.setState({ settings })
        ai.getDashboardInsights.mockResolvedValueOnce(insightsFor('A'))

        const first = renderCards()
        expect(await screen.findByText('A profile')).toBeInTheDocument()
        first.unmount()

        await act(() => useAuthStore.getState().signOut())
        act(() => {
            useAuthStore.setState({ user: user('user-b') })
            useSettingsStore.setState({ settings: { ...settings, id: 'settings-2', user_id: 'user-b' } })
        })
        const second = deferred<DashboardInsights>()
        ai.getDashboardInsights.mockReturnValueOnce(second.promise)
        renderCards()

        expect(screen.queryByText('A profile')).not.toBeInTheDocument()
        expect(screen.queryByText('A patterns')).not.toBeInTheDocument()
        expect(ai.getDashboardInsights).toHaveBeenCalledTimes(2)

        await act(async () => second.resolve(insightsFor('B')))
        expect(screen.getByText('B profile')).toBeInTheDocument()
        expect(screen.queryByText('A profile')).not.toBeInTheDocument()
    })

    it('drops a response that arrives for the previous account', async () => {
        const { renderCards, useAuthStore, useSettingsStore } = await loadDashboard()
        useAuthStore.setState({ user: user('user-a') })
        useSettingsStore.setState({ settings })
        const forA = deferred<DashboardInsights>()
        const forB = deferred<DashboardInsights>()
        ai.getDashboardInsights.mockReturnValueOnce(forA.promise).mockReturnValueOnce(forB.promise)

        renderCards()
        // Another account signs in while the first request is still out.
        act(() => useAuthStore.setState({ user: user('user-b') }))
        expect(ai.getDashboardInsights).toHaveBeenCalledTimes(2)

        await act(async () => forA.resolve(insightsFor('A')))
        expect(screen.queryByText('A profile')).not.toBeInTheDocument()

        await act(async () => forB.resolve(insightsFor('B')))
        expect(screen.getByText('B profile')).toBeInTheDocument()
        expect(screen.getByText('B patterns')).toBeInTheDocument()
        expect(screen.queryByText('A profile')).not.toBeInTheDocument()
    })

    it('drops an error that arrives for the previous account', async () => {
        const { renderCards, useAuthStore, useSettingsStore } = await loadDashboard()
        useAuthStore.setState({ user: user('user-a') })
        useSettingsStore.setState({ settings })
        const forA = deferred<DashboardInsights>()
        const forB = deferred<DashboardInsights>()
        ai.getDashboardInsights.mockReturnValueOnce(forA.promise).mockReturnValueOnce(forB.promise)
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

        try {
            const { container } = renderCards()
            // Another account signs in while the first request is still out.
            act(() => useAuthStore.setState({ user: user('user-b') }))
            expect(ai.getDashboardInsights).toHaveBeenCalledTimes(2)

            await act(async () => forA.reject(new Error('A failed')))
            // B's request is still out; A's failure is not B's error.
            expect(container.querySelector('.msg.error')).toBeNull()
            expect(logged).not.toHaveBeenCalledWith('insights failed:', expect.anything())

            await act(async () => forB.resolve(insightsFor('B')))
            expect(screen.getByText('B profile')).toBeInTheDocument()
            expect(screen.getByText('B patterns')).toBeInTheDocument()
            expect(container.querySelector('.msg.error')).toBeNull()
        } finally {
            logged.mockRestore()
        }
    })

    it('drops the result when the user signs out without signOut() (a session that ended)', async () => {
        const { renderCards, useAuthStore, useSettingsStore } = await loadDashboard()
        useAuthStore.setState({ user: user('user-a') })
        useSettingsStore.setState({ settings })
        ai.getDashboardInsights.mockResolvedValueOnce(insightsFor('A')).mockResolvedValueOnce(insightsFor('A again'))

        const first = renderCards()
        expect(await screen.findByText('A profile')).toBeInTheDocument()
        first.unmount()

        act(() => useAuthStore.setState({ user: null }))
        act(() => useAuthStore.setState({ user: user('user-a') }))
        renderCards()

        expect(await screen.findByText('A again profile')).toBeInTheDocument()
        expect(ai.getDashboardInsights).toHaveBeenCalledTimes(2)
    })
})
