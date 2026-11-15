import { newestAddedFirst } from '@/helpers/addedOrder'
import { ADDED_ORDER_EXPECTED, ADDED_ORDER_RECORDS, permutations, type AddedOrderRecord } from '@/__tests__/support/addedOrder'

function sortedIds(records: AddedOrderRecord[]): string {
    return [...records].sort(newestAddedFirst).map(r => r.id).join(',')
}

describe('newestAddedFirst, the order of the journal and tea lists', () => {
    it('sorts newest added first, an undated record by its updated_at, equal dates by id', () => {
        expect(sortedIds(ADDED_ORDER_RECORDS)).toBe(ADDED_ORDER_EXPECTED.join(','))
    })

    it('gives one order for every order the records come in', () => {
        // An unreadable dateAdded falls back to updated_at; a record with no
        // readable date at all comes last.
        const records: AddedOrderRecord[] = [
            ...ADDED_ORDER_RECORDS,
            { id: 'g7', dateAdded: 'not a date', updated_at: '2026-11-04T09:00:00.000Z' },
        ]
        const results = new Set(permutations(records).map(sortedIds))

        expect([...results]).toEqual(['b2,g7,f6,e5,a1,d4,c3'])

        const withoutDates = [...records, { id: 'h8', updated_at: '' }]
        expect(new Set(permutations(withoutDates.slice(2)).map(sortedIds))).toEqual(new Set(['g7,f6,e5,d4,c3,h8']))
    })

    it('is a consistent comparison: antisymmetric, 0 only for the same id', () => {
        for (const a of ADDED_ORDER_RECORDS) {
            for (const b of ADDED_ORDER_RECORDS) {
                const ab = newestAddedFirst(a, b)
                expect(Math.sign(ab) + Math.sign(newestAddedFirst(b, a))).toBe(0)
                expect(ab === 0).toBe(a.id === b.id)
            }
        }
    })
})
