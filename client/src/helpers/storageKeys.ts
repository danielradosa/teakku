// localStorage keys that more than one module reads or writes. A module of its
// own, so the stores that share a key need not import each other.

/** The running brew session (stores/useBrewSessionStore); signOut removes it. */
export const BREW_SESSION_KEY = 'brewSession'

/**
 * The language of the settings last loaded on this device (AppInitializer), so
 * a cold load starts in it before the settings arrive (lang/index.ts); signOut
 * removes it.
 */
export const LANGUAGE_KEY = 'language'

/**
 * The sign-out marker: signOut() writes the time of the sign-out here and
 * removes it at once, so the app's other open tabs get storage events for it
 * and empty themselves too (helpers/signOut). Nothing is left behind.
 */
export const SIGN_OUT_KEY = 'signOut'
