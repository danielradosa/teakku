/**
 * Whether the link from a forgotten-password e-mail opened this tab. Read as
 * the module loads: utils/supa imports it before it creates the auth client,
 * which takes the link out of the address.
 */
export const openedByPasswordLink = new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery'
