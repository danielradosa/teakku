import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// The real app (main.tsx) with the real auth client. Only its server is made up.
const server = { fetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>() }

const GOOD_LINK = '/reset-password#access_token=link-token&expires_in=3600&refresh_token=r&token_type=bearer&type=recovery'

const json = (body: object, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function openApp(address: string) {
    window.history.replaceState(null, '', address)
    document.body.innerHTML = '<div id="root"></div>'
    vi.resetModules()
    // The client reads the link from the address once, when it is created, and a
    // mocked module outlives resetModules(): register it again for a new client.
    vi.doMock('@/utils/supa', async () => {
        const { createClient } = await import('@supabase/supabase-js')
        return {
            default: createClient('https://abcdefghijklmnopqrst.supabase.co', 'anon-key', {
                global: { fetch: (url, init) => server.fetch(String(url), init) },
            }),
        }
    })
    await import('@/main')
}

/** A session this browser already holds before the app opens. */
function signIn(id: string) {
    const expires_at = Math.floor(Date.now() / 1000) + 3600
    localStorage.setItem('sb-abcdefghijklmnopqrst-auth-token', JSON.stringify({
        access_token: 'other', refresh_token: 'o', token_type: 'bearer', expires_in: 3600, expires_at, user: { id },
    }))
}

beforeEach(() => {
    localStorage.clear()
    server.fetch.mockReset()
    server.fetch.mockResolvedValue(json({ id: 'user-1', aud: 'authenticated', email: 'tea@example.com' }))
})

describe('the password pages in the app', () => {
    it('/forgot-password opens for a signed-out user and asks the server for a link back to /reset-password', async () => {
        await openApp('/forgot-password')
        await userEvent.type(await screen.findByLabelText(/E-mail/), 'tea@example.com{Enter}')

        await waitFor(() => expect(server.fetch).toHaveBeenCalledTimes(1))
        const [address, init] = server.fetch.mock.calls[0]
        const url = new URL(address)
        expect(url.pathname).toBe('/auth/v1/recover')
        expect(url.searchParams.get('redirect_to')).toBe(`${window.location.origin}/reset-password`)
        expect(JSON.parse(String(init!.body))).toMatchObject({ email: 'tea@example.com' })
    })

    // The link signs its user in, so a page only for signed-out users would
    // send them on to the dashboard before they set a password.
    it('the link in the e-mail opens the form, which saves the password of the account the link is for', async () => {
        await openApp(GOOD_LINK)
        await userEvent.type(await screen.findByLabelText(/New password/), 'new-secret')

        server.fetch.mockReturnValue(new Promise(() => {}))
        await userEvent.type(screen.getByLabelText(/Confirm Password/), 'new-secret{Enter}')

        await waitFor(() => expect(server.fetch.mock.lastCall![1]!.method).toBe('PUT'))
        const [address, init] = server.fetch.mock.lastCall!
        expect(new URL(address).pathname).toBe('/auth/v1/user')
        expect(new Headers(init!.headers).get('Authorization')).toBe('Bearer link-token')
        expect(JSON.parse(String(init!.body))).toMatchObject({ password: 'new-secret' })
    })

    it('/reset-password without a link shows no form to a user who is signed in here', async () => {
        signIn('other-user')
        await openApp('/reset-password')
        expect(await screen.findByText(/This link has expired or was already used/)).toBeInTheDocument()
        expect(screen.queryByLabelText(/New password/)).toBeNull()
    })

    it.each([
        ['the server refused', '/reset-password#error=access_denied&error_code=otp_expired&error_description=expired', 0],
        ['whose tokens the server does not know', GOOD_LINK, 1],
    ])('a link %s explains itself, also while another account is signed in here', async (_, address, serverCalls) => {
        signIn('other-user')
        server.fetch.mockResolvedValue(json({ code: 'bad_jwt', message: 'invalid JWT' }, 403))

        await openApp(address)

        expect(await screen.findByText(/This link has expired or was already used/)).toBeInTheDocument()
        expect(server.fetch).toHaveBeenCalledTimes(serverCalls)
        expect(screen.queryByLabelText(/New password/)).toBeNull()
    })
})
