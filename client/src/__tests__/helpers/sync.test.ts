import type { User } from '@supabase/supabase-js'
import { fakeSupabase as server, type Row, type SentRequest } from '@/__tests__/support/fakeSupabase'
import { useAuthStore } from '@/stores/useAuthStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useTeasStore } from '@/stores/useTeasStore'
import { useJournalsStore } from '@/stores/useJournalsStore'
import { useBrewsStore } from '@/stores/useBrewsStore'
import { useBrewSessionStore } from '@/stores/useBrewSessionStore'
import { syncData } from '@/helpers/sync'
import { toJournalRecord } from '@/helpers/records'
import type { Tea } from '@/types/Tea'
import type { Journal } from '@/types/Journal'

vi.mock('@/utils/supa', async () => ({
    default: (await import('@/__tests__/support/fakeSupabase')).fakeSupabase.client,
}))

const USER = 'user-1'
const T0 = '2026-11-01T00:00:00.000Z'
const T1 = '2026-11-02T00:00:00.000Z'
const T2 = '2026-11-03T00:00:00.000Z'

function tea(id: string, overrides: Partial<Tea> = {}): Tea {
    return { id, user_id: USER, name: `Tea ${id}`, type: 'green', inventory: '', updated_at: T0, deleted_at: null, ...overrides }
}

function local(teas: Tea[]) {
    localStorage.setItem('teas', JSON.stringify(teas))
    useTeasStore.setState({ teas })
}

function remote(teas: Tea[]) {
    server.seed('teas', teas as unknown as Row[])
}

function storedTeas(): Tea[] {
    return JSON.parse(localStorage.getItem('teas') ?? '[]')
}

const rejected = { message: 'new row violates row-level security policy' }

async function settle() {
    for (let i = 0; i < 20; i++) await new Promise(resolve => setTimeout(resolve, 0))
}

