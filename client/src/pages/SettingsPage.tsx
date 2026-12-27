import { useEffect } from 'react'
import { useAuthStore } from '@/stores/useAuthStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { t } from 'i18next'
import { exportTeakkuDataAsJson } from '@/helpers/export'
import type { Settings } from '@/types/Settings'

function SettingsPage() {
    // The store swaps in a new user object on every auth event (token refresh
    // included); the settings are loaded again only for another account. When
    // this is the first page, SyncOnReconnect's first sync is loading them at
    // the same moment, and loadSettings shares that request.
    const userId = useAuthStore((s) => s.user?.id)
    const { settings, toggleAI, setTheme, setLanguage, loadSettings } = useSettingsStore()

    useEffect(() => {
        if (userId) loadSettings()
    }, [userId, loadSettings])

    return (
        <section className="page-wrap settings-page">
            <header className="page-header">
                <h1>{t('settings_title')}</h1>
                <p className="subtitle">{t('settings_subtitle')} 🍵</p>
            </header>

            <div className="settings-content">
                <section className="quick-actions">
                    <h2>{t('settings_preferences')}</h2>
                    <div className="quick-action-btns settings-form">
                        <label>
                            <span className="basic-label">{t('settings_ai_label')}:</span>
                            <button onClick={toggleAI} className='btn btn-dark' style={{ width: '100%' }}>
                                {settings?.ai_enabled ? `${t('settings_ai_on')} ✨` : `${t('settings_ai_off')} 🙅🏻‍♂️`}
                            </button>
                        </label>

                        <label>
                            <span className="basic-label"><span className="req">* </span>{t('settings_theme_label')}:</span>
                            <div className="select-wrap">
                                <select
                                    value={settings?.theme || 'Teanote Default'}
                                    onChange={e => setTheme(e.target.value as Settings['theme'])}
                                >
                                    <option value="Teanote Default">{t('settings_theme_default')}</option>
                                    <option value="Teanote Cozy">{t('settings_theme_cozy')}</option>
                                    <option value="Teanote Night">{t('settings_theme_night')}</option>
                                    <option value="Teanote Sakura">{t('settings_theme_sakura')}</option>
                                </select>
                                <span className="arr-down"></span>
                            </div>
                        </label>

                        <label>
                            <span className="basic-label"><span className="req">* </span>{t('settings_lang_label')}:</span>
                            <div className="select-wrap">
                                <select
                                    value={settings?.language || 'en'}
                                    onChange={e => setLanguage(e.target.value as Settings['language'])}
                                >
                                    <option value="en">English</option>
                                    <option value="sk">Slovenčina</option>
                                    <option value="ja">日本語</option>
                                    <option value="zh">中文</option>
                                    <option value="ko">한국어</option>
                                </select>
                                <span className="arr-down"></span>
                            </div>
                        </label>
                    </div>
                </section>

                <section className="quick-actions">
                    <h2>{t('settings_data_title')}</h2>
                    <div className="quick-action-btns settings-form">
                        <label>
                            <span className="basic-label">{t('settings_export_label')}</span>
                            <button
                                onClick={() => exportTeakkuDataAsJson()}
                                className="btn btn-dark"
                                style={{ width: '100%' }}
                            >
                                {t('settings_export_btn')}
                            </button>
                        </label>
                        <p className="subtitle" style={{ marginTop: 10 }}>
                            {t('settings_export_help')}
                        </p>
                    </div>
                </section>
            </div>
        </section>
    )
}

export default SettingsPage
