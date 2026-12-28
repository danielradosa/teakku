import '@/lang'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { AuthError, User } from '@supabase/supabase-js'
import ForgotPasswordPage from '@/pages/ForgotPasswordPage'
import LoginPage from '@/pages/LoginPage'
import { useAuthStore } from '@/stores/useAuthStore'
import { marker, switchToEnglish, switchToMarkerLanguage, untranslatedText } from '@/__tests__/support/markerLanguage'

const auth = vi.hoisted(() => ({
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signOut: vi.fn(),
    signInWithPassword: vi.fn(),
}))

vi.mock('@/utils/supa', () => ({ default: { auth } }))

function renderPage() {
    return render(
        <MemoryRouter initialEntries={['/login']}>
            <LoginPage />
        </MemoryRouter>
    )
}

/** signInWithPassword answers when the test says. */
function pendingSignIn() {
    let answer!: (result: { data: { user: User | null; session: null }; error: AuthError | null }) => void
    auth.signInWithPassword.mockImplementation(() => new Promise(resolve => { answer = resolve }))
    return {
        succeed: () => act(async () => answer({ data: { user: { id: 'user-1' } as User, session: null }, error: null })),
        fail: (message: string) => act(async () => answer({ data: { user: null, session: null }, error: { message } as AuthError })),
    }
}

const isLoader = (el: Element) => el.getAttribute('role') === 'status'

beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({ user: null, session: null, initialized: true })
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(async () => {
    vi.restoreAllMocks()
    await switchToEnglish()
})

describe('LoginPage fields', () => {
    it('types the e-mail field and lets the browser fill both fields', () => {
        const { container } = renderPage()
        const email = container.querySelector('input:not([type="password"])')!
        const password = container.querySelector('input[type="password"]')!

        expect(email).toHaveAttribute('type', 'email')
        expect(email).toHaveAttribute('autocomplete', 'email')
        expect(password).toHaveAttribute('autocomplete', 'current-password')
        expect(container.querySelectorAll('input')).toHaveLength(2)
    })

    it('still signs in with what was typed, on Enter', async () => {
        const user = userEvent.setup()
        const signIn = pendingSignIn()
        const { container } = renderPage()

        await user.type(container.querySelector('input:not([type="password"])')!, 'tea@example.com')
        await user.type(container.querySelector('input[type="password"]')!, 'secret{Enter}')
        await signIn.succeed()

        expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'tea@example.com', password: 'secret' })
    })
})

describe('LoginPage "Forgot password?"', () => {
    it('opens the page that sends the link, with the e-mail typed so far', async () => {
        const user = userEvent.setup()
        const { container } = render(
            <MemoryRouter initialEntries={['/login']}>
                <Routes>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                </Routes>
            </MemoryRouter>
        )

        await user.type(container.querySelector('input[type="email"]')!, 'tea@example.com')
        await user.click(screen.getByRole('link', { name: 'Forgot password?' }))

        expect(screen.getByRole('heading').textContent).toBe('Forgot your password?')
        expect(container.querySelector('input[type="email"]')).toHaveValue('tea@example.com')
    })
})

describe('LoginPage text', () => {
    it('comes from the language files: the page, the button while signing in, and the messages it composes', async () => {
        const user = userEvent.setup()
        await switchToMarkerLanguage()
        const { container } = renderPage()

        expect(untranslatedText(container)).toEqual([])
        expect(screen.getByRole('link', { name: marker('login_forgot_password') })).toHaveAttribute('href', '/forgot-password')
        expect(screen.getByRole('link', { name: marker('login_no_account') })).toHaveAttribute('href', '/signup')

        let signIn = pendingSignIn()
        await user.type(container.querySelector('input:not([type="password"])')!, 'tea@example.com')
        await user.type(container.querySelector('input[type="password"]')!, 'wrong{Enter}')
        // The spinner's own label belongs to the shared Loader, not to this page.
        expect(untranslatedText(container, isLoader)).toEqual([])
        expect(screen.getByRole('button', { name: marker('login_submitting') })).toBeDisabled()

        // A message the auth server sends is shown as sent; the page's own fallback is translated.
        await signIn.fail('')
        expect(screen.getByText(marker('login_error_fallback'))).toBeInTheDocument()

        signIn = pendingSignIn()
        await user.click(screen.getByRole('button', { name: new RegExp(marker('login_btn')) }))
        await signIn.succeed()
        expect(screen.getByText(marker('login_success'))).toBeInTheDocument()
        expect(untranslatedText(container)).toEqual([])
    })

    it('reads in English exactly as before', async () => {
        const user = userEvent.setup()
        const { container } = renderPage()

        expect(screen.getByRole('heading').textContent).toBe('Hey there, traveller.')
        expect([...container.querySelectorAll('.basic-label')].map(el => el.textContent)).toEqual(['* E-mail:', '* Password:'])
        expect(container.querySelector('input:not([type="password"])')).toHaveAttribute('placeholder', 'e.g. joshie@site.com')
        expect(container.querySelector('input[type="password"]')).toHaveAttribute('placeholder', '**************')
        expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password')
        expect(screen.getByRole('button').textContent).toBe('Log in →')
        expect(container.querySelector('.new-account')!.textContent).toBe('No account yet? Create one.')
        expect(screen.getByRole('link', { name: 'Create one' })).toHaveAttribute('href', '/signup')

        let signIn = pendingSignIn()
        await user.type(container.querySelector('input:not([type="password"])')!, 'tea@example.com')
        await user.type(container.querySelector('input[type="password"]')!, 'wrong{Enter}')
        expect(screen.getByRole('button', { name: 'Logging in...' })).toBeDisabled()
        await signIn.fail('')
        expect(container.querySelector('.msg.error')!.textContent).toBe('Invalid e-mail or password')

        signIn = pendingSignIn()
        await user.click(screen.getByRole('button', { name: 'Log in →' }))
        await signIn.fail('Email not confirmed')
        expect(container.querySelector('.msg.error')!.textContent).toBe('Email not confirmed')

        signIn = pendingSignIn()
        await user.click(screen.getByRole('button', { name: 'Log in →' }))
        await signIn.succeed()
        expect(container.querySelector('.msg.success')!.textContent).toBe('Welcome back! Redirecting...')
    })
})
