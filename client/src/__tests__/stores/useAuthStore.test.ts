import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'

const auth = vi.hoisted(() => ({
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signOut: vi.fn(),
}))

// `from` and `channel` serve the sign-out tests below: a slow server whose reads
// and settings updates wait until the test lets them through, and realtime
// channels whose handlers the test calls itself.
const server = vi.hoisted(() => ({
    from: vi.fn(),
    heldReads: [] as (() => void)[],
    heldWrites: [] as (() => void)[],
    channel: vi.fn(),
    removeChannel: vi.fn(),
}))

vi.mock('@/utils/supa', () => ({
    default: { auth, from: server.from, channel: server.channel, removeChannel: server.removeChannel },
}))

// supabase-js 2.x stores the session under `sb-<project ref>-auth-token`, and
// auth-js `_saveSession` writes the session object itself there as JSON.
const STORAGE_KEY = 'sb-abcdefghijklmnopqrst-auth-token'

type AuthListener = (event: AuthChangeEvent, session: Session | null) => void

function makeSession(userId: string, accessToken = `access-${userId}`): Session {
    return {
        access_token: accessToken,
        refresh_token: `refresh-${userId}`,
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: {
            id: userId,
            aud: 'authenticated',
            role: 'authenticated',
            email: `${userId}@example.com`,
            app_metadata: { provider: 'email', providers: ['email'] },
            user_metadata: {},
            created_at: '2026-01-01T00:00:00Z',
        },
    }
}

function storeSession(session: Session) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
}

// The store reads the cached session when its module loads, so each test
// imports a fresh copy after preparing localStorage.
async function loadStore() {
    vi.resetModules()
    return (await import('@/stores/useAuthStore')).useAuthStore
}

function authListener(): AuthListener {
    const call = auth.onAuthStateChange.mock.calls.at(-1)
    if (!call) throw new Error('initAuth did not subscribe to auth changes')
    return call[0]
}

interface Reply {
    data: unknown
    error: null
}

// One table of a slow server holding `rows`: the first page of a read, or a
// settings read, waits until the test calls releaseRead(); writes land at once.
function slowTable(rows: object[]) {
    let write = false
    let firstPage = true
    let single = false
    const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        range: (from: number) => {
            firstPage = from === 0
            return query
        },
        maybeSingle: () => {
            single = true
            return query
        },
        upsert: () => {
            write = true
            return query
        },
        update: () => {
            write = true
            return query
        },
        then: (onOk: (reply: Reply) => unknown, onError?: (reason: unknown) => unknown) => {
            const reply = (): Reply => ({
                data: write ? null : single ? rows[0] ?? null : firstPage ? rows : [],
                error: null,
            })
            const ready = write || !firstPage ? Promise.resolve() : new Promise<void>(resolve => server.heldReads.push(resolve))
            return ready.then(reply).then(onOk, onError)
        },
    }
    return query
}

// The settings row on a slow server: an update waits until the test calls
// releaseWrite(), then answers with the row as updated.
function slowSettingsUpdate(row: object) {
    let changes = {}
    const query = {
        update: (values: object) => {
            changes = values
            return query
        },
        eq: () => query,
        select: () => query,
        single: () => query,
        then: (onOk: (reply: Reply) => unknown, onError?: (reason: unknown) => unknown) =>
            new Promise<void>(resolve => server.heldWrites.push(resolve))
                .then((): Reply => ({ data: { ...row, ...changes }, error: null }))
                .then(onOk, onError),
    }
    return query
}

// Realtime channels that never connect: returns their handlers by channel name
// (`realtime-<table>-<user id>`), for the test to deliver a row as realtime would.
function fakeRealtime() {
    const handlers = new Map<string, (payload: { new: unknown }) => void>()
    server.channel.mockImplementation((name: string) => {
        const channel = {
            on: (_event: string, _filter: object, handler: (payload: { new: unknown }) => void) => {
                handlers.set(name, handler)
                return channel
            },
            subscribe: () => channel,
        }
        return channel
    })
    return handlers
}

async function flush() {
    for (let i = 0; i < 50; i++) await Promise.resolve()
}

async function releaseRead() {
    await flush()
    const release = server.heldReads.shift()
    if (!release) throw new Error('no read is waiting')
    release()
    await flush()
}

async function releaseWrite() {
    await flush()
    const release = server.heldWrites.shift()
    if (!release) throw new Error('no write is waiting')
    release()
    await flush()
}

