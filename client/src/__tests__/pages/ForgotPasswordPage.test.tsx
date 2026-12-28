import '@/lang'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { AuthError } from '@supabase/supabase-js'
import ForgotPasswordPage from '@/pages/ForgotPasswordPage'
import { marker, switchToEnglish, switchToMarkerLanguage, untranslatedText } from '@/__tests__/support/markerLanguage'

const auth = vi.hoisted(() => ({
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signOut: vi.fn(),
    resetPasswordForEmail: vi.fn(),
}))

vi.mock('@/utils/supa', () => ({ default: { auth } }))

function renderPage() {
    return render(
        <MemoryRouter initialEntries={['/forgot-password']}>
            <ForgotPasswordPage />
        </MemoryRouter>
    )
}

/** resetPasswordForEmail answers when the test says. */
function pendingRequest() {
    let answer!: (result: { data: object | null; error: AuthError | null }) => void
    auth.resetPasswordForEmail.mockImplementation(() => new Promise(resolve => { answer = resolve }))
    return {
        succeed: () => act(async () => answer({ data: {}, error: null })),
        fail: (message: string) => act(async () => answer({ data: null, error: { message } as AuthError })),
    }
}

const isLoader = (el: Element) => el.getAttribute('role') === 'status'

beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(async () => {
    vi.restoreAllMocks()
    await switchToEnglish()
})

describe('ForgotPasswordPage', () => {
    it('asks, on Enter, for a link that comes back to the new-password page of this same address', async () => {
        const user = userEvent.setup()
        const request = pendingRequest()
        const { container } = renderPage()

        await user.type(container.querySelector('input')!, 'tea@example.com{Enter}')
        await request.succeed()

        expect(auth.resetPasswordForEmail).toHaveBeenCalledTimes(1)
        expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('tea@example.com', {
            redirectTo: `${window.location.origin}/reset-password`,
        })
    })

    it('has one required e-mail field the browser can fill', () => {
        const { container } = renderPage()
        const fields = container.querySelectorAll('input')

        expect(fields).toHaveLength(1)
        expect(fields[0]).toHaveAttribute('type', 'email')
        expect(fields[0]).toHaveAttribute('autocomplete', 'email')
        expect(fields[0]).toBeRequired()
    })

    it('comes from the language files: the page, the button while sending, and the messages it composes', async () => {
        const user = userEvent.setup()
        await switchToMarkerLanguage()
        const { container } = renderPage()

        expect(untranslatedText(container)).toEqual([])
        expect(screen.getByRole('link', { name: marker('forgot_password_back') })).toHaveAttribute('href', '/login')

        let request = pendingRequest()
        await user.type(container.querySelector('input')!, 'tea@example.com{Enter}')
        // The spinner's own label belongs to the shared Loader, not to this page.
        expect(untranslatedText(container, isLoader)).toEqual([])
        expect(screen.getByRole('button', { name: marker('forgot_password_submitting') })).toBeDisabled()

        // A message the auth server sends is shown as sent; the page's own fallback is translated.
        await request.fail('')
        expect(screen.getByText(marker('signup_error_fallback'))).toBeInTheDocument()

        request = pendingRequest()
        await user.click(screen.getByRole('button', { name: new RegExp(marker('forgot_password_btn')) }))
        await request.succeed()
        expect(screen.getByText(marker('forgot_password_success'))).toBeInTheDocument()
        expect(untranslatedText(container)).toEqual([])
    })

    it('shows the server message on a failure, and replaces it once the link is sent, without saying whether the account exists', async () => {
        const user = userEvent.setup()
        const { container } = renderPage()

        let request = pendingRequest()
        await user.type(container.querySelector('input')!, 'tea@example.com{Enter}')
        await request.fail('email rate limit exceeded')
        expect(container.querySelector('.msg.error')!.textContent).toBe('email rate limit exceeded')

        request = pendingRequest()
        await user.click(screen.getByRole('button', { name: /Send the link/ }))
        await request.succeed()
        expect(container.querySelector('.msg.error')).toBeNull()
        expect(container.querySelector('.msg.success')!.textContent).toBe(
            'If this e-mail has an account, the link is on its way. Look in spam too.',
        )
    })
})
