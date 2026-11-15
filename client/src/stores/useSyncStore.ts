import { create } from 'zustand'
import { onSignOut, signOutCount } from '@/helpers/signOut'

interface SyncState {
    lastSync: string | null
    isSyncing: boolean
    justSynced: boolean
    activeSyncs: number
    /** Set when any sync of the current overlapping round failed; cleared when the round ends. */
    roundFailed: boolean
    /** Starts a sync; returns the token its finishSync passes back. */
    startSync: () => number
    /**
     * Ends a sync. A sync that started before a signOut() in this tab (its
     * token is older) changes nothing: signOut() has emptied the indicator.
     */
    finishSync: (success?: boolean, token?: number) => void
}

const initialSyncLine = {
    lastSync: null,
    isSyncing: false,
    justSynced: false,
    activeSyncs: 0,
    roundFailed: false,
}

export const useSyncStore = create<SyncState>((set, get) => ({
    ...initialSyncLine,

    startSync: () => {
        const count = get().activeSyncs + 1
        set({
            activeSyncs: count,
            isSyncing: true,
            justSynced: false
        })
        return signOutCount()
    },

    finishSync: (success = true, token) => {
        if (token !== undefined && token !== signOutCount()) return
        const count = Math.max(get().activeSyncs - 1, 0)
        // A failure must not be hidden by another sync that happens to finish last.
        const failed = get().roundFailed || !success

        if (count > 0) {
            return set({ activeSyncs: count, roundFailed: failed })
        }

        if (!failed) {
            const now = new Date().toISOString()
            set({
                activeSyncs: 0,
                isSyncing: false,
                justSynced: true,
                lastSync: now
            })
            setTimeout(() => set({ justSynced: false }), 2000)
        } else {
            set({
                activeSyncs: 0,
                isSyncing: false,
                roundFailed: false
            })
        }
    }
}))

// signOut() empties the sync line: no time or success of the previous account.
onSignOut(() => useSyncStore.setState(initialSyncLine))
