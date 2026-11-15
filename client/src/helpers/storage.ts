import toast from 'react-hot-toast'
import { t } from 'i18next'

// A full or disabled localStorage refuses a write. The user is told once per
// page load, however many saves and syncs are refused after that.
let refusalShown = false

function tellRefused() {
    if (refusalShown) return
    refusalShown = true
    toast.error(t('local_save_failed_toast'), { duration: 6000 })
}

export const storage = {
    get<T>(key: string, fallback?: T): T {
        try {
            const data = localStorage.getItem(key)
            return data ? JSON.parse(data) : (fallback as T)
        } catch {
            return fallback as T
        }
    },

    /**
     * Never throws: true when the value was stored, false when the browser
     * refused it (quota exceeded, storage disabled). The caller's in-memory
     * change stands either way.
     */
    set<T>(key: string, value: T): boolean {
        try {
            localStorage.setItem(key, JSON.stringify(value))
            return true
        } catch (err) {
            // nosemgrep: javascript.lang.security.audit.unsafe-formatstring.unsafe-formatstring
            console.warn('⚠️ localStorage refused to save %s', key, err)
            tellRefused()
            return false
        }
    },

    remove(key: string) {
        try {
            localStorage.removeItem(key)
        } catch (err) {
            // nosemgrep: javascript.lang.security.audit.unsafe-formatstring.unsafe-formatstring
            console.warn('⚠️ localStorage refused to remove %s', key, err)
        }
    }
}
