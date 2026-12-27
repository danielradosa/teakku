import type { User } from '@supabase/supabase-js'
import { readRecords, saveRecords, onRecordsChangedElsewhere } from '@/helpers/localRecords'
import { useAuthStore } from '@/stores/useAuthStore'

vi.mock('@/utils/supa', async () => ({
    default: (await import('@/__tests__/support/fakeSupabase')).fakeSupabase.client,
}))

vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }))

const USER = 'user-1'
const KEY = 'records-under-test'
const T0 = '2026-11-01T00:00:00.000Z'
const T1 = '2026-11-02T00:00:00.000Z'

interface Item { id: string; name: string; updated_at: string; deleted_at: string | null }

function item(id: string, overrides: Partial<Item> = {}): Item {
    return { id, name: id, updated_at: T0, deleted_at: null, ...overrides }
}

function refuse(key: string) {
    const proto = Object.getPrototypeOf(localStorage) as Storage
    const setItem = proto.setItem
    return vi.spyOn(proto, 'setItem').mockImplementation(function (this: Storage, k: string, value: string) {
        if (k === key) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
        setItem.call(this, k, value)
    })
}

function stored(): Item[] | null {
    const text = localStorage.getItem(KEY)
    return text === null ? null : JSON.parse(text)
}

beforeEach(() => {
    localStorage.clear()
    // A change of account drops every unsaved list, so each test starts without one.
    useAuthStore.setState({ user: null })
    useAuthStore.setState({ user: { id: USER } as User })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('localRecords: a list localStorage refused to save (A5)', () => {
    it('is what the next read returns, until a save of the key goes through', () => {
        saveRecords(KEY, [item('a')])
        const refused = refuse(KEY)

        expect(saveRecords(KEY, [item('a'), item('b')])).toBe(false)
        expect(stored()).toEqual([item('a')])
        expect(readRecords<Item>(KEY)).toEqual([item('a'), item('b')])

        refused.mockRestore()
        expect(saveRecords(KEY, [item('c')])).toBe(true)
        expect(readRecords<Item>(KEY)).toEqual([item('c')])
    })

    it("wins a tie with the stored copy: two saves in one millisecond, the second refused", () => {
        saveRecords(KEY, [item('a', { name: 'first save' })])
        refuse(KEY)
        saveRecords(KEY, [item('a', { name: 'second save' })])

        expect(readRecords<Item>(KEY)).toEqual([item('a', { name: 'second save' })])
    })

    it('is dropped when the account changes, signing out included', () => {
        refuse(KEY)
        saveRecords(KEY, [item('a')])
        expect(readRecords<Item>(KEY)).toEqual([item('a')])

        useAuthStore.setState({ user: null })
        expect(readRecords<Item>(KEY)).toEqual([])

        useAuthStore.setState({ user: { id: USER } as User })
        expect(readRecords<Item>(KEY)).toEqual([])
    })

    it("is merged with what another tab saved, so neither tab's record is lost, and dropped when another tab removes the key", () => {
        const reload = vi.fn()
        onRecordsChangedElsewhere(KEY, reload)
        saveRecords(KEY, [item('a')])
        const refused = refuse(KEY)
        saveRecords(KEY, [item('a', { name: 'edited here', updated_at: T1 }), item('mine')])
        refused.mockRestore()

        // The other tab could save: it holds the old 'a' and a record of its own.
        const text = JSON.stringify([item('a'), item('theirs')])
        localStorage.setItem(KEY, text)
        window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: text }))

        expect(reload).toHaveBeenCalledTimes(1)
        expect(readRecords<Item>(KEY).sort((x, y) => x.id.localeCompare(y.id))).toEqual([
            item('a', { name: 'edited here', updated_at: T1 }),
            item('mine'),
            item('theirs'),
        ])

        localStorage.removeItem(KEY)
        window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: null }))
        expect(reload).toHaveBeenCalledTimes(2)
        expect(readRecords<Item>(KEY)).toEqual([])
    })

    it('reads a stored value that is not a list as an empty list, and leaves out entries that are not records', () => {
        localStorage.setItem(KEY, JSON.stringify({ not: 'a list' }))
        expect(readRecords<Item>(KEY)).toEqual([])
        localStorage.setItem(KEY, JSON.stringify([item('a'), null, 3, 'x']))
        expect(readRecords<Item>(KEY)).toEqual([item('a')])
    })
})
