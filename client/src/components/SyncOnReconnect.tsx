import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useTeasStore } from '@/stores/useTeasStore'
import { useJournalsStore } from '@/stores/useJournalsStore'
import { useBrewsStore } from '@/stores/useBrewsStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useAuthStore } from '@/stores/useAuthStore'
import { initAllRealtime, stopAllRealtime } from '@/helpers/realtimeStores'
import { signOutCount } from '@/helpers/signOut'
import { t } from 'i18next'

function SyncOnReconnect() {
    const { syncTeas } = useTeasStore()
    const { syncJournals } = useJournalsStore()
    const { syncBrews, syncPresets } = useBrewsStore()
    const { syncSettings } = useSettingsStore()
    // The store swaps in a new user object on every auth event (token refresh
    // included); the sync below only needs to restart when the account changes.
    const userId = useAuthStore((s) => s.user?.id)
    // 'online' says "back online": only after the device came back (an online event).
    const [status, setStatus] = useState<'offline' | 'online' | null>(null)

    useEffect(() => {
        if (!userId) return

        const doSync = async () => {
            // A round that a sign-out overtook reports nothing, whatever its tables
            // report: its writes stopped and the previous account is gone.
            const signOuts = signOutCount()
            const overtaken = () => signOutCount() !== signOuts
            try {
                const results = await Promise.all([
                    syncTeas(),
                    syncJournals(),
                    syncBrews(),
                    syncPresets(),
                    syncSettings(),
                ])
                // A table whose pull or writes failed reports false; one toast covers the round.
                if (results.includes(false) && !overtaken()) toast.error(t('sync_failed_toast'), { duration: 4000 })
            } catch (err) {
                console.error('❌ Sync error:', err)
                if (overtaken()) return
                toast.error(t('sync_failed_toast'), { duration: 4000 })
                setStatus('offline')
            } finally {
                setTimeout(() => setStatus(null), 2000)
            }
        }

        doSync()
        initAllRealtime()

        function handleOnline() {
            setStatus('online')
            doSync()
        }

        function handleOffline() {
            setStatus('offline')
        }

        window.addEventListener('online', handleOnline)
        window.addEventListener('offline', handleOffline)

        const interval = setInterval(() => {
            if (navigator.onLine) doSync()
        }, 5 * 60 * 1000)

        if (!navigator.onLine) handleOffline()

        return () => {
            window.removeEventListener('online', handleOnline)
            window.removeEventListener('offline', handleOffline)
            clearInterval(interval)
            stopAllRealtime()
        }
    }, [userId, syncTeas, syncJournals, syncBrews, syncPresets, syncSettings])

    if (!status) return null

    return (
        <div style={{
            textAlign: 'center',
            marginTop: 10,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
        }}>
            <small className='synced-at'>
                {status === 'offline' && `❌ ${t('sidebar_connection_lost')}`}
                {status === 'online' && `🌐 ${t('sidebar_connection_back')}`}
            </small>
        </div>
    )
}

export default SyncOnReconnect