const T1 = '2026-11-01T00:00:00.000Z'

function tea(id: string) {
    return { id, user_id: 'user-1', name: id, type: 'green', inventory: '', dateAdded: T1, updated_at: T1, deleted_at: null }
}

describe('useAuthStore', () => {
    beforeEach(() => {
        localStorage.clear()
        auth.getSession.mockReset()
        auth.onAuthStateChange.mockReset()
        auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
        auth.signOut.mockReset()
        server.from.mockReset()
        server.heldReads = []
        server.heldWrites = []
        server.channel.mockReset()
        server.removeChannel.mockReset()
    })

    describe('with a cached session', () => {
        it('reads it into the initial state and the first set(), before getSession settles', async () => {
            const cached = makeSession('user-1')
            storeSession(cached)
            const useAuthStore = await loadStore()

            expect(useAuthStore.getState()).toMatchObject({
                user: { id: 'user-1' },
                session: { access_token: cached.access_token },
                initialized: false,
                loading: false,
            })

            let settleGetSession!: (result: unknown) => void
            auth.getSession.mockReturnValue(new Promise((resolve) => { settleGetSession = resolve }))
            const done = useAuthStore.getState().initAuth()

            expect(useAuthStore.getState()).toMatchObject({
                user: { id: 'user-1' },
                session: { access_token: cached.access_token },
                initialized: true,
                loading: false,
            })

            settleGetSession({ data: { session: cached }, error: null })
            await done
            expect(useAuthStore.getState().user?.id).toBe('user-1')
        })

        it('takes user and session from getSession when it returns one', async () => {
            storeSession(makeSession('user-1', 'cached-token'))
            const useAuthStore = await loadStore()
            const fresh = makeSession('user-1', 'fresh-token')
            auth.getSession.mockResolvedValue({ data: { session: fresh }, error: null })

            await useAuthStore.getState().initAuth()

            expect(useAuthStore.getState().session).toEqual(fresh)
            expect(useAuthStore.getState().user).toEqual(fresh.user)

            const refreshed = makeSession('user-1', 'refreshed-token')
            authListener()('TOKEN_REFRESHED', refreshed)
            expect(useAuthStore.getState().session).toEqual(refreshed)
        })

        it('signs out on a later INITIAL_SESSION without a session when getSession returned one', async () => {
            storeSession(makeSession('user-1', 'cached-token'))
            const useAuthStore = await loadStore()
            const fresh = makeSession('user-1', 'fresh-token')
            auth.getSession.mockResolvedValue({ data: { session: fresh }, error: null })

            await useAuthStore.getState().initAuth()
            expect(useAuthStore.getState().session).toEqual(fresh)

            // Nothing was kept from the cache, so the offline guard must not swallow this.
            authListener()('INITIAL_SESSION', null)

            expect(useAuthStore.getState()).toMatchObject({ user: null, session: null })
        })

        it('signs out when getSession resolves with no session and no error', async () => {
            storeSession(makeSession('user-1'))
            const useAuthStore = await loadStore()
            auth.getSession.mockResolvedValue({ data: { session: null }, error: null })

            await useAuthStore.getState().initAuth()

            expect(useAuthStore.getState()).toMatchObject({ user: null, session: null })
        })

        it('signs out when the auth server rejects the session', async () => {
            storeSession(makeSession('user-1'))
            const useAuthStore = await loadStore()
            auth.getSession.mockResolvedValue({
                data: { session: null },
                error: new AuthApiError('Invalid Refresh Token: Refresh Token Not Found', 400, 'refresh_token_not_found'),
            })

            await useAuthStore.getState().initAuth()

            expect(useAuthStore.getState()).toMatchObject({ user: null, session: null })
        })

        it('keeps the cached user when getSession cannot reach the auth server', async () => {
            const cached = makeSession('user-1')
            storeSession(cached)
            const useAuthStore = await loadStore()
            auth.getSession.mockResolvedValue({
                data: { session: null },
                error: new AuthRetryableFetchError('Failed to fetch', 0),
            })

            await useAuthStore.getState().initAuth()

            expect(useAuthStore.getState().user?.id).toBe('user-1')
            expect(useAuthStore.getState().session?.access_token).toBe(cached.access_token)

            // auth-js reports the same failed refresh as an INITIAL_SESSION without a session.
            authListener()('INITIAL_SESSION', null)
            expect(useAuthStore.getState().user?.id).toBe('user-1')

            authListener()('SIGNED_OUT', null)
            expect(useAuthStore.getState()).toMatchObject({ user: null, session: null })
        })

        it('ignores a stored value that is not a session', async () => {
            localStorage.setItem(STORAGE_KEY, JSON.stringify('not-a-session'))
            const useAuthStore = await loadStore()

            expect(useAuthStore.getState()).toMatchObject({ user: null, session: null, loading: true })
        })
    })

    describe('without a cached session', () => {
        it('starts signed out and takes the user from getSession', async () => {
            const useAuthStore = await loadStore()

            expect(useAuthStore.getState()).toMatchObject({ user: null, session: null, initialized: false, loading: true })

            const fresh = makeSession('user-2')
            auth.getSession.mockResolvedValue({ data: { session: fresh }, error: null })
            await useAuthStore.getState().initAuth()

            expect(useAuthStore.getState()).toMatchObject({ initialized: true, loading: false })
            expect(useAuthStore.getState().session).toEqual(fresh)
            expect(useAuthStore.getState().user).toEqual(fresh.user)
        })

        it('stays signed out when getSession cannot reach the auth server', async () => {
            const useAuthStore = await loadStore()
            auth.getSession.mockResolvedValue({
                data: { session: null },
                error: new AuthRetryableFetchError('Failed to fetch', 0),
            })

            await useAuthStore.getState().initAuth()
            authListener()('INITIAL_SESSION', null)

            expect(useAuthStore.getState()).toMatchObject({ user: null, session: null, initialized: true })
        })
    })

    it('signOut clears only app-owned keys', async () => {
        storeSession(makeSession('user-1'))
        for (const key of ['teas', 'brews', 'presets', 'journals', 'theme', 'language', 'unrelated']) {
            localStorage.setItem(key, '[]')
        }
        const useAuthStore = await loadStore()
        auth.signOut.mockResolvedValue({ error: null })

        await useAuthStore.getState().signOut()

        expect(auth.signOut).toHaveBeenCalledOnce()
        expect(Object.keys(localStorage)).toEqual(['unrelated'])
        expect(useAuthStore.getState()).toMatchObject({ user: null, session: null })
    })

    describe('signing out empties this tab', () => {
        // Fresh copies of every store that holds an account's data, loaded from
        // localStorage as a page load does, signed in as user-1.
        async function loadSignedIn() {
            storeSession(makeSession('user-1'))
            localStorage.setItem('teas', JSON.stringify([tea('tea-1')]))
            localStorage.setItem('journals', JSON.stringify([{ id: 'j-1', user_id: 'user-1', teaId: 'tea-1', title: 'Morning', content: '', dateAdded: T1, updated_at: T1, deleted_at: null }]))
            localStorage.setItem('brews', JSON.stringify([{ id: 'b-1', user_id: 'user-1', teaId: 'tea-1', startedAt: T1, infusions: [], updated_at: T1, deleted_at: null }]))
            localStorage.setItem('presets', JSON.stringify([{ id: 'p-1', user_id: 'user-1', name: 'Gongfu', infusionsAmount: 1, infusionTimes: [20], updated_at: T1, deleted_at: null }]))
            const useAuthStore = await loadStore()
            const { useTeasStore } = await import('@/stores/useTeasStore')
            const { useJournalsStore } = await import('@/stores/useJournalsStore')
            const { useBrewsStore } = await import('@/stores/useBrewsStore')
            const { useSettingsStore } = await import('@/stores/useSettingsStore')
            const { useSyncStore } = await import('@/stores/useSyncStore')
            auth.signOut.mockResolvedValue({ error: null })
            return { useAuthStore, useTeasStore, useJournalsStore, useBrewsStore, useSettingsStore, useSyncStore }
        }

        const settings = { id: 'settings-1', user_id: 'user-1', theme: 'Teanote Night', ai_enabled: true, language: 'sk', updated_at: T1 } as const

        it('of the lists, the settings and the sync line loaded for the previous account, before any sync', async () => {
            const s = await loadSignedIn()
            s.useSettingsStore.setState({ settings })
            s.useSyncStore.getState().startSync()
            s.useSyncStore.getState().finishSync(true)
            expect(s.useTeasStore.getState().teas).toHaveLength(1)
            expect(s.useJournalsStore.getState().journals).toHaveLength(1)
            expect(s.useBrewsStore.getState()).toMatchObject({ brews: [{ id: 'b-1' }], presets: [{ id: 'p-1' }] })
            expect(s.useSyncStore.getState()).toMatchObject({ justSynced: true, lastSync: expect.any(String) })

            await s.useAuthStore.getState().signOut()

            expect(s.useTeasStore.getState().teas).toEqual([])
            expect(s.useJournalsStore.getState().journals).toEqual([])
            expect(s.useBrewsStore.getState()).toMatchObject({ brews: [], presets: [] })
            expect(s.useSettingsStore.getState().settings).toBeNull()
            expect(s.useSyncStore.getState()).toMatchObject({ isSyncing: false, justSynced: false, lastSync: null, activeSyncs: 0 })
            expect(server.from).not.toHaveBeenCalled()
        })

        it('only on signOut(): a session that ends otherwise leaves the lists and the settings as they are', async () => {
            const s = await loadSignedIn()
            s.useSettingsStore.setState({ settings })
            auth.getSession.mockResolvedValue({ data: { session: makeSession('user-1') }, error: null })
            await s.useAuthStore.getState().initAuth()

            // The refresh token was revoked elsewhere: auth-js reports a sign-out.
            authListener()('SIGNED_OUT', null)

            expect(s.useAuthStore.getState().user).toBeNull()
            expect(s.useTeasStore.getState().teas).toHaveLength(1)
            expect(s.useBrewsStore.getState().presets).toHaveLength(1)
            expect(s.useSettingsStore.getState().settings).toEqual(settings)
            expect(JSON.parse(localStorage.getItem('teas')!)).toHaveLength(1)
        })

        it('also of a sync that was running when signOut() ran, once it lands', async () => {
            const s = await loadSignedIn()
            server.from.mockImplementation(() => slowTable([tea('tea-1'), tea('tea-2')]))
            const syncing = s.useTeasStore.getState().syncTeas()
            await flush()
            expect(s.useSyncStore.getState().isSyncing).toBe(true)

            await s.useAuthStore.getState().signOut()
            await releaseRead()
            await syncing

            expect(s.useTeasStore.getState().teas).toEqual([])
            expect(localStorage.getItem('teas')).toBeNull()
            expect(s.useSyncStore.getState()).toMatchObject({ isSyncing: false, justSynced: false, lastSync: null, activeSyncs: 0 })
        })

        it('also of a settings load that was running when signOut() ran, once it lands', async () => {
            const s = await loadSignedIn()
            server.from.mockImplementation(() => slowTable([settings]))
            const loading = s.useSettingsStore.getState().loadSettings()
            await flush()

            await s.useAuthStore.getState().signOut()
            await releaseRead()
            await loading

            expect(s.useSettingsStore.getState().settings).toBeNull()
        })

        it('also of a settings update that was running when signOut() ran, once it lands', async () => {
            const s = await loadSignedIn()
            s.useSettingsStore.setState({ settings })
            server.from.mockImplementation(() => slowSettingsUpdate(settings))
            const updating = s.useSettingsStore.getState().updateSettings({ theme: 'Teanote Cozy' })
            await flush()
            expect(server.from).toHaveBeenCalledWith('settings')

            await s.useAuthStore.getState().signOut()
            await releaseWrite()
            await updating

            expect(s.useSettingsStore.getState().settings).toBeNull()
        })

        it('also of a brew that realtime delivered just before signOut() ran, once its wait ends', async () => {
            const s = await loadSignedIn()
            const channels = fakeRealtime()
            vi.useFakeTimers()
            try {
                s.useBrewsStore.getState().initRealtime()
                const deliver = channels.get('realtime-brews-user-1')
                if (!deliver) throw new Error('initRealtime did not subscribe to brews')
                const brew = (id: string) => ({ id, user_id: 'user-1', teaId: 'tea-1', startedAt: T1, infusions: [], updated_at: T1, deleted_at: null })

                // Signed in, a delivered brew joins the list after its 1 s wait.
                deliver({ new: brew('b-2') })
                await vi.advanceTimersByTimeAsync(1000)
                expect(s.useBrewsStore.getState().brews.map(b => b.id)).toEqual(['b-1', 'b-2'])

                deliver({ new: brew('b-3') })
                await s.useAuthStore.getState().signOut()
                await vi.advanceTimersByTimeAsync(1000)

                expect(s.useBrewsStore.getState().brews).toEqual([])
                expect(s.useSyncStore.getState()).toMatchObject({ isSyncing: false, justSynced: false, lastSync: null, activeSyncs: 0 })
            } finally {
                vi.useRealTimers()
            }
        })
    })
})
