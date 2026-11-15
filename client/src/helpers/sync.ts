import { readRecords, saveRecords } from '@/helpers/localRecords'
import { mergeRecords } from '@/helpers/merge'
import { signOutCount } from '@/helpers/signOut'
import supabase from '@/utils/supa'
import { useAuthStore } from '@/stores/useAuthStore'
import { useSyncStore } from '@/stores/useSyncStore'

/**
 * Rows asked for per request. The server may send fewer (its max-rows cap);
 * the pull advances by the rows it actually got and stops at an empty page,
 * so it relies on neither number.
 */
const PAGE_SIZE = 1000

type SyncRow = { id: string; updated_at: string; deleted_at?: string | null; user_id?: string }

export interface SyncResult<T> {
    /** The merged rows, tombstones included; null when nothing could be pulled. */
    records: T[] | null
    /** True only when the pull and every write for this table succeeded. */
    ok: boolean
}

/**
 * Per table, for each sync running now, the ids it read from localStorage as
 * live records, which it may upload.
 */
const liveIdsOfRunningSyncs = new Map<string, Set<Set<string>>>()

/** Every row of the user's table, page by page in id order. Throws on any failed page. */
async function pullAll<T extends SyncRow>(table: string, userId: string): Promise<T[]> {
    const byId = new Map<string, T>()
    let offset = 0
    for (;;) {
        const { data, error } = await supabase
            .from(table)
            .select('*')
            .eq('user_id', userId)
            .order('id', { ascending: true })
            .range(offset, offset + PAGE_SIZE - 1)

        if (error) throw error
        const page = (data as T[] | null) ?? []
        if (page.length === 0) return [...byId.values()]

        for (const row of page) byId.set(row.id, row)
        offset += page.length
    }
}

/**
 * Pulls the table, merges it with the local copy (a tombstone wins, otherwise
 * the newer updated_at), pushes what is newer here, and stores the result.
 * Never throws. A failed write leaves the local data as it is, so a later sync
 * sends it again, and makes the result report failure.
 *
 * `toRecord` (helpers/records) is applied to every stored record before the
 * merge, so a record an older version stored in a shape the table refuses is
 * repaired, sent, and stored repaired. It must leave updated_at alone.
 *
 * A stored record whose user_id is another account's (left in this browser by
 * a session that ended without signOut) is never sent, as an upsert or as a
 * tombstone, and is not a failed write; it stays in localStorage exactly as
 * stored, and is returned in `records` like any other. A record without a
 * user_id is sent as the signed-in user's.
 *
 * A store mutation (or another tab) may save the key while the pull and the
 * writes are in flight. Before writing back, the key is read again: a record
 * saved meanwhile is kept, in localStorage and in `records`, wherever it wins
 * the merge rule over this sync's copy, and is left for the sync that change
 * started, or the next one, to send; a record that left localStorage meanwhile
 * (a tombstone another sync settled) is not brought back. A write-back that
 * localStorage refuses is no failure of the sync (see helpers/localRecords).
 *
 * Syncs of one table may run at once (a change's own sync and a full round).
 * A deletion of a record the server does not have is settled, and dropped,
 * only when no sync of the table that was already running as this one started
 * read that record as live: such a sync may still upload it after this pull,
 * and the deletion would then never be sent. Otherwise it is kept, as no
 * failure, for a later sync to send or settle.
 *
 * A sync that signOut() overtook (helpers/signOut) stores nothing and returns
 * `records: null`, and the sync line ignores it: signOut() has emptied the
 * list, its key and the line, and nothing of the previous account comes back.
 */
