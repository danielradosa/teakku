import { TEA_TYPE_COLOR_FALLBACK, TEA_TYPE_COLORS, teaTypeColor } from '@/helpers/teaColors'
import { TEA_TYPES } from '@/types/Tea'

describe('the dashboard chart colours of the tea types', () => {
    it('give every tea type a colour of its own, never the neutral fallback', () => {
        const colours = Object.fromEntries(TEA_TYPES.map(type => [type, teaTypeColor(type)]))

        for (const type of TEA_TYPES) {
            expect({ type, colour: colours[type] }).not.toEqual({ type, colour: TEA_TYPE_COLOR_FALLBACK })
        }
        expect(new Set(Object.values(colours)).size).toBe(TEA_TYPES.length)
    })

    it('hold exactly the tea types, red and pu-erh taking the colours black and shou had', () => {
        expect(Object.keys(TEA_TYPE_COLORS).sort()).toEqual([...TEA_TYPES].sort())
        expect(TEA_TYPE_COLORS).toEqual({
            green: '#9BD77D',
            purple: '#8B6F9C',
            red: '#C86B2A',
            white: '#e8e8e8ff',
            yellow: '#F4D36B',
            puerh: '#4A2F1B',
            oolong: '#A28D5B',
        })
    })

    it('give a type the map does not hold the neutral fallback', () => {
        for (const type of ['black', 'sheng', 'shou', 'any', '', 'constructor', 'toString']) {
            expect(teaTypeColor(type)).toBe(TEA_TYPE_COLOR_FALLBACK)
        }
    })
})
