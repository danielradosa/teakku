import '@/lang'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import DesktopNav from '@/components/layout/DesktopNav'
import DesktopSidebar from '@/components/layout/DesktopSidebar'
import { useSyncStore } from '@/stores/useSyncStore'

vi.mock('@/utils/supa', async () => ({
    default: (await import('@/__tests__/support/fakeSupabase')).fakeSupabase.client,
}))

const PICTOGRAPH = /\p{Extended_Pictographic}/u

describe('navigation without emojis', () => {
    it('has none in the side panel, its phone menu or its sync line', () => {
        useSyncStore.setState({ isSyncing: false, justSynced: true })
        const { container } = render(<MemoryRouter><DesktopSidebar /></MemoryRouter>)
        const more = screen.getByRole('button', { name: 'More' })
        expect(more).toHaveAttribute('aria-expanded', 'false')
        fireEvent.click(more)

        expect(screen.getByRole('button', { name: 'Less' })).toHaveAttribute('aria-expanded', 'true')
        expect(screen.getAllByRole('link', { name: 'Settings' })).toHaveLength(2)
        expect(container.textContent).not.toMatch(PICTOGRAPH)
    })

    it('has none on the top bar buttons; the logo keeps its cup', () => {
        render(<MemoryRouter><DesktopNav /></MemoryRouter>)
        for (const button of screen.getAllByRole('button')) {
            expect(button.textContent).not.toMatch(PICTOGRAPH)
            expect(button.textContent).not.toMatch(/[←→]/)
        }
        expect(screen.getByRole('link', { name: '🍵 Teakku' })).toBeInTheDocument()
    })
})
