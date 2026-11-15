import { screen } from '@testing-library/react'

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn() }))
vi.mock('@/utils/supa', () => ({ default: { auth } }))

// The login page's chunk cannot be fetched (a deploy replaced it, or the
// network dropped): its lazy import rejects.
vi.mock('@/pages/LoginPage', () => {
    throw new Error('Failed to fetch dynamically imported module')
})

describe('main.tsx', () => {
    it('shows a message and a reload button in place of a public page whose chunk fails to load', async () => {
        auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
        auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        const root = document.createElement('div')
        root.id = 'root'
        document.body.append(root)

        // Signed out at /, so the app sends the user to /login.
        await import('@/main')

        expect(await screen.findByText('This page could not be shown.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
        expect(window.location.pathname).toBe('/login')
        expect(logged).toHaveBeenCalledWith('❌ Page failed to render:', expect.anything(), expect.any(String))
    })
})
