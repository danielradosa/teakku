import type { OldThemeName, ThemeName } from '@/helpers/themes'

export interface Settings {
    id: string
    user_id: string
    /** A row not saved since the themes were renamed holds the old name: read it through toThemeName(). */
    theme: ThemeName | OldThemeName
    ai_enabled: boolean
    language: 'en' | 'sk' | 'ja' | 'zh' | 'ko'
    updated_at: string
    deleted_at?: string | null
}