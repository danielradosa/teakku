import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import DesktopNav from '@/components/layout/DesktopNav'
import DesktopSidebar from '@/components/layout/DesktopSidebar'
import { Toaster } from 'react-hot-toast'
import PageErrorBoundary from '@/components/PageErrorBoundary'

export default function App() {
    // The brew timer's store completes a countdown when its end passes, on any
    // page. It is loaded with this signed-in shell, once auth is settled, not
    // only with the lazy Brews page, so after a reload on another page an
    // ended countdown is still recorded.
    useEffect(() => {
        import('@/stores/useBrewSessionStore').catch((err) => {
            console.error('❌ Brew timer failed to load:', err)
        })
    }, [])

    return (
        <div className="app">
            <DesktopNav />
            <div className="layout">
                <DesktopSidebar />
                <main>
                    {/* A page that fails shows a message here; the shell stays. */}
                    <PageErrorBoundary>
                        <Outlet />
                    </PageErrorBoundary>
                </main>
            </div>
            <Toaster />
        </div>
    )
}
