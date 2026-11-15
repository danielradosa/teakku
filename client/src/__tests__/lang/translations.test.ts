import en from '@/lang/en.json'
import sk from '@/lang/sk.json'
import ja from '@/lang/ja.json'
import zh from '@/lang/zh.json'
import ko from '@/lang/ko.json'

// The five language files are flat maps from key to string. i18next falls back
// to English for a key a file lacks, and shows nothing for an empty value, so
// the files must hold the same keys, every value must have text, and every
// language must use the same {{placeholders}} for a key. A sentence with a
// link in it (<Trans>) marks the link text with tags such as <a>…</a>; a
// language whose tags differ loses the link, so the tags must match too.

type LanguageFile = Record<string, unknown>

const FILES: Record<string, LanguageFile> = {
    'en.json': en,
    'sk.json': sk,
    'ja.json': ja,
    'zh.json': zh,
    'ko.json': ko,
}

function placeholders(value: string): string {
    return [...value.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)].map(match => `{{${match[1]}}}`).sort().join(' ')
}

function tags(value: string): string {
    return [...value.matchAll(/<\/?[^<>]*>/g)].map(match => match[0]).join(' ')
}

/** Every way the files are out of step, one line each, naming the file and the key. */
function languageFileProblems(files: Record<string, LanguageFile>): string[] {
    const problems: string[] = []
    const keys = new Set(Object.values(files).flatMap(file => Object.keys(file)))

    for (const key of [...keys].sort()) {
        let reference: { file: string; placeholders: string; tags: string } | null = null
        for (const [file, data] of Object.entries(files)) {
            if (!Object.hasOwn(data, key)) {
                problems.push(`${file}: missing key "${key}"`)
                continue
            }
            const value = data[key]
            if (typeof value !== 'string') {
                problems.push(`${file}: "${key}" is not a string`)
                continue
            }
            if (value.trim() === '') problems.push(`${file}: "${key}" is empty`)

            const used = placeholders(value)
            const usedTags = tags(value)
            if (!reference) reference = { file, placeholders: used, tags: usedTags }
            else {
                if (used !== reference.placeholders) {
                    problems.push(`${file}: "${key}" has placeholders [${used}], ${reference.file} has [${reference.placeholders}]`)
                }
                if (usedTags !== reference.tags) {
                    problems.push(`${file}: "${key}" has tags [${usedTags}], ${reference.file} has [${reference.tags}]`)
                }
            }
        }
    }
    return problems
}

describe('the language files', () => {
    it('hold the same keys, with text in every value and the same {{placeholders}} and <tags> for each key', () => {
        expect(Object.keys(en).length).toBeGreaterThan(0)
        expect(languageFileProblems(FILES)).toEqual([])
    })

    it('the check fails, naming the file and the key, for a missing key, an empty value, different placeholders or different tags', () => {
        const copy = Object.fromEntries(Object.entries(FILES).map(([file, data]) => [file, { ...data }]))
        delete copy['sk.json'].app_name
        copy['ja.json'].sync_failed_toast = ''
        for (const data of Object.values(copy)) data.test_greeting = 'Hello {{name}}, {{count}} teas'
        copy['zh.json'].test_greeting = 'Hello {{user}}, {{count}} teas'
        copy['ko.json'].test_nested = { not: 'flat' }
        for (const data of Object.values(copy)) data.test_link = 'Read the <a>terms</a>.'
        copy['ja.json'].test_link = '<a>規約</a>を読む。'
        copy['ko.json'].test_link = '약관을 읽으세요.'

        expect(languageFileProblems(copy)).toEqual([
            'sk.json: missing key "app_name"',
            'ja.json: "sync_failed_toast" is empty',
            'zh.json: "test_greeting" has placeholders [{{count}} {{user}}], en.json has [{{count}} {{name}}]',
            'ko.json: "test_link" has tags [], en.json has [<a> </a>]',
            'en.json: missing key "test_nested"',
            'sk.json: missing key "test_nested"',
            'ja.json: missing key "test_nested"',
            'zh.json: missing key "test_nested"',
            'ko.json: "test_nested" is not a string',
        ])
    })
})

// Slovak speaks to the user informally ("Zapni", "Vyber si", "Tvoje"). The
// formal or plural address shows as a verb ending in -te ("Zostaňte",
// "Vyberte", "máte") or a form of "Vy"/"Váš".
const SLOVAK_FORMAL = /^(?:\p{L}+te|vy|vás|vám|vami|váš|vaš\p{L}*)$/iu
// A Slovak word ending in -te that is not a verb (a noun such as "minúte") goes here.
const SLOVAK_NOT_FORMAL = new Set<string>()

function formalSlovak(file: Record<string, string>): string[] {
    return Object.entries(file).flatMap(([key, value]) =>
        value.split(/[^\p{L}]+/u)
            .filter(word => SLOVAK_FORMAL.test(word) && !SLOVAK_NOT_FORMAL.has(word.toLowerCase()))
            .map(word => `sk.json: "${key}" says "${word}"`))
}

describe('the Slovak file', () => {
    it('addresses the user informally, as everywhere else in the app', () => {
        expect(formalSlovak(sk)).toEqual([])
    })

    it('the check names the key and the word of a formal address', () => {
        expect(formalSlovak({ a: 'Vyber si čaj', b: 'Vyberte si čaj', c: 'Váš čaj', d: 'Tvoj čaj' }))
            .toEqual(['sk.json: "b" says "Vyberte"', 'sk.json: "c" says "Váš"'])
    })
})
