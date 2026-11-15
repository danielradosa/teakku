import { create } from 'zustand'
import { readRecords, saveRecords, onRecordsChangedElsewhere } from '@/helpers/localRecords'
import { v4 as uuid } from 'uuid'
import { useAuthStore } from '@/stores/useAuthStore'
import { syncData } from '@/helpers/sync'
import type { Brew, Infusion, Preset } from '@/types/Brew'
import { useTeasStore } from '@/stores/useTeasStore'
import { subscribeTable } from '@/helpers/realtime'
import { toPresetRecord } from '@/helpers/records'
import { useSyncStore } from '@/stores/useSyncStore'
import { onSignOut, signOutCount } from '@/helpers/signOut'

interface BrewsState {
    brews: Brew[]
    presets: Preset[]
    lastSync: string | null

    addBrew: (
        b: Omit<
            Brew,
            'id' | 'startedAt' | 'finishedAt' | 'infusions' | 'created_at' | 'updated_at' | 'user_id' | 'deleted_at'
        > & { presetId?: string }
    ) => string | void
    updateBrew: (id: string, updates: Partial<Brew>) => void
    deleteBrew: (id: string) => void
    addInfusion: (brewId: string, infusion: Omit<Infusion, 'number'>) => void

    addPreset: (p: Omit<Preset, 'id' | 'created_at' | 'updated_at' | 'user_id' | 'deleted_at'>) => void
    updatePreset: (id: string, updates: Partial<Preset>) => void
    deletePreset: (id: string) => void

    getBrewName: (id: string) => string

    /** Resolves true when the brews synced; never rejects. */
    syncBrews: () => Promise<boolean>
    /** Resolves true when the presets synced; never rejects. */
    syncPresets: () => Promise<boolean>

    initRealtime: () => void
    stopRealtime: () => void
    brewsRealtimeUnsub?: () => void

    visibleBrews: () => Brew[]
    visiblePresets: () => Preset[]
}

// What a sync would repair is repaired as the list is loaded; nothing is written
// back. Brews have no repair.
const loadBrews = () => readRecords<Brew>('brews')
const loadPresets = () => readRecords<Preset>('presets').map(toPresetRecord)

