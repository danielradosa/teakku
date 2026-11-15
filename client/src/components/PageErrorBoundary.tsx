import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { t } from 'i18next'

interface BoundaryProps {
    /** The path shown. Going to another path shows that page again. */
    path: string
    children: ReactNode
}

interface BoundaryState {
    failed: boolean
    path: string
}

class Boundary extends Component<BoundaryProps, BoundaryState> {
    state: BoundaryState = { failed: false, path: this.props.path }

    static getDerivedStateFromError(): Partial<BoundaryState> {
        return { failed: true }
    }

    static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): Partial<BoundaryState> | null {
        return props.path === state.path ? null : { failed: false, path: props.path }
    }

    componentDidCatch(error: unknown, info: ErrorInfo) {
        console.error('❌ Page failed to render:', error, info.componentStack ?? '')
    }

    render() {
        if (!this.state.failed) return this.props.children
        return (
            <section className="page-wrap">
                <p className="msg error">{t('page_error_text')}</p>
                <div className="quick-action-btns">
                    <button type="button" className="btn btn-action" onClick={() => window.location.reload()}>
                        {t('page_error_reload_btn')}
                    </button>
                </div>
            </section>
        )
    }
}

/**
 * Shows a short message and a button that reloads the app in place of a page
 * that threw while rendering or whose chunk failed to load, instead of a blank
 * app. The error is logged. Going to another route shows that route.
 */
export default function PageErrorBoundary({ children }: { children: ReactNode }) {
    const { pathname } = useLocation()
    return <Boundary path={pathname}>{children}</Boundary>
}
