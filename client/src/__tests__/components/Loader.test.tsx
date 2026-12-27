import '@/lang'
import { render, screen } from '@testing-library/react'
import Loader from '@/components/Loader'
import { marker, switchToEnglish, switchToMarkerLanguage } from '@/__tests__/support/markerLanguage'

afterEach(async () => {
    await switchToEnglish()
})

describe('Loader', () => {
    it('is announced with a name from the language files', async () => {
        const { unmount } = render(<Loader />)
        expect(screen.getByRole('status')).toHaveAccessibleName('Loading')
        unmount()

        await switchToMarkerLanguage()
        render(<Loader />)
        expect(screen.getByRole('status')).toHaveAccessibleName(marker('general_loading'))
    })
})
