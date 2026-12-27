// The app's themes, by the name stored in settings.theme (the database accepts
// only these and the old names, settings_theme_check). Each is one tea.
export const THEMES = {
    'Teakku Sencha': { file: '/themes/sencha.css', label: 'settings_theme_sencha' },
    'Teakku Hojicha': { file: '/themes/hojicha.css', label: 'settings_theme_hojicha' },
    'Teakku Gyokuro': { file: '/themes/gyokuro.css', label: 'settings_theme_gyokuro' },
    'Teakku Sakura': { file: '/themes/sakura.css', label: 'settings_theme_sakura' },
} as const

export type ThemeName = keyof typeof THEMES

export const DEFAULT_THEME: ThemeName = 'Teakku Sencha'

// What the themes were called until 2026-12-27: rows and devices still hold these.
const OLD_NAMES = {
    'Teanote Default': 'Teakku Sencha',
    'Teanote Cozy': 'Teakku Hojicha',
    'Teanote Night': 'Teakku Gyokuro',
    'Teanote Sakura': 'Teakku Sakura',
} as const satisfies Record<string, ThemeName>

export type OldThemeName = keyof typeof OLD_NAMES

/** The theme a stored name stands for, old names included; the default for anything else. */
export function toThemeName(stored: string | null | undefined): ThemeName {
    if (!stored) return DEFAULT_THEME
    if (Object.hasOwn(THEMES, stored)) return stored as ThemeName
    if (Object.hasOwn(OLD_NAMES, stored)) return OLD_NAMES[stored as OldThemeName]
    return DEFAULT_THEME
}
