import type { OldThemeName, ThemeName } from '@/helpers/themes'

export interface Settings {
    id: string
    user_id: string
    /** A tab opened before the rows were renamed (2026-12-27) can still hold an old name: read it through toThemeName(). */
    theme: ThemeName | OldThemeName
    ai_enabled: boolean
    language: 'en' | 'sk' | 'ja' | 'zh' | 'ko'
    updated_at: string
    deleted_at?: string | null
}