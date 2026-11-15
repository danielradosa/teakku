import '@/lang'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { AuthError } from '@supabase/supabase-js'
import SignupPage from '@/pages/SignupPage'
import { useAuthStore } from '@/stores/useAuthStore'
import { marker, switchToEnglish, switchToMarkerLanguage, untranslatedText } from '@/__tests__/support/markerLanguage'

const auth = vi.hoisted(() => ({
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signOut: vi.fn(),
    signUp: vi.fn(),
}))

vi.mock('@/utils/supa', () => ({ default: { auth } }))

function renderPage() {
    return render(
        <MemoryRouter initialEntries={['/signup']}>
            <SignupPage />
        </MemoryRouter>
    )
}

/** signUp answers when the test says. */
function pendingSignUp() {
    let answer!: (result: { data: object; error: AuthError | null }) => void
    auth.signUp.mockImplementation(() => new Promise(resolve => { answer = resolve }))
    return {
        succeed: () => act(async () => answer({ data: {}, error: null })),
        fail: (message: string) => act(async () => answer({ data: {}, error: { message } as AuthError })),
    }
}

function inputs(container: HTMLElement) {
    const [firstName, lastName, email, password, confirm, terms, privacy] = [...container.querySelectorAll('input')]
    return { firstName, lastName, email, password, confirm, terms, privacy }
}

/** Fills the form; the submit itself goes through the form's submit event, as Enter or the button sends it. */
async function fill(container: HTMLElement, { confirm = 'secret', agree = true } = {}) {
    const user = userEvent.setup()
    const f = inputs(container)
    await user.type(f.firstName, 'Lin')
    await user.type(f.lastName, 'Wu')
    await user.type(f.email, 'lin@example.com')
    await user.type(f.password, 'secret')
    await user.type(f.confirm, confirm)
    if (agree) {
        await user.click(f.terms)
        await user.click(f.privacy)
    }
}

const submit = (container: HTMLElement) => act(async () => { fireEvent.submit(container.querySelector('form')!) })

const isLoader = (el: Element) => el.getAttribute('role') === 'status'

beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({ user: null, session: null, initialized: true })
})

afterEach(async () => {
    vi.restoreAllMocks()
    await switchToEnglish()
})

describe('SignupPage fields', () => {
    it('lets the browser fill the e-mail and suggest a new password in both password fields', () => {
        const { container } = renderPage()
        const f = inputs(container)

        expect(f.email).toHaveAttribute('type', 'email')
        expect(f.email).toHaveAttribute('autocomplete', 'email')
        expect(f.password).toHaveAttribute('type', 'password')
        expect(f.password).toHaveAttribute('autocomplete', 'new-password')
        expect(f.confirm).toHaveAttribute('type', 'password')
        expect(f.confirm).toHaveAttribute('autocomplete', 'new-password')
        expect(container.querySelectorAll('input')).toHaveLength(7)
    })

    it('still signs up with what was typed', async () => {
        const signUp = pendingSignUp()
        const { container } = renderPage()

        await fill(container)
        await submit(container)
        await signUp.succeed()

        expect(auth.signUp).toHaveBeenCalledWith({ email: 'lin@example.com', password: 'secret' })
    })
})

describe('SignupPage text', () => {
    it('comes from the language files: the page, the button while signing up, and the messages it composes', async () => {
        await switchToMarkerLanguage()
        const { container } = renderPage()

        expect(untranslatedText(container)).toEqual([])
        expect(screen.getByRole('link', { name: marker('signup_agree_terms') })).toHaveAttribute('href', 'https://docs.teanote.xyz/terms')
        expect(screen.getByRole('link', { name: marker('signup_agree_privacy') })).toHaveAttribute('href', 'https://docs.teanote.xyz/privacy')
        expect(screen.getByRole('link', { name: marker('signup_have_account') })).toHaveAttribute('href', '/login')

        await submit(container)
        expect(screen.getByText(marker('signup_error_required'))).toBeInTheDocument()

        await fill(container, { confirm: 'other', agree: false })
        await submit(container)
        expect(screen.getByText(marker('signup_error_mismatch'))).toBeInTheDocument()

        fireEvent.change(inputs(container).confirm, { target: { value: 'secret' } })
        await submit(container)
        expect(screen.getByText(marker('signup_error_agree'))).toBeInTheDocument()

        await userEvent.click(inputs(container).terms)
        await userEvent.click(inputs(container).privacy)
        let signUp = pendingSignUp()
        await submit(container)
        // The spinner's own label belongs to the shared Loader, not to this page.
        expect(untranslatedText(container, isLoader)).toEqual([])
        expect(screen.getByRole('button', { name: marker('signup_submitting') })).toBeDisabled()
        // A message the auth server sends is shown as sent; the page's own fallback is translated.
        await signUp.fail('')
        expect(screen.getByText(marker('signup_error_fallback'))).toBeInTheDocument()

        signUp = pendingSignUp()
        await submit(container)
        await signUp.succeed()
        expect(screen.getByText(marker('signup_success'))).toBeInTheDocument()
        expect(untranslatedText(container)).toEqual([])
    })

    it('reads in English exactly as before', async () => {
        const { container } = renderPage()
        const f = inputs(container)

        expect(screen.getByRole('heading').textContent).toBe('Sign up for Teanote')
        expect([...container.querySelectorAll('.basic-label')].map(el => el.textContent)).toEqual([
            '* First Name:', '* Last Name:', '* E-mail:', '* Password:', '* Confirm Password:',
        ])
        expect([f.firstName, f.lastName, f.email, f.password, f.confirm].map(el => el.getAttribute('placeholder'))).toEqual([
            'e.g. John', 'e.g. Doe', 'e.g. john@site.com', '***********', '***********',
        ])
        expect([...container.querySelectorAll('.checkbox-label')].map(el => el.textContent)).toEqual([
            'I agree to the Terms of Use', 'I agree to the Privacy Policy',
        ])
        expect(screen.getByRole('link', { name: 'Terms of Use' })).toHaveAttribute('href', 'https://docs.teanote.xyz/terms')
        expect(screen.getByRole('link', { name: 'Terms of Use' })).toHaveAttribute('target', '_blank')
        expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', 'https://docs.teanote.xyz/privacy')
        expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('target', '_blank')
        expect(screen.getByRole('button').textContent).toBe('Create your account →')
        expect(container.querySelector('.existing-account')!.textContent).toBe('Already have an account? Log in.')
        expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')

        const message = () => container.querySelector('.msg')!.textContent

        await submit(container)
        expect(message()).toBe('Please fill in all required fields')

        await fill(container, { confirm: 'other', agree: false })
        await submit(container)
        expect(message()).toBe('Passwords do not match')

        fireEvent.change(f.confirm, { target: { value: 'secret' } })
        await submit(container)
        expect(message()).toBe('You must agree to the Terms of Use and Privacy Policy')

        await userEvent.click(f.terms)
        await userEvent.click(f.privacy)
        let signUp = pendingSignUp()
        await submit(container)
        expect(screen.getByRole('button', { name: 'Creating account...' })).toBeDisabled()
        await signUp.fail('')
        expect(message()).toBe('Something went wrong.')

        signUp = pendingSignUp()
        await submit(container)
        await signUp.fail('User already registered')
        expect(message()).toBe('User already registered')

        signUp = pendingSignUp()
        await submit(container)
        await signUp.succeed()
        expect(message()).toBe('Check your email for account verification.')
    })
})
