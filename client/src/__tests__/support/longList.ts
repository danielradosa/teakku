import { fireEvent, screen } from '@testing-library/react'
import i18n from 'i18next'

/** `count` ISO dates, a day apart, newest first: item 1 is the newest. */
export function daysNewestFirst(count: number): string[] {
    return Array.from({ length: count }, (_, i) =>
        new Date(Date.UTC(2026, 10, 30 - i, 9)).toISOString())
}

export const previousButton = () => screen.queryByRole('button', { name: i18n.t('general_page_previous') })
export const nextButton = () => screen.queryByRole('button', { name: i18n.t('general_page_next') })

export function goNext() {
    fireEvent.click(nextButton()!)
}

export function goPrevious() {
    fireEvent.click(previousButton()!)
}
