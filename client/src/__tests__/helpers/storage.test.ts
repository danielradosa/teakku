import type { User } from '@supabase/supabase-js'

vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }))

const USER = 'user-1'

// The toast shows at most once per page load, so each test loads the modules
// afresh, as a page load does. The client mock is registered again on every
// load: a vi.mock factory's result outlives vi.resetModules, and would leave
// the stores talking to the fake server of the first load.
async function loadPage() {
    vi.resetModules()
    vi.doMock('@/utils/supa', async () => ({
        default: (await import('@/__tests__/support/fakeSupabase')).fakeSupabase.client,
    }))
    const { default: i18n } = await import('@/lang')
    const { default: toast } = await import('react-hot-toast')
    vi.mocked(toast.error).mockClear()
    const { storage } = await import('@/helpers/storage')
    const { fakeSupabase: server } = await import('@/__tests__/support/fakeSupabase')
    const { useAuthStore } = await import('@/stores/useAuthStore')
    const { useSyncStore } = await import('@/stores/useSyncStore')
    const { useJournalsStore } = await import('@/stores/useJournalsStore')
    useAuthStore.setState({ user: { id: USER } as User })
    return { i18n, toast, storage, server, useSyncStore, useJournalsStore }
}

/** Makes the browser refuse to store the given keys, as a full or disabled localStorage does. */
function refuse(keys: string[], name = 'QuotaExceededError') {
    const proto = Object.getPrototypeOf(localStorage) as Storage
    const setItem = proto.setItem
    return vi.spyOn(proto, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
        if (keys.includes(key)) throw new DOMException('The quota has been exceeded.', name)
        setItem.call(this, key, value)
    })
}

beforeEach(() => {
    localStorage.clear()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('storage.set when the browser refuses to store (A5)', () => {
    it('returns true when the value is stored, and false, without throwing, when it is refused', async () => {
        const { storage, toast, i18n } = await loadPage()

        expect(storage.set('kept', { a: 1 })).toBe(true)
        expect(localStorage.getItem('kept')).toBe('{"a":1}')

        refuse(['full'])
        expect(storage.set('full', [1, 2])).toBe(false)
        expect(localStorage.getItem('full')).toBeNull()
        refuse(['disabled'], 'SecurityError')
        expect(storage.set('disabled', 'x')).toBe(false)

        expect(toast.error).toHaveBeenCalledTimes(1)
        expect(toast.error).toHaveBeenCalledWith(i18n.t('local_save_failed_toast'), expect.anything())
        expect(i18n.t('local_save_failed_toast')).not.toBe('local_save_failed_toast')
    })

    it('a journal added while localStorage is full is still in the list and still sent, the sync is no failure, and two saves raise one toast', async () => {
        const { server, toast, i18n, useSyncStore, useJournalsStore } = await loadPage()
        refuse(['journals'])
        const syncsDone = () => vi.waitFor(() => expect(useSyncStore.getState().activeSyncs).toBe(0))

        useJournalsStore.getState().addJournal({ teaId: 'tea-1', brew_preset_id: null, title: 'First', rating: 4, content: 'notes', images: [] })
        const [first] = useJournalsStore.getState().journals
        expect(first).toMatchObject({ title: 'First' })
        await syncsDone()

        expect(localStorage.getItem('journals')).toBeNull()
        expect(server.row('journals', first.id)).toMatchObject({ title: 'First' })
        expect(useJournalsStore.getState().journals).toEqual([first])
        expect(useSyncStore.getState()).toMatchObject({ justSynced: true })

        useJournalsStore.getState().addJournal({ teaId: 'tea-1', brew_preset_id: null, title: 'Second', rating: 5, content: 'notes', images: [] })
        await syncsDone()

        expect(useJournalsStore.getState().journals.map(j => j.title)).toEqual(['First', 'Second'])
        expect(server.rows('journals').map(r => r.title)).toEqual(['First', 'Second'])
        // Its write-back to localStorage was refused too; the sync itself went through.
        expect(await useJournalsStore.getState().syncJournals()).toBe(true)
        expect(toast.error).toHaveBeenCalledTimes(1)
        expect(toast.error).toHaveBeenCalledWith(i18n.t('local_save_failed_toast'), expect.anything())
    })
})
