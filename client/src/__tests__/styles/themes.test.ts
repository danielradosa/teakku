import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const THEMES = resolve(dirname(fileURLToPath(import.meta.url)), '../../../public/themes')

type Colour = [number, number, number, number]

function parse(value: string): Colour {
    const hex = /^#([0-9a-f]{3,8})$/i.exec(value)?.[1]
    if (hex) {
        const full = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex
        const [r, g, b, a = 255] = full.match(/../g)!.map(pair => parseInt(pair, 16))
        return [r, g, b, a / 255]
    }
    const [r, g, b, a = 1] = value.match(/[\d.]+/g)!.map(Number)
    return [r, g, b, a]
}

function over([r, g, b, a]: Colour, below: Colour): Colour {
    const mix = (top: number, bottom: number) => top * a + bottom * (1 - a)
    return [mix(r, below[0]), mix(g, below[1]), mix(b, below[2]), 1]
}

function luminance([r, g, b]: Colour): number {
    const [R, G, B] = [r, g, b].map(c => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * R + 0.7152 * G + 0.0722 * B
}

function contrast(text: Colour, background: Colour): number {
    const [light, dark] = [luminance(over(text, background)), luminance(background)].sort((a, b) => b - a)
    return (light + 0.05) / (dark + 0.05)
}

function theme(name: string) {
    const css = readFileSync(resolve(THEMES, `${name}.css`), 'utf8')
    const values = Object.fromEntries([...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]))
    const colour = (key: string): Colour => {
        const value = values[key]
        if (!value) throw new Error(`${name}.css has no ${key}`)
        const reference = /^var\((--[\w-]+)\)$/.exec(value)?.[1]
        return reference ? colour(reference) : parse(value)
    }
    return colour
}

it('the contrast formula gives 21 for black on white', () => {
    expect(contrast(parse('#000'), parse('#fff'))).toBeCloseTo(21, 5)
})

describe.each(['default', 'cozy', 'night', 'sakura'])('%s theme', name => {
    it('has readable text in the navigation and the form messages (4.5 to 1)', () => {
        const colour = theme(name)
        const header = colour('--brand-primary')
        const sidebar = colour('--brand-secondary')
        const pairs: Record<string, number> = {
            'logo and current page': contrast(colour('--nav-text-color'), header),
            'top bar button': contrast(colour('--nav-button-color'), over(colour('--nav-button-bg'), header)),
            'side panel link': contrast(colour('--nav-link-color'), over(colour('--brand-primary-light'), sidebar)),
            'sync line': contrast(colour('--nav-status-color'), sidebar),
            'form message': contrast(colour('--error-text-color'), colour('--surface-color')),
        }
        const tooPale = Object.entries(pairs).filter(([, ratio]) => ratio < 4.5)
        expect(tooPale).toEqual([])
    })
})