export async function syncData<T extends SyncRow>(
    table: string,
    key: string,
    toRecord: (record: T) => T = record => record
): Promise<SyncResult<T>> {
    const { user } = useAuthStore.getState()
    const { startSync, finishSync } = useSyncStore.getState()

    if (!user) {
        console.warn('⚠️ No user, cannot sync %s', table)
        return { records: null, ok: false }
    }

    const isOtherAccount = (record: T) => !!record.user_id && record.user_id !== user.id

    const syncToken = startSync()
    // The syncs of this table already running, and this one's live ids for those that start later.
    const running = liveIdsOfRunningSyncs.get(table) ?? new Set<Set<string>>()
    liveIdsOfRunningSyncs.set(table, running)
    const earlierSyncs = [...running]
    const myLiveIds = new Set<string>()
    running.add(myLiveIds)
    try {
        const stored = readRecords<T>(key)
        const local = stored.map(toRecord)
        for (const record of local) if (!record.deleted_at) myLiveIds.add(record.id)
        const remoteData = await pullAll<T>(table, user.id)
        const remoteById = new Map(remoteData.map(r => [r.id, r]))

        const merged = mergeRecords(local, remoteData)
        let failedWrites = 0

        for (const item of merged) {
            if (item.deleted_at || isOtherAccount(item)) continue
            const remoteItem = remoteById.get(item.id)
            const localTime = new Date(item.updated_at).getTime()
            const remoteTime = remoteItem ? new Date(remoteItem.updated_at).getTime() : 0

            if (!remoteItem || localTime > remoteTime) {
                const { error } = await supabase
                    .from(table)
                    .upsert([{ ...item, user_id: user.id }], { onConflict: 'id' })
                if (error) {
                    failedWrites++
                    // nosemgrep: javascript.lang.security.audit.unsafe-formatstring.unsafe-formatstring
                    console.warn('⚠️ Failed upsert for %s id=%s', table, item.id, error)
                }
            }
        }

        // Tombstones the server rejected stay on this device, so the next sync sends them again.
        const unsentTombstones = new Set<string>()
        // Tombstones of rows an earlier sync may still upload: kept for a later sync, no failure.
        const awaitingUpload = new Set<string>()
        for (const del of merged) {
            if (!del.deleted_at || isOtherAccount(del)) continue
            // Only a row the server has, and has not already marked deleted, needs its tombstone.
            const remoteItem = remoteById.get(del.id)
            if (!remoteItem && earlierSyncs.some(ids => ids.has(del.id))) awaitingUpload.add(del.id)
            if (!remoteItem || remoteItem.deleted_at) continue

            const { error: delErr } = await supabase
                .from(table)
                .update({ deleted_at: del.deleted_at, updated_at: del.updated_at })
                .eq('id', del.id)
                .eq('user_id', user.id)
            if (delErr) {
                failedWrites++
                unsentTombstones.add(del.id)
                // nosemgrep: javascript.lang.security.audit.unsafe-formatstring.unsafe-formatstring
                console.warn('⚠️ Failed remote delete for %s id=%s', table, del.id, delErr)
            }
        }

        const ok = failedWrites === 0
        if (signOutCount() !== syncToken) {
            finishSync(ok, syncToken)
            return { records: null, ok }
        }

        // What was saved under the key while this sync ran: records added or
        // changed meanwhile, and records that are gone.
        const latest = readRecords<T>(key)
        const latestById = new Map(latest.map(r => [r.id, r]))
        const storedText = new Map(stored.map(r => [r.id, JSON.stringify(r)]))
        const changed = latest.filter(r => storedText.get(r.id) !== JSON.stringify(r)).map(toRecord)
        const gone = new Set(stored.filter(r => !latestById.has(r.id)).map(r => r.id))
        const records = mergeRecords(changed, merged.filter(r => !gone.has(r.id)))
        // A change saved meanwhile that won the merge: this sync did not send it, so it stays.
        const kept = new Set<T>(changed)

        // Another account's records stay exactly as stored, tombstones included.
        saveRecords(key, records
            .filter(t => kept.has(t) || !t.deleted_at || unsentTombstones.has(t.id) || awaitingUpload.has(t.id) || isOtherAccount(t))
            .map(t => (isOtherAccount(t) ? latestById.get(t.id) ?? t : t)))

        finishSync(ok, syncToken)
        return { records, ok }
    } catch (err) {
        // nosemgrep: javascript.lang.security.audit.unsafe-formatstring.unsafe-formatstring
        console.error('❌ Sync failed for %s:', table, err)
        finishSync(false, syncToken)
        return { records: null, ok: false }
    } finally {
        running.delete(myLiveIds)
    }
}
