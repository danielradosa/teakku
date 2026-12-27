import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/useAuthStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import DesktopNavDummy from '@/components/layout/DesktopNavDummy'
import DesktopSidebarDummy from '@/components/layout/DesktopSidebarDummy'
import i18n from '@/lang'
import { LANGUAGE_KEY } from '@/helpers/storageKeys'

// The theme the last settings load cached on this device; none (the default
// theme) when the browser refuses localStorage.
function cachedTheme(): string | null {
    try {
        return localStorage.getItem('theme')
    } catch {
        return null
    }
}

export default function AppInitializer({ children }: { children: React.ReactNode }) {
    const initAuth = useAuthStore((s) => s.initAuth)
    const { settings } = useSettingsStore()
    const [ready, setReady] = useState(false)

    const applyTheme = (themeName: string | null | undefined) => {
        const theme = themeName?.toLowerCase() || 'default'
        const themeMap: Record<string, string> = {
            cozy: '/themes/cozy.css',
            night: '/themes/night.css',
            sakura: '/themes/sakura.css',
        }

        const key = Object.keys(themeMap).find(k => theme.includes(k))
        const themeFile = key ? themeMap[key] : '/themes/default.css'

        let link = document.getElementById('theme-css') as HTMLLinkElement | null
        if (link) {
            link.href = themeFile
        } else {
            link = document.createElement('link')
            link.rel = 'stylesheet'
            link.href = themeFile
            link.id = 'theme-css'
            document.head.appendChild(link)
        }
    }

    useEffect(() => {
        applyTheme(cachedTheme())
    }, [])

    useEffect(() => {
        if (settings?.language) {
            i18n.changeLanguage(settings.language)
            // Cached like the theme, so the next cold load starts in it (lang/index.ts).
            try {
                localStorage.setItem(LANGUAGE_KEY, settings.language)
            } catch (err) {
                console.warn('⚠️ localStorage refused to cache the language', err)
            }
        }
    }, [settings?.language])

    useEffect(() => {
        if (settings?.theme) {
            applyTheme(settings.theme)
            // Cached for the next cold load; a refusal costs only that.
            try {
                localStorage.setItem('theme', settings.theme)
            } catch (err) {
                console.warn('⚠️ localStorage refused to cache the theme', err)
            }
        }
    }, [settings?.theme])

    // Settings are not loaded here: SyncOnReconnect's first sync loads them once
    // auth is initialised and a user is signed in, without holding up first paint.
    useEffect(() => {
        const init = async () => {
            try {
                await initAuth()
            } catch (err) {
                // The app still starts, with the auth state the store holds now:
                // the cached session if one was read, otherwise signed out. The
                // route guards decide from there.
                console.error('❌ Auth check at start-up failed:', err)
                useAuthStore.setState({ initialized: true, loading: false })
            }
            setReady(true)
        }
        init()
    }, [initAuth])

    if (!ready) {
        return (
            <>
                <DesktopNavDummy />
                <DesktopSidebarDummy />
            </>
        )
    }

    return <>{children}</>
}
