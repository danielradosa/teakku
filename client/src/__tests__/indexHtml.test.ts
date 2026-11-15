import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// client/index.html is the page every link preview of the app reads. Its
// social image is the marketing site's default one (site/public/img/og-home-2026.jpg).
const html = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../index.html'), 'utf8')
const head = new DOMParser().parseFromString(html, 'text/html').head

function meta(selector: string): string | null {
    return head.querySelector(selector)?.getAttribute('content') ?? null
}

describe('index.html: the link-preview image', () => {
    it('points og:image and twitter:image at the picture the marketing site serves', () => {
        expect(meta('meta[property="og:image"]')).toBe('https://teanote.xyz/img/og-home-2026.jpg')
        expect(meta('meta[name="twitter:image"]')).toBe('https://teanote.xyz/img/og-home-2026.jpg')
    })
})
