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

// The item rows of the lists: 55% of the light brand colour on the card (styles/index.css).
const at = ([r, g, b]: Colour, alpha: number): Colour => [r, g, b, alpha]

const NAMES = ['sencha', 'hojicha', 'gyokuro', 'sakura']

const tokens = (name: string) =>
    [...readFileSync(resolve(THEMES, `${name}.css`), 'utf8').matchAll(/(--[\w-]+):/g)].map(m => m[1]).sort()

it.each(NAMES)('%s sets the same properties as the default theme', name => {
    expect(tokens(name)).toEqual(tokens('sencha'))
})

describe.each(NAMES)('%s theme', name => {
    const colour = theme(name)
    const tooPale = (pairs: Record<string, number>, least = 4.5) => Object.entries(pairs).filter(([, ratio]) => ratio < least)

    it('has readable text in the navigation (4.5 to 1)', () => {
        const header = colour('--brand-primary')
        const sidebar = colour('--brand-secondary')
        expect(tooPale({
            'logo and current page': contrast(colour('--nav-text-color'), header),
            'top bar button': contrast(colour('--nav-button-color'), over(colour('--nav-button-bg'), header)),
            'side panel link': contrast(colour('--nav-link-color'), over(colour('--nav-link-bg'), sidebar)),
            'sync line': contrast(colour('--nav-status-color'), sidebar),
        })).toEqual([])
    })

    it('has readable text on every button (4.5 to 1)', () => {
        const buttons = ['--brand-secondary-light', '--success-color', '--danger-color', '--info-color', '--dark-color']
        expect(tooPale(Object.fromEntries(buttons.map(b => [b, contrast(colour('--btn-color'), colour(b))])))).toEqual([])
    })

    it('has readable body text, small text and messages on the page, the cards and the list rows (4.5 to 1)', () => {
        const card = colour('--surface-color')
        const backgrounds = { page: colour('--bg-color'), card, row: over(at(colour('--brand-primary-light'), 0.55), card), 'row under the pointer': colour('--brand-primary-light') }
        const texts = ['--text-color', '--muted-color', '--error-text-color', '--success-text-color']
        expect(tooPale(Object.fromEntries(texts.flatMap(text =>
            Object.entries(backgrounds).map(([where, background]) => [`${text} on the ${where}`, contrast(colour(text), background)]),
        )))).toEqual([])
        expect(contrast(colour('--placeholder-color'), colour('--bg-color'))).toBeGreaterThanOrEqual(4.5)
    })

    it('has readable text on the sign-in pages, which fade from the header colour to the card colour (4.5 to 1)', () => {
        const header = colour('--brand-primary')
        const middle = over(at(header, 0.5), colour('--surface-color'))
        expect(tooPale({
            text: contrast(colour('--text-color'), header),
            error: contrast(colour('--error-text-color'), middle),
            success: contrast(colour('--success-text-color'), middle),
        })).toEqual([])
    })

    it('draws the edge of a form field clearly (3 to 1)', () => {
        expect(contrast(colour('--border-color'), colour('--bg-color'))).toBeGreaterThanOrEqual(3)
    })
})
