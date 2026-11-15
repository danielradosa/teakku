// What signOut() empties in this tab besides its localStorage keys: each store
// that holds the account's data in memory registers how to empty itself. Only
// signOut() runs them; a session that ends any other way (a revoked or expired
// token) leaves the stores as they are. A module of its own, so the auth store
// need not import the stores that import it.

const resets = new Set<() => void>()
let signOuts = 0

/** Registers how a store empties itself when signOut() runs in this tab. */
export function onSignOut(reset: () => void) {
    resets.add(reset)
}

/**
 * How many times signOut() has run in this tab. Work that started before a
 * sign-out (a sync, a settings load, a realtime update) compares it with the
 * count it started with and drops its result when they differ, so nothing of
 * the previous account comes back once it lands.
 */
export function signOutCount() {
    return signOuts
}

/** Empties every registered store. Only useAuthStore.signOut calls it. */
export function resetAfterSignOut() {
    signOuts++
    resets.forEach(reset => reset())
}