beforeEach(() => {
    server.reset()
    localStorage.clear()
    useAuthStore.setState({ user: { id: USER } as User })
    useSyncStore.setState(useSyncStore.getInitialState())
    useTeasStore.setState({ teas: [] })
    useJournalsStore.setState({ journals: [] })
    useBrewsStore.setState({ brews: [], presets: [] })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('sync: write failures (D2)', () => {
    it('a rejected upsert makes the sync report failure, keeps local data, and keeps the rows that did go through', async () => {
        local([tea('a', { name: 'edited here', updated_at: T1 }), tea('b', { updated_at: T1 })])
        remote([tea('a'), tea('b')])
        server.failWrite = (call, row) => (call.op === 'upsert' && row?.id === 'a' ? rejected : null)

        const synced = await useTeasStore.getState().syncTeas()

        expect(useSyncStore.getState()).toMatchObject({ isSyncing: false, justSynced: false, lastSync: null })
        expect(storedTeas().find(t => t.id === 'a')).toMatchObject({ name: 'edited here', updated_at: T1 })
        expect(useTeasStore.getState().teas.find(t => t.id === 'a')).toMatchObject({ name: 'edited here' })
        expect(server.row('teas', 'b')?.updated_at).toBe(T1)
        expect(server.row('teas', 'a')?.name).toBe('Tea a')
        expect(synced).toBe(false)
    })

    it('a later sync retries what is still newer locally', async () => {
        local([tea('a', { name: 'edited here', updated_at: T1 })])
        remote([tea('a')])
        server.failWrite = () => rejected
        await useTeasStore.getState().syncTeas()

        server.failWrite = () => null
        const synced = await useTeasStore.getState().syncTeas()

        expect(server.row('teas', 'a')).toMatchObject({ name: 'edited here', updated_at: T1 })
        expect(useSyncStore.getState().justSynced).toBe(true)
        expect(synced).toBe(true)
    })

    it('a sync whose pull fails reports failure and writes nothing', async () => {
        local([tea('a', { updated_at: T1 })])
        server.failRead = () => ({ message: 'Failed to fetch' })

        const synced = await useTeasStore.getState().syncTeas()

        expect(server.writes).toEqual([])
        expect(storedTeas()).toHaveLength(1)
        expect(useSyncStore.getState().justSynced).toBe(false)
        expect(synced).toBe(false)
    })

    it("the sync indicator does not show success when one table's sync failed and another finished after it", async () => {
        const { startSync, finishSync } = useSyncStore.getState()
        startSync()
        startSync()
        finishSync(false)
        finishSync(true)

        expect(useSyncStore.getState()).toMatchObject({ isSyncing: false, justSynced: false, lastSync: null })

        // The next round starts clean.
        startSync()
        finishSync(true)
        expect(useSyncStore.getState().justSynced).toBe(true)
    })

    it("a mutation's background sync that fails raises no unhandled rejection", async () => {
        const unhandled = vi.fn()
        process.on('unhandledRejection', unhandled)
        try {
            local([tea('a')])
            server.failRead = () => ({ message: 'Failed to fetch' })
            useTeasStore.getState().addTea({ name: 'New', type: 'green', inventory: '' })
            useTeasStore.getState().updateTea('a', { name: 'Renamed', image_path: null })
            useJournalsStore.getState().addJournal({ title: 'Note', teaId: 'a', content: 'x' })
            await settle()

            server.failRead = () => null
            server.failWrite = () => rejected
            useBrewsStore.getState().addPreset({ name: 'Quick', infusionsAmount: 3, infusionTimes: [10, 15, 20] })
            const brewId = useBrewsStore.getState().addBrew({ teaId: 'a' })
            useBrewsStore.getState().addInfusion(brewId as string, { actualTime: 12 })
            useTeasStore.getState().deleteTea('a')
            await settle()

            vi.spyOn(server.client, 'from').mockImplementation(() => { throw new TypeError('fetch failed') })
            useJournalsStore.getState().deleteJournal(useJournalsStore.getState().journals[0].id)
            useBrewsStore.getState().deleteBrew(brewId as string)
            await settle()
        } finally {
            process.off('unhandledRejection', unhandled)
        }

        expect(unhandled).not.toHaveBeenCalled()
        expect(useSyncStore.getState()).toMatchObject({ activeSyncs: 0, isSyncing: false, justSynced: false })
    })
})

describe('sync: tombstones (D3)', () => {
    it('sends a tombstone only for a row the server has and has not already marked deleted', async () => {
        local([
            tea('a', { deleted_at: T0, updated_at: T0 }), // the server already has this tombstone
            tea('b', { deleted_at: T1, updated_at: T1 }), // deleted here, live on the server
            tea('c', { deleted_at: T1, updated_at: T1 }), // created and deleted here, never on the server
        ])
        remote([tea('a', { deleted_at: T0 }), tea('b')])

        const synced = await useTeasStore.getState().syncTeas()

        expect(server.writes.map(w => [w.op, w.filters])).toEqual([
            ['update', [['id', 'b'], ['user_id', USER]]],
        ])
        expect(server.row('teas', 'b')?.deleted_at).toBe(T1)
        expect(server.row('teas', 'c')).toBeUndefined()
        expect(synced).toBe(true)

        // A second sync has nothing left to send.
        server.writes = []
        await useTeasStore.getState().syncTeas()
        expect(server.writes).toEqual([])
    })

    it('keeps a tombstone the server rejected on this device and sends it again on the next sync', async () => {
        local([tea('b', { deleted_at: T1, updated_at: T1 })])
        remote([tea('b')])
        server.failWrite = call => (call.op === 'update' ? rejected : null)

        const first = await useTeasStore.getState().syncTeas()
        expect(storedTeas()).toEqual([expect.objectContaining({ id: 'b', deleted_at: T1 })])
        expect(useSyncStore.getState().justSynced).toBe(false)

        // Even after a reload the next sync must not bring the row back.
        server.failWrite = () => null
        useTeasStore.setState({ teas: storedTeas() })
        const second = await useTeasStore.getState().syncTeas()
        expect(server.row('teas', 'b')?.deleted_at).toBe(T1)
        expect(useTeasStore.getState().visibleTeas()).toEqual([])
        expect([first, second]).toEqual([false, true])
    })
})

describe('sync: paged pull (D4)', () => {
    const ids = ['01', '02', '03', '04', '05', '06', '07', '08']

    it('pulls a table larger than the server row cap completely, in a stable order, and resurrects nothing', async () => {
        server.maxRows = 3
        // Stored on the server in an order that is not the id order.
        remote([...ids].reverse().map(id => tea(id, id === '06' ? { deleted_at: T1, updated_at: T1 } : {})))
        // This device still has 06 live from before it was deleted elsewhere.
        local(ids.map(id => tea(id)))

        const synced = await useTeasStore.getState().syncTeas()

        expect(server.writes).toEqual([])
        expect(server.row('teas', '06')?.deleted_at).toBe(T1)
        expect(server.reads.every(r => r.order?.column === 'id' && r.order.ascending)).toBe(true)
        expect(server.reads.map(r => r.from)).toEqual([0, 3, 6, 8])
        const teas = useTeasStore.getState().teas
        expect(teas.map(t => t.id).sort()).toEqual(ids)
        expect(teas.find(t => t.id === '06')?.deleted_at).toBe(T1)
        expect(useTeasStore.getState().visibleTeas().map(t => t.id).sort()).toEqual(ids.filter(id => id !== '06'))
        expect(synced).toBe(true)
    })

    it('uploads a local row the server does not have, after reading every page', async () => {
        server.maxRows = 3
        remote(ids.map(id => tea(id)))
        local([...ids.map(id => tea(id)), tea('09', { updated_at: T2 })])

        const synced = await useTeasStore.getState().syncTeas()

        expect(server.writes.map(w => [w.op, (w.payload as Row[])[0].id])).toEqual([['upsert', '09']])
        expect(synced).toBe(true)
    })

    it('when a later page fails, the sync fails and writes nothing', async () => {
        server.maxRows = 3
        remote(ids.map(id => tea(id)))
        local(ids.map(id => tea(id)))
        server.failRead = () => (server.reads.length > 1 ? { message: 'upstream timeout' } : null)

        const synced = await useTeasStore.getState().syncTeas()

        expect(server.writes).toEqual([])
        expect(storedTeas()).toHaveLength(ids.length)
        expect(synced).toBe(false)
    })
})

describe("sync: another account's records left in this browser (F5)", () => {
    // A session of user-a ended without signOut, so its journals are still in
    // localStorage when USER signs in on the same browser.
    const OTHER = 'user-a'

    function journal(id: string, overrides: Partial<Journal> = {}): Journal {
        return { id, user_id: OTHER, teaId: 'tea-1', brew_preset_id: null, title: id, rating: 4, content: 'notes', images: [], updated_at: T0, deleted_at: null, ...overrides }
    }

    /** The id each write was for: an upsert's row, an update's id filter. */
    function writtenIds() {
        return server.writes.map(w => [w.op, w.op === 'update' ? w.filters.find(([column]) => column === 'id')?.[1] : (w.payload as Row[])[0].id])
    }

    it('never sends them, as upsert or tombstone, keeps them in localStorage exactly as stored, and does not fail the sync', async () => {
        // The fake applies the owner-only policies as the signed-in USER.
        const theirsSynced = journal('a-synced', { dateAdded: T0 })
        // Never reached the server; the repair would make it valid ('' brew, fractional rating, no dateAdded).
        const theirsUnsent = journal('a-unsent', { brew_preset_id: '', rating: 3.5 })
        const theirsDeleted = journal('a-deleted', { dateAdded: T0, deleted_at: T1, updated_at: T1 })
        // Deleted here by user-a; an older version had already copied it into USER's account.
        const theirsCopiedDeleted = journal('a-copied', { dateAdded: T0, deleted_at: T1, updated_at: T1 })
        const mine = journal('mine', { user_id: USER, dateAdded: T1, updated_at: T1 })
        const untagged = journal('untagged', { dateAdded: T1, updated_at: T1 })
        delete untagged.user_id
        const copiedOnServer = { ...theirsCopiedDeleted, user_id: USER, deleted_at: null, updated_at: T0 }
        server.seed('journals', [theirsSynced, { ...theirsDeleted, deleted_at: null, updated_at: T0 }, copiedOnServer] as unknown as Row[])
        const serverBefore = JSON.parse(JSON.stringify(server.rows('journals').filter(r => r.user_id === OTHER)))
        const stored = [theirsSynced, theirsUnsent, theirsDeleted, theirsCopiedDeleted, mine, untagged]
        localStorage.setItem('journals', JSON.stringify(stored))
        useJournalsStore.setState({ journals: JSON.parse(JSON.stringify(stored)) })

        const first = await useJournalsStore.getState().syncJournals()
        const second = await useJournalsStore.getState().syncJournals()

        expect([first, second]).toEqual([true, true])
        expect(useSyncStore.getState().justSynced).toBe(true)
        // Only this account's journal and the one without an account tag (sent as USER's, as before).
        expect(writtenIds()).toEqual([['upsert', 'mine'], ['upsert', 'untagged']])
        expect(server.rows('journals').filter(r => r.user_id === OTHER)).toEqual(serverBefore)
        expect(server.row('journals', 'a-unsent')).toBeUndefined()
        expect(server.row('journals', 'a-copied')).toEqual(copiedOnServer)
        expect(server.row('journals', 'untagged')?.user_id).toBe(USER)

        const theirs = JSON.parse(localStorage.getItem('journals') ?? '[]').filter((j: Journal) => j.user_id === OTHER)
        expect(theirs.sort((a: Journal, b: Journal) => a.id.localeCompare(b.id)))
            .toEqual(JSON.parse(JSON.stringify([theirsCopiedDeleted, theirsDeleted, theirsSynced, theirsUnsent])))
        // The journal list shows them as before.
        expect(useJournalsStore.getState().visibleJournals().map(j => j.id).sort())
            .toEqual(['a-synced', 'a-unsent', 'mine', 'untagged'])
    })
})

// Journals of the signed-in user, for the tests of changes saved while a sync runs.

function journal(id: string, overrides: Partial<Journal> = {}): Journal {
    return { id, user_id: USER, teaId: 'tea-1', brew_preset_id: null, title: id, rating: 4, content: 'notes', images: [], dateAdded: T0, updated_at: T0, deleted_at: null, ...overrides }
}

function localJournals(journals: Journal[]) {
    localStorage.setItem('journals', JSON.stringify(journals))
    useJournalsStore.setState({ journals: JSON.parse(JSON.stringify(journals)) })
}

function storedJournals(): Journal[] {
    return JSON.parse(localStorage.getItem('journals') ?? '[]')
}

function byId(journals: Journal[] | null | undefined, id: string) {
    return journals?.find(j => j.id === id)
}

/** Runs `change` once, while the server answers the first read of the journals table. */
function duringPull(change: () => void) {
    let done = false
    server.failRead = table => {
        if (table === 'journals' && !done) {
            done = true
            change()
        }
        return null
    }
}

/** Runs `change` with the device offline, so it starts no sync of its own. */
function offline(change: () => void) {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    try {
        change()
    } finally {
        Reflect.deleteProperty(navigator, 'onLine')
    }
}

const sync = () => syncData<Journal>('journals', 'journals', toJournalRecord)

/** The ids of the rows upserted to `table`, in the order the server answered them. */
function upsertedIds(table: string) {
    return server.writes.filter(w => w.table === table && w.op === 'upsert').map(w => (w.payload as Row[])[0].id)
}

describe('sync: a change saved while the pull is in flight (A2)', () => {
    it('an add made meanwhile stays in localStorage and in the returned records, is no failure of this sync, and the next sync sends it', async () => {
        const kept = journal('j-1')
        server.seed('journals', [kept] as unknown as Row[])
        localJournals([kept])
        duringPull(() => offline(() => useJournalsStore.getState().addJournal({ teaId: 'tea-1', brew_preset_id: null, title: 'Added meanwhile', rating: 5, content: 'x', images: [] })))

        const { records, ok } = await sync()

        const added = useJournalsStore.getState().journals.find(j => j.title === 'Added meanwhile')!
        expect(ok).toBe(true)
        expect(useSyncStore.getState().justSynced).toBe(true)
        expect(byId(records, added.id)).toEqual(added)
        expect(byId(storedJournals(), added.id)).toEqual(added)
        expect(byId(storedJournals(), 'j-1')).toEqual(kept)
        // This sync did not know of it, so it did not send it.
        expect(server.row('journals', added.id)).toBeUndefined()

        expect(await useJournalsStore.getState().syncJournals()).toBe(true)
        expect(server.row('journals', added.id)).toMatchObject({ title: 'Added meanwhile', updated_at: added.updated_at })
    })

    it('an edit made meanwhile keeps its newer version; the rows this sync pulled and repaired are written as well', async () => {
        const edited = journal('j-edit')
        // Stored by an older version in a shape the server refuses, never sent.
        const broken = journal('j-repair', { brew_preset_id: '' })
        // Only on the server: written on another device.
        const pulled = journal('j-pulled', { updated_at: T1 })
        server.seed('journals', [edited, pulled] as unknown as Row[])
        localJournals([edited, broken])
        duringPull(() => offline(() => useJournalsStore.getState().updateJournal('j-edit', { title: 'Edited meanwhile' })))

        const { records, ok } = await sync()

        const mine = byId(storedJournals(), 'j-edit')!
        expect(ok).toBe(true)
        expect(mine).toMatchObject({ title: 'Edited meanwhile' })
        expect(new Date(mine.updated_at).getTime()).toBeGreaterThan(new Date(T0).getTime())
        expect(byId(records, 'j-edit')).toEqual(mine)
        expect(byId(storedJournals(), 'j-pulled')).toEqual(pulled)
        expect(byId(records, 'j-pulled')).toEqual(pulled)
        expect(byId(storedJournals(), 'j-repair')).toEqual({ ...broken, brew_preset_id: null })
        expect(server.row('journals', 'j-repair')).toMatchObject({ brew_preset_id: null })
        expect(server.row('journals', 'j-edit')?.title).toBe('j-edit')

        expect(await useJournalsStore.getState().syncJournals()).toBe(true)
        expect(server.row('journals', 'j-edit')).toMatchObject({ title: 'Edited meanwhile', updated_at: mine.updated_at })
    })

    it('a delete made meanwhile keeps its tombstone, and the next sync sends it', async () => {
        const doomed = journal('j-del')
        server.seed('journals', [doomed] as unknown as Row[])
        localJournals([doomed])
        duringPull(() => offline(() => useJournalsStore.getState().deleteJournal('j-del')))

        const { records, ok } = await sync()

        const [tombstone] = storedJournals()
        expect(ok).toBe(true)
        expect(storedJournals()).toEqual([{ ...doomed, deleted_at: expect.any(String), updated_at: expect.any(String) }])
        expect(records).toEqual([tombstone])
        expect(server.row('journals', 'j-del')?.deleted_at).toBeNull()

        expect(await useJournalsStore.getState().syncJournals()).toBe(true)
        expect(server.row('journals', 'j-del')).toMatchObject({ deleted_at: tombstone.deleted_at })
        expect(storedJournals()).toEqual([])
        expect(useJournalsStore.getState().visibleJournals()).toEqual([])
    })

    it("with the change's own sync running alongside, both succeed and the add is kept and sent", async () => {
        const kept = journal('j-1')
        server.seed('journals', [kept] as unknown as Row[])
        localJournals([kept])
        duringPull(() => useJournalsStore.getState().addJournal({ teaId: 'tea-1', brew_preset_id: null, title: 'Added meanwhile', rating: 5, content: 'x', images: [] }))

        const first = await useJournalsStore.getState().syncJournals()
        const added = storedJournals().find(j => j.title === 'Added meanwhile')

        expect(first).toBe(true)
        expect(added).toBeDefined()
        expect(byId(useJournalsStore.getState().journals, added!.id)).toEqual(added)

        await vi.waitFor(() => expect(useSyncStore.getState().activeSyncs).toBe(0))
        expect(server.row('journals', added!.id)).toMatchObject({ title: 'Added meanwhile' })
        expect(storedJournals().map(j => j.id).sort()).toEqual([added!.id, 'j-1'].sort())
        expect(useJournalsStore.getState().journals.map(j => j.id).sort()).toEqual([added!.id, 'j-1'].sort())
        expect(useSyncStore.getState().justSynced).toBe(true)
    })

    it('a delete made online meanwhile, before this sync reaches a record it would send for the first time, stops that upload; a later sync settles the deletion', async () => {
        // Written on this device and never sent: this sync would upload it.
        const fresh = journal('j-new')
        localJournals([fresh])
        duringPull(() => useJournalsStore.getState().deleteJournal('j-new'))

        // This sync finds the journal deleted when it comes to send it, so it sends nothing.
        // The delete's own sync finds no such row on the server while this sync could still
        // have been uploading it: the deletion is kept, not settled, and neither sync failed.
        expect(await useJournalsStore.getState().syncJournals()).toBe(true)
        await vi.waitFor(() => expect(useSyncStore.getState().activeSyncs).toBe(0))
        expect(useSyncStore.getState().justSynced).toBe(true)

        expect(server.writes).toEqual([])
        expect(server.row('journals', 'j-new')).toBeUndefined()
        expect(storedJournals()).toEqual([{ ...fresh, deleted_at: expect.any(String), updated_at: expect.any(String) }])
        expect(useJournalsStore.getState().visibleJournals()).toEqual([])

        // A later sync settles it: the server never had the row, so nothing is sent and the
        // tombstone goes; the journal does not come back.
        expect(await useJournalsStore.getState().syncJournals()).toBe(true)
        expect(server.writes).toEqual([])
        expect(server.row('journals', 'j-new')).toBeUndefined()
        expect(storedJournals()).toEqual([])
        expect(useJournalsStore.getState().visibleJournals()).toEqual([])
    })

    it("a delete made online while this sync's upload of that record is in flight is kept until a later sync sends it", async () => {
        // Written on this device and never sent: this sync uploads it.
        const fresh = journal('j-new')
        localJournals([fresh])
        // The upload has been sent when the delete is saved. The delete's own sync pulls
        // and finishes before that upload lands, so the server has no such row for it yet.
        let deleted = false
        server.hold = request => {
            if (request.op !== 'upsert' || deleted) return null
            deleted = true
            useJournalsStore.getState().deleteJournal('j-new')
            return vi.waitFor(() => expect(useSyncStore.getState().activeSyncs).toBe(1))
        }

        // The deletion is not settled but kept, and neither sync failed.
        expect(await useJournalsStore.getState().syncJournals()).toBe(true)
        await vi.waitFor(() => expect(useSyncStore.getState().activeSyncs).toBe(0))
        expect(useSyncStore.getState().justSynced).toBe(true)

        expect(server.row('journals', 'j-new')?.deleted_at).toBeNull()
        const [tombstone] = storedJournals()
        expect(storedJournals()).toEqual([{ ...fresh, deleted_at: expect.any(String), updated_at: expect.any(String) }])
        expect(useJournalsStore.getState().visibleJournals()).toEqual([])

        // The next sync sends it and does not bring the journal back.
        expect(await useJournalsStore.getState().syncJournals()).toBe(true)
        expect(server.row('journals', 'j-new')).toMatchObject({ deleted_at: tombstone.deleted_at })
        expect(storedJournals()).toEqual([])
        expect(useJournalsStore.getState().visibleJournals()).toEqual([])
    })

    it('does not bring back a record that another sync settled and dropped from localStorage meanwhile', async () => {
        server.maxRows = 1
        const a = journal('j-a')
        const b = journal('j-b')
        server.seed('journals', [a, b] as unknown as Row[])
        localJournals([a, b])
        // After this sync has read both rows live: b is deleted on this device, and
        // another sync sends the tombstone and drops it from localStorage as settled.
        let reads = 0
        server.failRead = table => {
            if (table === 'journals' && ++reads === 3) {
                server.seed('journals', [a, { ...b, deleted_at: T1, updated_at: T1 }] as unknown as Row[])
                localStorage.setItem('journals', JSON.stringify([a]))
            }
            return null
        }

        const { records, ok } = await sync()

        expect(ok).toBe(true)
        expect(storedJournals()).toEqual([a])
        expect(records).toEqual([a])
    })
})

describe('sync: a copy this device replaced while the sync runs is never uploaded', () => {
    it('a record edited, deleted or gone from the key while the sync uploads others is not uploaded in its old form', async () => {
        // Written here and never sent: this sync would upload all four, one request at a time.
        localJournals([journal('j-a'), journal('j-b'), journal('j-c'), journal('j-d')])
        // While the upload of j-a is in flight, with no sync of their own: j-b edited and j-c
        // deleted on this device, and another tab saves the list without j-d.
        server.hold = request => {
            if (request.op === 'upsert' && (request.payload as Row[])[0].id === 'j-a') {
                offline(() => {
                    useJournalsStore.getState().updateJournal('j-b', { title: 'Edited meanwhile' })
                    useJournalsStore.getState().deleteJournal('j-c')
                })
                localStorage.setItem('journals', JSON.stringify(storedJournals().filter(j => j.id !== 'j-d')))
            }
            return null
        }

        const { records, ok } = await sync()

        // A skipped upload is no failure.
        expect(ok).toBe(true)
        expect(upsertedIds('journals')).toEqual(['j-a'])
        expect(server.row('journals', 'j-a')).toMatchObject({ title: 'j-a' })
        expect(server.row('journals', 'j-b')).toBeUndefined()
        expect(server.row('journals', 'j-c')).toBeUndefined()
        expect(server.row('journals', 'j-d')).toBeUndefined()
        // The changes stay on this device for the next sync.
        const edited = byId(storedJournals(), 'j-b')
        expect(edited).toMatchObject({ title: 'Edited meanwhile' })
        expect(byId(records, 'j-b')).toEqual(edited)
        expect(byId(storedJournals(), 'j-c')?.deleted_at).toEqual(expect.any(String))
        expect(byId(storedJournals(), 'j-d')).toBeUndefined()

        // The next sync sends the edit; the deletion of a row the server never had is settled.
        server.hold = () => null
        expect((await sync()).ok).toBe(true)
        expect(upsertedIds('journals')).toEqual(['j-a', 'j-b'])
        expect(server.row('journals', 'j-b')).toMatchObject({ title: 'Edited meanwhile', updated_at: edited!.updated_at })
        expect(server.row('journals', 'j-c')).toBeUndefined()
        expect(server.row('journals', 'j-d')).toBeUndefined()
        expect(storedJournals().map(j => j.id).sort()).toEqual(['j-a', 'j-b'])
    })

    it("a copy saved meanwhile with the same updated_at as this sync's copy is kept, and the next sync sends it", async () => {
        server.seed('journals', [journal('j-1')] as unknown as Row[])
        const mine = journal('j-1', { title: 'Written here', updated_at: T1 })
        localJournals([mine])
        // Saved in the same millisecond as the copy this sync read: the later save.
        const later = { ...mine, title: 'Saved meanwhile' }
        duringPull(() => localStorage.setItem('journals', JSON.stringify([later])))

        const { records, ok } = await sync()

        expect(ok).toBe(true)
        expect(server.writes).toEqual([])
        expect(server.row('journals', 'j-1')).toMatchObject({ title: 'j-1', updated_at: T0 })
        expect(storedJournals()).toEqual([later])
        expect(records).toEqual([later])

        expect((await sync()).ok).toBe(true)
        expect(server.row('journals', 'j-1')).toMatchObject({ title: 'Saved meanwhile', updated_at: T1 })
        expect(upsertedIds('journals')).toEqual(['j-1'])
    })

    describe('ending a brew session online', () => {
        const START = Date.parse('2026-11-14T09:00:00Z')
        const ENDED = START + 61_000
        const brewRow = { id: 'b-1', user_id: USER, teaId: 'tea-1', startedAt: T0, infusions: [], created_at: T0, updated_at: T0, deleted_at: null }

        beforeEach(() => {
            vi.useFakeTimers({ now: START, toFake: ['Date'] })
        })

        afterEach(() => {
            useBrewSessionStore.getState().clearSession()
            vi.useRealTimers()
        })

        /** Holds the n-th brews request that `matches` until only one brews sync, the one waiting for it, is left running. */
        function holdUntilTheOtherSyncEnds(matches: (request: SentRequest) => boolean, n = 1) {
            let seen = 0
            server.hold = request => {
                if (request.table !== 'brews' || !matches(request) || ++seen !== n) return null
                return vi.waitFor(() => expect(useSyncStore.getState().activeSyncs).toBe(1))
            }
        }

        const orderings: [string, () => void][] = [
            ['in the order they were sent', () => {}],
            ["with the first sync's pull held until the second sync has ended", () => holdUntilTheOtherSyncEnds(r => r.op === 'select')],
            ["with the second sync's pull held until the first sync has ended", () => holdUntilTheOtherSyncEnds(r => r.op === 'select', 2)],
            ['with the first upload held until the other sync has ended', () => holdUntilTheOtherSyncEnds(r => r.op === 'upsert')],
        ]

        it.each(orderings)('the brew keeps its last infusion and its end everywhere, with the requests answered %s', async (_, order) => {
            server.seed('brews', [brewRow] as unknown as Row[])
            localStorage.setItem('brews', JSON.stringify([brewRow]))
            useBrewsStore.setState({ brews: JSON.parse(JSON.stringify([brewRow])) })
            useBrewSessionStore.getState().startSession('b-1', null)
            useBrewSessionStore.getState().startRun(60)
            vi.setSystemTime(ENDED)
            order()

            // What BrewTimer's handleEndSession does: two saves of the brew in the same
            // millisecond, each starting a sync of its own.
            useBrewSessionStore.getState().finishRun(Date.now())
            useBrewsStore.getState().updateBrew('b-1', { finishedAt: new Date() })
            expect(useSyncStore.getState().activeSyncs).toBe(2)
            await vi.waitFor(() => expect(useSyncStore.getState().activeSyncs).toBe(0))

            const ended = (brew: { id: string, infusions?: unknown, finishedAt?: unknown } | undefined) => {
                expect(brew?.infusions).toEqual([{ number: 1, actualTime: 60 }])
                expect(new Date(brew?.finishedAt as string).getTime()).toBe(ENDED)
            }
            ended(useBrewsStore.getState().brews.find(b => b.id === 'b-1'))
            ended(JSON.parse(localStorage.getItem('brews') ?? '[]').find((b: Row) => b.id === 'b-1'))
            ended(server.row('brews', 'b-1'))
            // The copy without its end was never sent.
            const uploads = server.writes.filter(w => w.table === 'brews' && w.op === 'upsert').map(w => (w.payload as Row[])[0])
            expect(uploads).not.toEqual([])
            expect(uploads.filter(b => !b.finishedAt)).toEqual([])
        })
    })
})

describe('sync: writes of one record reach the server in the order they were made', () => {
    // Holds the first upload to `table` until release(); `sent` lists every write as the app sends it.
    function holdFirstUpload(table: string) {
        const sent: string[] = []
        let release = () => {}
        let onHeld = () => {}
        const held = new Promise<void>(resolve => { onHeld = resolve })
        server.hold = request => {
            if (request.table !== table || request.op === 'select') return null
            sent.push(request.op)
            if (sent.length > 1) return null
            onHeld()
            return new Promise<void>(resolve => { release = resolve })
        }
        return { sent, held, release: () => release() }
    }

    const syncsIdle = () => vi.waitFor(() => expect(useSyncStore.getState().activeSyncs).toBe(0))

    function journal(id: string, overrides: Partial<Journal> = {}): Journal {
        return { id, user_id: USER, teaId: 'tea-1', brew_preset_id: null, title: id, rating: 4, content: 'notes', images: [], dateAdded: T0, updated_at: T0, deleted_at: null, ...overrides }
    }

    function editedHere() {
        const edited = journal('j-1', { title: 'First edit', updated_at: T1 })
        server.seed('journals', [journal('j-1')] as unknown as Row[])
        localStorage.setItem('journals', JSON.stringify([edited]))
        useJournalsStore.setState({ journals: [edited] })
    }

    it("a delete saved while an earlier edit's upload is in flight waits for it, and is not undone by it", async () => {
        editedHere()
        const upload = holdFirstUpload('journals')
        const first = useJournalsStore.getState().syncJournals()
        await upload.held

        useJournalsStore.getState().deleteJournal('j-1')
        await settle()
        expect(upload.sent).toEqual(['upsert'])

        upload.release()
        await first
        await syncsIdle()
        expect(upload.sent).toEqual(['upsert', 'update'])
        expect(server.row('journals', 'j-1')?.deleted_at).toEqual(expect.any(String))

        await useJournalsStore.getState().syncJournals()
        expect(useJournalsStore.getState().visibleJournals()).toEqual([])
    })

    it("an edit saved while an earlier edit's upload is in flight is the last one the server receives", async () => {
        editedHere()
        const upload = holdFirstUpload('journals')
        const first = useJournalsStore.getState().syncJournals()
        await upload.held

        useJournalsStore.getState().updateJournal('j-1', { title: 'Second edit' })
        await settle()
        expect(upload.sent).toEqual(['upsert'])

        upload.release()
        await first
        await syncsIdle()
        expect(server.writes.filter(w => w.op === 'upsert').map(w => (w.payload as Row[])[0].title)).toEqual(['First edit', 'Second edit'])
        expect(server.row('journals', 'j-1')?.title).toBe('Second edit')
        expect(useJournalsStore.getState().journals[0].title).toBe('Second edit')
    })

    it('an earlier upload that fails does not stop the write waiting for it', async () => {
        editedHere()
        const upload = holdFirstUpload('journals')
        let failed = false
        server.failWrite = call => {
            if (call.op !== 'upsert' || failed) return null
            failed = true
            return { message: 'Failed to fetch' }
        }
        const first = useJournalsStore.getState().syncJournals()
        await upload.held
        useJournalsStore.getState().updateJournal('j-1', { title: 'Second edit' })
        await settle()

        upload.release()
        expect(await first).toBe(false)
        await syncsIdle()
        expect(server.row('journals', 'j-1')?.title).toBe('Second edit')
    })

    it('a write still waiting when the user signs out is not sent', async () => {
        editedHere()
        const upload = holdFirstUpload('journals')
        const first = useJournalsStore.getState().syncJournals()
        await upload.held
        useJournalsStore.getState().updateJournal('j-1', { title: 'Second edit' })
        await settle()

        await useAuthStore.getState().signOut()
        upload.release()
        await first
        await settle()
        expect(upload.sent).toEqual(['upsert'])
    })

    it('ending a brew session while the upload of its last infusion is in flight keeps the end on the server', async () => {
        const START = Date.parse('2026-11-14T09:00:00Z')
        const row = { id: 'b-1', user_id: USER, teaId: 'tea-1', startedAt: T0, infusions: [], created_at: T0, updated_at: T0, deleted_at: null }
        vi.useFakeTimers({ now: START, toFake: ['Date'] })
        try {
            server.seed('brews', [row] as unknown as Row[])
            localStorage.setItem('brews', JSON.stringify([row]))
            useBrewsStore.setState({ brews: JSON.parse(JSON.stringify([row])) })
            useBrewSessionStore.getState().startSession('b-1', null)
            useBrewSessionStore.getState().startRun(null)

            // Stop, then End session 300 ms later.
            const upload = holdFirstUpload('brews')
            vi.setSystemTime(START + 61_000)
            useBrewSessionStore.getState().finishRun(Date.now())
            await upload.held
            vi.setSystemTime(START + 61_300)
            useBrewsStore.getState().updateBrew('b-1', { finishedAt: new Date() })
            await settle()
            expect(upload.sent).toEqual(['upsert'])
            upload.release()
            await syncsIdle()

            expect(server.row('brews', 'b-1')).toMatchObject({ finishedAt: expect.any(String), infusions: [{ number: 1, actualTime: 61 }] })
        } finally {
            useBrewSessionStore.getState().clearSession()
            vi.useRealTimers()
        }
    })
})

describe('sync: a sync that signOut() overtakes', () => {
    it('sends no further upsert or tombstone, stores nothing and returns no records', async () => {
        local([tea('a', { updated_at: T1 }), tea('b', { updated_at: T1 }), tea('c', { deleted_at: T1, updated_at: T1 })])
        remote([tea('c')])
        // The user signs out while the upload of a is in flight; it lands after the sign-out.
        let signingOut: Promise<void> | null = null
        let signedOut = false
        const sentAfterSignOut: string[] = []
        server.hold = request => {
            if (signedOut) sentAfterSignOut.push(`${request.op} ${request.table}`)
            if (request.op !== 'upsert' || signingOut) return null
            signingOut = useAuthStore.getState().signOut().then(() => { signedOut = true })
            return signingOut
        }

        const result = await syncData<Tea>('teas', 'teas')

        expect(signedOut).toBe(true)
        expect(sentAfterSignOut).toEqual([])
        // Only the upload in flight at the sign-out reached the server (refused: nobody signed in).
        expect(server.writes.map(w => w.op)).toEqual(['upsert'])
        expect(upsertedIds('teas')).toEqual(['a'])
        expect(server.row('teas', 'a')).toBeUndefined()
        expect(server.row('teas', 'b')).toBeUndefined()
        expect(server.row('teas', 'c')?.deleted_at).toBeNull()
        expect(result.records).toBeNull()
        expect(localStorage.getItem('teas')).toBeNull()
        expect(useSyncStore.getState()).toMatchObject({ isSyncing: false, justSynced: false, lastSync: null, activeSyncs: 0 })
    })

    it('sends no further upsert even when the browser refused to remove the stored list', async () => {
        local([tea('a', { updated_at: T1 }), tea('b', { updated_at: T1 })])
        vi.spyOn(Object.getPrototypeOf(localStorage) as Storage, 'removeItem').mockImplementation(() => { throw new DOMException('Denied', 'SecurityError') })
        let signingOut: Promise<void> | null = null
        server.hold = request => {
            if (request.op !== 'upsert' || signingOut) return null
            signingOut = useAuthStore.getState().signOut()
            return signingOut
        }

        await syncData<Tea>('teas', 'teas')

        expect(storedTeas().map(t => t.id)).toEqual(['a', 'b'])
        expect(upsertedIds('teas')).toEqual(['a'])
    })

    it("sets no lastSync in the emptied store, even when it had nothing to write", async () => {
        remote([tea('a')])
        // The user signs out while the pull is in flight.
        let signingOut: Promise<void> | null = null
        server.hold = request => {
            if (request.op !== 'select' || signingOut) return null
            signingOut = useAuthStore.getState().signOut()
            return signingOut
        }

        await useTeasStore.getState().syncTeas()

        expect(signingOut).not.toBeNull()
        expect(useTeasStore.getState()).toMatchObject({ teas: [], lastSync: null })
        expect(localStorage.getItem('teas')).toBeNull()
    })
})
