import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_THEME, THEMES, toThemeName, type ThemeName } from '@/helpers/themes'

const PUBLIC = resolve(dirname(fileURLToPath(import.meta.url)), '../../../public')

it.each([
    ['Teanote Default', 'Teakku Sencha'],
    ['Teanote Cozy', 'Teakku Hojicha'],
    ['Teanote Night', 'Teakku Gyokuro'],
    ['Teanote Sakura', 'Teakku Sakura'],
])('the old name %s stands for %s', (old, now) => {
    expect(toThemeName(old)).toBe(now)
})

it('leaves a current name alone', () => {
    for (const name of Object.keys(THEMES)) expect(toThemeName(name)).toBe(name)
})

it.each([null, undefined, '', 'teanote-default', 'toString'])('reads %s as the default theme', stored => {
    expect(toThemeName(stored)).toBe(DEFAULT_THEME)
})

it.each(Object.keys(THEMES) as ThemeName[])('%s has its CSS file', name => {
    expect(existsSync(resolve(PUBLIC, '.' + THEMES[name].file))).toBe(true)
})
