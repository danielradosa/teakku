import { create } from 'zustand'
import supabase from '@/utils/supa'
import { useAuthStore } from '@/stores/useAuthStore'
import type { Settings } from '@/types/Settings'
import { useSyncStore } from '@/stores/useSyncStore'
import { onSignOut, signOutCount } from '@/helpers/signOut'
import { DEFAULT_THEME, type ThemeName } from '@/helpers/themes'

interface SettingsState {
    settings: Settings | null
    loading: boolean
    loadSettings: () => Promise<void>
    updateSettings: (updates: Partial<Omit<Settings, 'id' | 'user_id'>>) => Promise<void>
    toggleAI: () => Promise<void>
    setTheme: (theme: ThemeName) => Promise<void>
    setLanguage: (language: Settings['language']) => Promise<void>
    syncSettings: () => void
    initRealtime: () => void
    stopRealtime: () => void
    settingsRealtimeUnsub?: () => void
}

// The settings load in flight and the account it is for. Another call for the
// same account while it runs (SettingsPage opened as the first page while
// SyncOnReconnect's first sync loads them) shares it instead of asking again.
let loadInFlight: { userId: string; promise: Promise<void> } | null = null

export const useSettingsStore = create<SettingsState>((set, get) => ({
    settings: null,
    loading: false,

    loadSettings: () => {
        const { user } = useAuthStore.getState()
        if (!user) return Promise.resolve()
        if (loadInFlight?.userId === user.id) return loadInFlight.promise

        const load = async () => {
            set({ loading: true })
            // A load that a signOut() overtakes leaves the emptied store alone.
            const signOuts = signOutCount()

            const { data, error } = await supabase
                .from('settings')
                .select('*')
                .eq('user_id', user.id)
                .maybeSingle()

            if (signOutCount() !== signOuts) return

            if (error) {
                console.error('Error loading settings:', error)
                set({ loading: false })
                return
            }

            if (!data) {
                const { data: newData, error: insertError } = await supabase
                    .from('settings')
                    .insert({
                        user_id: user.id,
                        theme: DEFAULT_THEME,
                        ai_enabled: false,
                        language: 'en'
                    })
                    .select()
                    .single()

                if (signOutCount() !== signOuts) return
                if (insertError) console.error('Error creating default settings:', insertError)
                else set({ settings: newData })
            } else {
                set({ settings: data })
            }

            set({ loading: false })
        }

        const promise = load().finally(() => {
            if (loadInFlight?.promise === promise) loadInFlight = null
        })
        loadInFlight = { userId: user.id, promise }
        return promise
    },

    updateSettings: async (updates) => {
        const s = get().settings
        if (!s) return
        const signOuts = signOutCount()

        const { data, error } = await supabase
            .from('settings')
            .update(updates)
            .eq('id', s.id)
            .select()
            .single()

        if (signOutCount() !== signOuts) return
        if (error) console.error('Error updating settings:', error)
        else set({ settings: data })
    },

    toggleAI: async () => {
        const s = get().settings
        if (!s) return
        await get().updateSettings({ ai_enabled: !s.ai_enabled })
    },

    setTheme: async (theme) => {
        await get().updateSettings({ theme })
    },

    setLanguage: async (language) => {
        await get().updateSettings({ language })
    },

    syncSettings: async () => {
        await get().loadSettings()
    },

    initRealtime: () => {
        const { user } = useAuthStore.getState()
        if (!user) return

        const { startSync, finishSync } = useSyncStore.getState()

        const sub = supabase
            .channel(`public:settings_user_${user.id}`)
            // @ts-expect-error typescript doesn't know 'postgres_changes'
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'settings',
                filter: `user_id=eq.${user.id}`
            }, async (payload: { new: Settings }) => {
                const syncToken = startSync()
                set({ settings: payload.new })
                await new Promise(r => setTimeout(r, 1000))
                finishSync(true, syncToken)
            })
            .subscribe()

        set({ settingsRealtimeUnsub: () => supabase.removeChannel(sub) })
    },

    stopRealtime: () => {
        get().settingsRealtimeUnsub?.()
    }
}))

// signOut() empties this tab's settings; a session that ends any other way leaves them.
onSignOut(() => {
    loadInFlight = null
    useSettingsStore.setState({ settings: null, loading: false })
})
