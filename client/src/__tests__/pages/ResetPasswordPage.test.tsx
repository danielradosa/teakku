import '@/lang'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import toast, { useToasterStore } from 'react-hot-toast'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { AuthError, User } from '@supabase/supabase-js'
import ResetPasswordPage from '@/pages/ResetPasswordPage'
import { useAuthStore } from '@/stores/useAuthStore'
import { marker, switchToEnglish, switchToMarkerLanguage, untranslatedText } from '@/__tests__/support/markerLanguage'

const auth = vi.hoisted(() => ({
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signOut: vi.fn(),
    updateUser: vi.fn(),
}))

vi.mock('@/utils/supa', () => ({ default: { auth } }))

/** Stands in for the app behind the login: jsdom cannot draw the real <Toaster />. */
function Dashboard() {
    const { toasts } = useToasterStore()
    return <><p>dashboard</p>{toasts.map(shown => <p key={shown.id}>{String(shown.message)}</p>)}</>
}

function renderPage() {
    return render(
        <MemoryRouter initialEntries={['/reset-password']}>
            <Routes>
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/" element={<Dashboard />} />
            </Routes>
        </MemoryRouter>
    )
}

/** updateUser answers when the test says. */
function pendingUpdate() {
    let answer!: (result: { data: { user: User | null }; error: AuthError | null }) => void
    auth.updateUser.mockImplementation(() => new Promise(resolve => { answer = resolve }))
    return {
        succeed: () => act(async () => answer({ data: { user: { id: 'user-1' } as User }, error: null })),
        fail: (message: string) => act(async () => answer({ data: { user: null }, error: { message } as AuthError })),
    }
}

async function fill(container: HTMLElement, password: string, confirm: string) {
    const user = userEvent.setup()
    const [first, second] = container.querySelectorAll('input')
    await user.clear(first)
    await user.type(first, password)
    await user.clear(second)
    await user.type(second, `${confirm}{Enter}`)
}

const isLoader = (el: Element) => el.getAttribute('role') === 'status'

beforeEach(() => {
    vi.clearAllMocks()
    // The auth client has accepted the link: it signs the user in and empties the hash.
    useAuthStore.setState({ user: { id: 'user-1' } as User, session: null, initialized: true })
    vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(async () => {
    vi.restoreAllMocks()
    toast.remove()
    window.history.replaceState(null, '', '/')
    await switchToEnglish()
})

describe('ResetPasswordPage after a good link', () => {
    it('saves the new password, opens the app and says so there', async () => {
        const update = pendingUpdate()
        const { container } = renderPage()

        await fill(container, 'new-secret', 'new-secret')
        expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()
        await update.succeed()

        expect(auth.updateUser).toHaveBeenCalledTimes(1)
        expect(auth.updateUser).toHaveBeenCalledWith({ password: 'new-secret' })
        expect(screen.getByText('dashboard')).toBeInTheDocument()
        expect(screen.getByText('Your new password is saved.')).toBeInTheDocument()
    })

    it('sends nothing while the two passwords differ', async () => {
        const { container } = renderPage()

        await fill(container, 'new-secret', 'other')

        expect(container.querySelector('.msg.error')!.textContent).toBe('Passwords do not match')
        expect(auth.updateUser).not.toHaveBeenCalled()
    })

    it('stays on the page with the server message when the password is refused', async () => {
        const update = pendingUpdate()
        const { container } = renderPage()

        await fill(container, 'short', 'short')
        await update.fail('Password should be at least 6 characters.')

        expect(container.querySelector('.msg.error')!.textContent).toBe('Password should be at least 6 characters.')
        expect(screen.queryByText('dashboard')).toBeNull()
        expect(screen.getByRole('button', { name: /Save password/ })).toBeEnabled()
    })

    it('has two required fields for which the browser suggests a new password', () => {
        const { container } = renderPage()
        const fields = [...container.querySelectorAll('input')]

        expect(fields).toHaveLength(2)
        for (const field of fields) {
            expect(field).toHaveAttribute('type', 'password')
            expect(field).toHaveAttribute('autocomplete', 'new-password')
            expect(field).toBeRequired()
        }
    })

    it('comes from the language files: the page, the button while saving, and the messages it composes', async () => {
        await switchToMarkerLanguage()
        const { container } = renderPage()
        expect(untranslatedText(container)).toEqual([])

        await fill(container, 'new-secret', 'other')
        expect(screen.getByText(marker('signup_error_mismatch'))).toBeInTheDocument()

        const update = pendingUpdate()
        await fill(container, 'new-secret', 'new-secret')
        // The spinner's own label belongs to the shared Loader, not to this page.
        expect(untranslatedText(container, isLoader)).toEqual([])
        expect(screen.getByRole('button', { name: marker('reset_password_submitting') })).toBeDisabled()
        await update.fail('')
        expect(screen.getByText(marker('signup_error_fallback'))).toBeInTheDocument()
    })
})

describe('ResetPasswordPage without a good link', () => {
    function expectNoForm(container: HTMLElement) {
        expect(container.querySelectorAll('input')).toHaveLength(0)
        expect(container.querySelector('.msg.error')!.textContent).toBe(
            'This link has expired or was already used. Get a new one.',
        )
        expect(screen.getByRole('link', { name: 'Get a new one' })).toHaveAttribute('href', '/forgot-password')
    }

    it('offers a new link when nobody is signed in', () => {
        useAuthStore.setState({ user: null, session: null })
        expectNoForm(renderPage().container)
    })

    // Otherwise a dead link for one account would change the password of the
    // account this browser happens to be signed in to.
    it('offers a new link when the link was refused, also while another account is signed in', () => {
        window.history.replaceState(null, '', '/reset-password#error=access_denied&error_code=otp_expired')
        expectNoForm(renderPage().container)
    })

    it('offers a new link when the auth client could not use the link and left its tokens in the address', () => {
        window.history.replaceState(null, '', '/reset-password#access_token=a&refresh_token=b&type=recovery')
        expectNoForm(renderPage().container)
    })

    it('reads from the language files', async () => {
        await switchToMarkerLanguage()
        useAuthStore.setState({ user: null, session: null })
        const { container } = renderPage()
        expect(untranslatedText(container)).toEqual([])
    })
})
