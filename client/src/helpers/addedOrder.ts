interface AddedRecord {
    id: string
    dateAdded?: string
    updated_at: string
}

/**
 * When a journal or tea was added, in ms: its dateAdded, or its updated_at
 * when it has none (an empty one counts as none, as in helpers/records.ts) or
 * one no date can be read from. A record with no readable date at all sorts
 * as the oldest.
 */
function addedTime(record: AddedRecord): number {
    for (const value of [record.dateAdded, record.updated_at]) {
        if (!value) continue
        const time = new Date(value).getTime()
        if (!Number.isNaN(time)) return time
    }
    return -Infinity
}

/**
 * The order of the journal and tea lists: newest added first, equal dates by
 * id (descending). A total order, so a list comes out the same whatever order
 * it went in.
 */
export function newestAddedFirst(a: AddedRecord, b: AddedRecord): number {
    const timeA = addedTime(a)
    const timeB = addedTime(b)
    if (timeA !== timeB) return timeB > timeA ? 1 : -1
    if (a.id === b.id) return 0
    return a.id < b.id ? 1 : -1
}

/**
 * The order of the brew list: newest started first, equal starts by id
 * (descending). A sync returns the brews in the server's order, by random id.
 */
export function newestStartedFirst(
    a: { id: string; startedAt: string },
    b: { id: string; startedAt: string }
): number {
    const timeA = new Date(a.startedAt).getTime() || 0
    const timeB = new Date(b.startedAt).getTime() || 0
    if (timeA !== timeB) return timeB - timeA
    if (a.id === b.id) return 0
    return a.id < b.id ? 1 : -1
}
