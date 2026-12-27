// What signOut() empties in this tab besides its localStorage keys: each store
// that holds the account's data in memory registers how to empty itself. Only
// a sign-out runs them: signOut() in this tab, or signOut() in another open tab
// of the app, which tells this one through the sign-out marker. A session that
// ends any other way (a revoked or expired token) leaves the stores as they
// are. A module of its own, so the auth store need not import the stores that
// import it.

import { SIGN_OUT_KEY } from '@/helpers/storageKeys'

const resets = new Set<() => void>()
let signOuts = 0

/** Registers how a store empties itself when signOut() runs in this tab or another. */
export function onSignOut(reset: () => void) {
    resets.add(reset)
}

/**
 * How many sign-outs this tab has gone through (its own and other tabs').
 * Work that started before a sign-out (a sync, a settings load, a realtime
 * update) compares it with the count it started with and drops its result
 * when they differ, so nothing of the previous account comes back once it lands.
 */
export function signOutCount() {
    return signOuts
}

/** Empties every registered store. useAuthStore.signOut calls it, and so does another tab's sign-out. */
export function resetAfterSignOut() {
    signOuts++
    resets.forEach(reset => reset())
}

/**
 * Tells the app's other open tabs that signOut() ran in this one: writes the
 * sign-out marker and removes it at once. The browser fires a storage event
 * for each change in every other tab, whose listener below empties that tab
 * too. Never throws: when the browser refuses, the other tabs are not told and
 * keep what they hold in memory, as before the marker existed.
 */
export function announceSignOut() {
    try {
        localStorage.setItem(SIGN_OUT_KEY, new Date().toISOString())
        localStorage.removeItem(SIGN_OUT_KEY)
    } catch (err) {
        console.warn('⚠️ localStorage refused the sign-out marker; other tabs are not told', err)
    }
}

// signOut() ran in another tab: it has told the auth server and removed the
// app's keys, so this tab only empties its memory and drops its work in flight.
window.addEventListener('storage', (event) => {
    if (event.key === SIGN_OUT_KEY && event.newValue !== null) resetAfterSignOut()
})
