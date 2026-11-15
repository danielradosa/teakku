import type { User } from '@supabase/supabase-js'
import { fakeSupabase as server, type Row } from '@/__tests__/support/fakeSupabase'
import { useAuthStore } from '@/stores/useAuthStore'

vi.mock('@/utils/supa', async () => ({
    default: (await import('@/__tests__/support/fakeSupabase')).fakeSupabase.client,
}))

const T0 = '2026-11-01T00:00:00.000Z'

function tea(id: string, userId: string): Row {
    return { id, user_id: userId, name: id, type: 'green', updated_at: T0, deleted_at: null }
}

beforeEach(() => {
    server.reset()
    server.seed('teas', [tea('mine', 'user-1'), tea('theirs', 'user-2')])
})

afterEach(() => {
    useAuthStore.setState({ user: null })
})

describe('the fake server applies the owner-only policies by default, as the signed-in user', () => {
    it('shows and lets the signed-in user change only their own rows', async () => {
        useAuthStore.setState({ user: { id: 'user-1' } as User })

        const { data } = await server.client.from('teas').select()
        expect((data as Row[]).map(r => r.id)).toEqual(['mine'])

        const theirs = await server.client.from('teas').upsert([{ ...tea('theirs', 'user-1'), name: 'taken' }])
        expect(theirs.error?.code).toBe('42501')
        const asOther = await server.client.from('teas').upsert([tea('new', 'user-2')])
        expect(asOther.error?.code).toBe('42501')
        const update = await server.client.from('teas').update({ name: 'renamed' }).eq('id', 'theirs')
        expect(update.error).toBeNull()
        expect(server.row('teas', 'theirs')?.name).toBe('theirs')

        const own = await server.client.from('teas').upsert([{ ...tea('mine', 'user-1'), name: 'renamed' }])
        expect(own.error).toBeNull()
        expect(server.row('teas', 'mine')?.name).toBe('renamed')
    })

    it('follows the user signed in at the time of the call, and shows nothing and accepts no write when nobody is', async () => {
        useAuthStore.setState({ user: { id: 'user-2' } as User })
        const { data } = await server.client.from('teas').select()
        expect((data as Row[]).map(r => r.id)).toEqual(['theirs'])

        useAuthStore.setState({ user: null })
        const signedOut = await server.client.from('teas').select()
        expect(signedOut.data).toEqual([])
        expect((await server.client.from('teas').upsert([tea('new', 'user-1')])).error?.code).toBe('42501')
    })

    it('applies none of them when a test turns them off', async () => {
        server.rowLevelSecurity = false // this test checks the switch itself
        const { data } = await server.client.from('teas').select()
        expect((data as Row[]).map(r => r.id)).toEqual(['mine', 'theirs'])
    })
})
