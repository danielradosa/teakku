import { storage } from '@/helpers/storage'
import { mergeRecords } from '@/helpers/merge'
import { useAuthStore } from '@/stores/useAuthStore'

// The working copy of the synced record lists (teas, journals, brews, presets)
// in localStorage. The stores and syncData read and write it only through these.

type LocalRecord = { id: string; updated_at?: string; deleted_at?: string | null }

/**
 * Lists localStorage refused to save (full or disabled), per key: the newest
 * copy this page has of them. Kept for the signed-in account until a save of
 * that key goes through, the account changes, or another tab removes the key.
 */
const unsaved = new Map<string, LocalRecord[]>()

// They belong to the session that made them: signing out or switching account drops them.
useAuthStore.subscribe((state, previous) => {
    if (state.user?.id !== previous.user?.id) unsaved.clear()
})

function storedRecords<T extends LocalRecord>(key: string): T[] {
    const stored = storage.get<unknown>(key)
    if (!Array.isArray(stored)) return []
    return stored.filter((r): r is T => typeof r === 'object' && r !== null)
}

/**
 * The list as this page last saved it: localStorage's copy, with a list this
 * page could not save laid over it by the merge rule (a tombstone wins,
 * otherwise the newer updated_at, and on a tie the refused copy, the later
 * save), so neither this page's unsaved change nor a newer one another tab
 * saved is lost. Writes nothing and repairs nothing.
 */
export function readRecords<T extends LocalRecord>(key: string): T[] {
    const stored = storedRecords<T>(key)
    const kept = unsaved.get(key) as T[] | undefined
    return kept ? mergeRecords(kept, stored, true) : stored
}

/**
 * Saves the list to localStorage. Never throws: false when the browser refused
 * it (storage.set then tells the user, once per page load); the list is then
 * kept in memory, so the next readRecords, and so the next sync, still has it.
 */
export function saveRecords<T extends LocalRecord>(key: string, records: T[]): boolean {
    if (storage.set(key, records)) {
        unsaved.delete(key)
        return true
    }
    if (useAuthStore.getState().user) unsaved.set(key, records)
    return false
}

/**
 * Calls `reload` when another tab changes the key or clears localStorage (the
 * browser fires the 'storage' event only in the other tabs), so this tab's next
 * save does not write a list without the other tab's records.
 */
export function onRecordsChangedElsewhere(key: string, reload: () => void) {
    window.addEventListener('storage', (event) => {
        if (event.key !== key && event.key !== null) return
        // Removed or cleared there (a sign-out, cleared site data): this page's unsaved list goes too.
        if (event.newValue === null) unsaved.delete(key)
        reload()
    })
}
