// Journals and teas as the lists order them: newest added first, a record
// without dateAdded dated by its updated_at, equal dates by id (descending).
// The same records in many input orders must always come out in one order.

export interface AddedOrderRecord {
    id: string
    dateAdded?: string
    updated_at: string
}

export const ADDED_ORDER_RECORDS: AddedOrderRecord[] = [
    { id: 'a1', dateAdded: '2026-11-03T09:00:00.000Z', updated_at: '2026-11-03T09:00:00.000Z' },
    { id: 'b2', updated_at: '2026-11-05T09:00:00.000Z' },
    // Added long ago, edited last: its dateAdded decides, not the edit.
    { id: 'c3', dateAdded: '2026-11-01T09:00:00.000Z', updated_at: '2026-11-10T09:00:00.000Z' },
    { id: 'd4', updated_at: '2026-11-02T09:00:00.000Z' },
    { id: 'e5', dateAdded: '2026-11-03T09:00:00.000Z', updated_at: '2026-11-04T09:00:00.000Z' },
    // An empty dateAdded counts as none, as helpers/records.ts treats it.
    { id: 'f6', dateAdded: '', updated_at: '2026-11-03T09:00:00.000Z' },
]

export const ADDED_ORDER_EXPECTED = ['b2', 'f6', 'e5', 'a1', 'd4', 'c3']

/**
 * The items in many orders: every rotation of the list and of its reverse,
 * and a fixed set of shuffles (seeded, so a failure repeats).
 */
export function orderings<T>(items: T[], shuffles = 20): T[][] {
    const out: T[][] = []
    for (const base of [items, [...items].reverse()]) {
        for (let i = 0; i < base.length; i++) out.push([...base.slice(i), ...base.slice(0, i)])
    }
    let seed = 1
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let n = 0; n < shuffles; n++) {
        const copy = [...items]
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1))
            ;[copy[i], copy[j]] = [copy[j], copy[i]]
        }
        out.push(copy)
    }
    return out
}

/** Every order of the items. */
export function permutations<T>(items: T[]): T[][] {
    if (items.length <= 1) return [items]
    return items.flatMap((item, i) =>
        permutations([...items.slice(0, i), ...items.slice(i + 1)]).map(rest => [item, ...rest]))
}
