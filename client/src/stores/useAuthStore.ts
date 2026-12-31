import { create } from 'zustand'
import supabase from '@/utils/supa'
import { BREW_SESSION_KEY, LANGUAGE_KEY } from '@/helpers/storageKeys'
import { openedByPasswordLink } from '@/helpers/passwordLink'
import { announceSignOut, resetAfterSignOut } from '@/helpers/signOut'
import { storage } from '@/helpers/storage'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import type { User, Session, AuthError } from '@supabase/supabase-js'

interface AuthState {
    user: User | null
    session: Session | null
    initialized: boolean
    loading: boolean
    /** The user whose link from a forgotten-password e-mail opened this tab; only they may set a password without the old one. */
    passwordLinkUserId: string | null
    initAuth: () => Promise<void>
    signUp: (email: string, password: string) => Promise<AuthError | null>
    signIn: (email: string, password: string) => Promise<AuthError | null>
    signInWithProvider: (provider: 'google' | 'apple') => Promise<AuthError | null>
    sendPasswordLink: (email: string) => Promise<AuthError | null>
    updatePassword: (password: string) => Promise<AuthError | null>
    signOut: () => Promise<void>
}

// The keys in localStorage; none when the browser refuses to list them.
function storedKeys(): string[] {
    try {
        return Object.keys(localStorage)
    } catch (err) {
        console.warn('⚠️ localStorage refused to list its keys', err)
        return []
    }
}

// supabase-js 2.x keeps the session object itself, as JSON, under
// `sb-<project ref>-auth-token`.
function getCachedSession(): Session | null {
    try {
        const key = Object.keys(localStorage).find((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
        const raw = key ? localStorage.getItem(key) : null
        const data = raw ? JSON.parse(raw) : null
        const isSession = typeof data?.access_token === 'string' && typeof data?.user?.id === 'string'
        return isSession ? data : null
    } catch {
        return null
    }
}

export const useAuthStore = create<AuthState>((set) => ({
    user: getCachedSession()?.user ?? null,
    session: getCachedSession(),
    initialized: false,
    loading: !getCachedSession(),
    passwordLinkUserId: null,

    initAuth: async () => {
        const cached = getCachedSession()
        set({
            user: cached?.user ?? null,
            session: cached ?? null,
            initialized: true,
            loading: false,
        })

        // Keep the cached session only when the auth server could not be reached
        // (offline cold start). No session for any other reason means signed out.
        // When getSession() throws, the state set above stands (the cached
        // session if one was read) and the error goes to AppInitializer once
        // the listener below is registered.
        let keptOffline = false
        let failure: { error: unknown } | null = null
        try {
            const { data, error } = await supabase.auth.getSession()
            keptOffline = !data.session && cached !== null && isAuthRetryableFetchError(error)
            const session = data.session ?? (keptOffline ? cached : null)
            set({ user: session?.user ?? null, session })
        } catch (error) {
            keptOffline = cached !== null
            failure = { error }
        }

        supabase.auth.onAuthStateChange((event, newSession) => {
            // auth-js reports that same failed refresh as an INITIAL_SESSION
            // without a session; it must not sign out the user kept above
            // (offline, or from the cache after getSession() threw).
            if (keptOffline && event === 'INITIAL_SESSION' && !newSession) return
            const user = newSession?.user ?? null
            set({ user, session: newSession })
        })

        if (failure) throw failure.error
    },

    signUp: async (email, password) => {
        const { error } = await supabase.auth.signUp({ email, password })
        return error
    },

    signIn: async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password })
        const user = data.user
        if (user) {
            set({ user, session: data.session })
            return null
        }
        return error
    },

    signInWithProvider: async (provider) => {
        const { error } = await supabase.auth.signInWithOAuth({ provider })
        return error
    },

    // Supabase follows redirectTo only when the project's redirect list allows
    // the address; otherwise the link opens the project's Site URL.
    sendPasswordLink: async (email) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: `${window.location.origin}/reset-password`,
        })
        return error
    },

    updatePassword: async (password) => {
        const { error } = await supabase.auth.updateUser({ password })
        if (!error) set({ passwordLinkUserId: null })
        return error
    },

    signOut: async () => {
        // This device signs out whatever the auth client reports, as before, or
        // throws (it removes its own stored session through localStorage too).
        try {
            await supabase.auth.signOut()
        } catch (err) {
            console.warn('⚠️ The auth client could not sign out; signing out of this device anyway', err)
        }

        // The other open tabs are told before the keys go: a sync running there
        // must know of the sign-out before it finds its list missing.
        announceSignOut()

        // Clear only app-owned keys; leave unrelated localStorage intact. A
        // browser that refuses to list or remove keys does not stop the sign-out.
        const appKeys = ['teas', 'brews', 'presets', 'journals', 'theme', LANGUAGE_KEY, BREW_SESSION_KEY]
        for (const key of appKeys) storage.remove(key)
        for (const key of storedKeys()) {
            if (key.includes('auth-token') || key.startsWith('sb-')) {
                storage.remove(key)
            }
        }

        set({
            user: null,
            session: null,
            passwordLinkUserId: null,
        })

        // And this tab's in-memory copy of the account: its lists, settings and
        // sync line (helpers/signOut).
        resetAfterSignOut()
    }
}))

// The client says once that the auth server accepted a password link, as soon
// as it has checked it. That can be before initAuth() listens, so this listener
// starts as the module loads, in the same tick as the client. The client also
// tells the browser's other tabs; the link counts only in the tab it opened.
supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && openedByPasswordLink) {
        useAuthStore.setState({ passwordLinkUserId: session?.user.id ?? null })
    }
    if (event === 'SIGNED_OUT') useAuthStore.setState({ passwordLinkUserId: null })
})
