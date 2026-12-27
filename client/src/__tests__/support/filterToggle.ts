import { screen, within, type RenderResult } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// The Teas, Journal and Brews filter panels open and close from a button in
// their heading, driven by the pages' own hook (useToggleFilters): on a phone
// it toggles the panel; on a wider screen the panel always shows. Each test
// file renders its panel with that hook (`renderPanel`).

function renderAtWidth(width: number, renderPanel: () => RenderResult) {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
    const view = renderPanel()
    const heading = screen.getByRole('heading', { level: 2 })
    const button = within(heading).getByRole('button')
    const isOpen = () => view.container.querySelector('.filter-wrap')!.classList.contains('visible')
    return { heading, button, isOpen }
}

export function describeFilterToggle(name: string, title: RegExp, renderPanel: () => RenderResult) {
    describe(`${name}: the button in the heading`, () => {
        afterEach(() => {
            Reflect.deleteProperty(window, 'innerWidth')
        })

        it('on a phone, is reached with Tab and toggles the panel with Enter, Space and a click, aria-expanded telling the state', async () => {
            const user = userEvent.setup()
            const { heading, button, isOpen } = renderAtWidth(500, renderPanel)

            expect(button).toHaveAccessibleName(title)
            expect(heading.textContent).toBe(button.textContent)
            expect(button).toHaveAttribute('type', 'button')
            expect([button.getAttribute('aria-expanded'), isOpen()]).toEqual(['false', false])
            expect(button.textContent).toContain('+ show filters')

            await user.tab()
            expect(button).toHaveFocus()

            await user.keyboard('{Enter}')
            expect([button.getAttribute('aria-expanded'), isOpen()]).toEqual(['true', true])
            expect(button.textContent).toContain('– hide filters')

            await user.keyboard(' ')
            expect([button.getAttribute('aria-expanded'), isOpen()]).toEqual(['false', false])

            await user.click(button)
            expect([button.getAttribute('aria-expanded'), isOpen()]).toEqual(['true', true])
        })

        it('on a wider screen, shows the panel open and keeps it open, as before', async () => {
            const user = userEvent.setup()
            const { button, isOpen } = renderAtWidth(1200, renderPanel)

            expect([button.getAttribute('aria-expanded'), isOpen()]).toEqual(['true', true])
            await user.click(button)
            expect([button.getAttribute('aria-expanded'), isOpen()]).toEqual(['true', true])
        })
    })
}