export const useBrewsStore = create<BrewsState>((set, get) => ({
    brews: loadBrews(),
    presets: loadPresets(),
    lastSync: null,

    addBrew: (b) => {
        const { user } = useAuthStore.getState()
        if (!user) return

        const now = new Date().toISOString()
        const newBrew: Brew = {
            ...b,
            id: uuid(),
            user_id: user.id,
            startedAt: now,
            infusions: [],
            created_at: now,
            updated_at: now,
            deleted_at: null,
        }

        const updated = [...get().brews, newBrew]
        saveRecords('brews', updated)
        set({ brews: updated })

        if (navigator.onLine) get().syncBrews()
        return newBrew.id
    },

    updateBrew: (id, updates) => {
        const now = new Date().toISOString()
        const updated = get().brews.map(b =>
            b.id === id ? { ...b, ...updates, updated_at: now } : b
        )
        saveRecords('brews', updated)
        set({ brews: updated })

        if (navigator.onLine) get().syncBrews()
    },

    deleteBrew: (id) => {
        const now = new Date().toISOString()
        const updated = get().brews.map(b =>
            b.id === id ? { ...b, deleted_at: now, updated_at: now } : b
        )
        saveRecords('brews', updated)
        set({ brews: updated })

        if (navigator.onLine) get().syncBrews()
    },

    addInfusion: (brewId, infusion) => {
        const now = new Date().toISOString()
        const updated = get().brews.map(b => {
            if (b.id === brewId) {
                const nextNumber = b.infusions.length + 1
                return {
                    ...b,
                    infusions: [...b.infusions, { ...infusion, number: nextNumber }],
                    updated_at: now,
                }
            }
            return b
        })

        saveRecords('brews', updated)
        set({ brews: updated })
        if (navigator.onLine) get().syncBrews()
    },

    addPreset: (p) => {
        const { user } = useAuthStore.getState()
        if (!user) return

        const now = new Date().toISOString()
        const newPreset: Preset = toPresetRecord({
            ...p,
            id: uuid(),
            user_id: user.id,
            teaId: p.teaId ? p.teaId : null,
            teaType: p.teaType ? p.teaType : null,
            created_at: now,
            updated_at: now,
            deleted_at: null,
        })

        const updated = [...get().presets, newPreset]
        saveRecords('presets', updated)
        set({ presets: updated })

        if (navigator.onLine) get().syncPresets()
    },

    updatePreset: (id, updates) => {
        const now = new Date().toISOString()

        // The tea link changes only when the update names it ("sync type" names
        // only teaType); a named empty value means none.
        const fixedUpdates: Partial<Preset> = { ...updates }
        if ('teaId' in updates) fixedUpdates.teaId = updates.teaId || null
        if ('teaType' in updates) fixedUpdates.teaType = updates.teaType || null

        const updated = get().presets.map(p =>
            p.id === id ? toPresetRecord({ ...p, ...fixedUpdates, updated_at: now }) : p
        )

        saveRecords('presets', updated)
        set({ presets: updated })

        if (navigator.onLine) get().syncPresets()
    },

    deletePreset: (id) => {
        const now = new Date().toISOString()
        const updated = get().presets.map(p =>
            p.id === id ? { ...p, deleted_at: now, updated_at: now } : p
        )
        saveRecords('presets', updated)
        set({ presets: updated })

        if (navigator.onLine) get().syncPresets()
    },

    getBrewName: (id?: string): string => {
        if (!id) return ''

        const { visibleBrews, visiblePresets } = useBrewsStore.getState()
        const brew = visibleBrews().find(b => b.id === id)
        if (!brew) return ''

        const { visibleTeas } = useTeasStore.getState()
        const tea = visibleTeas().find(t => t.id === brew.teaId)
        const teaName = tea?.name ?? 'unknown tea'

        const preset = visiblePresets().find(p => p.id === brew.presetId)
        const presetName = preset?.name ? ` [${preset.name}]` : ''

        const date = brew.startedAt ? ` – ${new Date(brew.startedAt).toLocaleDateString()}` : ''

        return `${teaName}${presetName}${date}`
    },

    syncBrews: async () => {
        const { records, ok } = await syncData<Brew>('brews', 'brews')
        if (records) set({ brews: records })
        if (ok) set({ lastSync: new Date().toISOString() })
        return ok
    },

    syncPresets: async () => {
        const { records, ok } = await syncData<Preset>('presets', 'presets', toPresetRecord)
        if (records) set({ presets: records })
        if (ok) set({ lastSync: new Date().toISOString() })
        return ok
    },

    initRealtime: () => {
        const { user } = useAuthStore.getState()
        if (!user) return

        let brewsUnsub: () => void
        let presetsUnsub: () => void

        const { startSync, finishSync } = useSyncStore.getState()

        // eslint-disable-next-line prefer-const
        brewsUnsub = subscribeTable<Brew>('brews', user.id, async (updatedBrew) => {
            const syncToken = startSync()
            await new Promise(r => setTimeout(r, 1000))
            // Not into the emptied list of a signOut() that came in the meantime.
            if (signOutCount() === syncToken) {
                set((state) => {
                    const exists = state.brews.find(b => b.id === updatedBrew.id)
                    if (exists) {
                        return { brews: state.brews.map(b => b.id === updatedBrew.id ? updatedBrew : b) }
                    } else {
                        return { brews: [...state.brews, updatedBrew] }
                    }
                })
            }
            finishSync(true, syncToken)
        })
        // eslint-disable-next-line prefer-const
        presetsUnsub = subscribeTable<Preset>('presets', user.id, async (updatedPreset) => {
            const syncToken = startSync()
            set((state) => {
                const exists = state.presets.find(p => p.id === updatedPreset.id)
                if (exists) {
                    return { presets: state.presets.map(p => p.id === updatedPreset.id ? updatedPreset : p) }
                } else {
                    return { presets: [...state.presets, updatedPreset] }
                }
            })
            await new Promise(r => setTimeout(r, 1000))
            finishSync(true, syncToken)
        })
        set({
            brewsRealtimeUnsub: () => {
                brewsUnsub?.()
                presetsUnsub?.()
            }
        })
    },

    stopRealtime: () => {
        const unsub = get().brewsRealtimeUnsub
        if (unsub) unsub()
        set({ brewsRealtimeUnsub: undefined })
    },

    visibleBrews: () => get().brews.filter(b => !b.deleted_at),
    visiblePresets: () => get().presets.filter(p => !p.deleted_at),
}))

// Another tab saved the brews or presets (or cleared localStorage): this tab's lists follow.
onRecordsChangedElsewhere('brews', () => useBrewsStore.setState({ brews: loadBrews() }))
onRecordsChangedElsewhere('presets', () => useBrewsStore.setState({ presets: loadPresets() }))

// signOut() empties this tab's brews and presets; a session that ends any other way leaves them.
onSignOut(() => useBrewsStore.setState({ brews: [], presets: [], lastSync: null }))
