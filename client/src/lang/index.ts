import i18n from "i18next"
import { initReactI18next } from "react-i18next"
import { LANGUAGE_KEY } from "@/helpers/storageKeys"

import en from "./en.json"
import sk from "./sk.json"
import ja from "./ja.json"
import zh from "./zh.json"
import ko from "./ko.json"

const resources = {
    en: { translation: en },
    sk: { translation: sk },
    ja: { translation: ja },
    zh: { translation: zh },
    ko: { translation: ko }
}

// The language of the settings last loaded on this device (AppInitializer
// caches it, like the theme), so a cold load starts in it before the settings
// arrive. Anything else stored there is ignored.
function cachedLanguage(): string | undefined {
    try {
        const cached = localStorage.getItem(LANGUAGE_KEY)
        return cached !== null && Object.hasOwn(resources, cached) ? cached : undefined
    } catch {
        return undefined
    }
}

i18n
    .use(initReactI18next)
    .init({
        resources,
        lng: cachedLanguage(),
        fallbackLng: "en",
        interpolation: { escapeValue: false },
        // i18next's advert in every visitor's console.
        showSupportNotice: false,
    })

export default i18n
