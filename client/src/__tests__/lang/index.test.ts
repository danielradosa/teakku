// lang/index.ts starts i18next when it loads, so each test loads a fresh copy
// after preparing localStorage: what a cold page load does.
async function loadI18n() {
    vi.resetModules()
    return (await import('@/lang')).default
}

describe('the language at start', () => {
    beforeEach(() => {
        localStorage.clear()
    })

    afterAll(async () => {
        localStorage.clear()
        await loadI18n()
    })

    it('is the cached language, before any settings load', async () => {
        localStorage.setItem('language', 'sk')

        const i18n = await loadI18n()

        expect(i18n.language).toBe('sk')
        expect(i18n.t('sidebar_link_teas')).toBe('Čaje')
    })

    it('is each of the five languages when it is the one cached', async () => {
        for (const language of ['en', 'sk', 'ja', 'zh', 'ko']) {
            localStorage.setItem('language', language)
            expect((await loadI18n()).language).toBe(language)
        }
    })

    it('ignores a cached value that is not one of the five languages', async () => {
        for (const cached of ['de', 'SK', '"sk"', '']) {
            localStorage.setItem('language', cached)
            expect((await loadI18n()).language).toBe('en')
        }
    })

    it('is English with nothing cached', async () => {
        expect((await loadI18n()).language).toBe('en')
    })
})
