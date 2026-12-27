import Pagination from '@/components/Pagination'
import JournalItem from '@/components/journal/JournalItem'
import { usePagination } from '@/hooks/usePagination'
import { newestAddedFirst } from '@/helpers/addedOrder'
import type { Journal } from '@/types/Journal'
import type { Tea } from '@/types/Tea'
import type { Brew, Preset } from '@/types/Brew'
import { t } from 'i18next'

interface JournalListProps {
    journals: Journal[]
    /** How many entries there are before filtering. */
    total?: number
    /** Changes when the list should start again from page 1. */
    resetKey?: string
    teas: Tea[]
    brews: Brew[]
    presets: Preset[]
    getBrewName: (id: string) => string
    onEdit: (journal: Journal) => void
    onDelete: (id: string) => void
}

export default function JournalList({
    journals,
    total = journals.length,
    resetKey,
    teas,
    getBrewName,
    onEdit,
    onDelete,
}: JournalListProps) {
    const sortedJournals = [...journals].sort(newestAddedFirst)
    const { pageItems, headingRef, ...paging } = usePagination(sortedJournals, resetKey)

    return (
        <section className="journal-table">
            <h2 ref={headingRef} className="list-heading">{t('journals_all')}</h2>

            {sortedJournals.length > 0 ? (
                <>
                    <ul className="journal-list">
                        {pageItems.map(journal => {
                            const tea = teas.find(t => t.id === journal.teaId)
                            return (
                                <JournalItem
                                    key={journal.id}
                                    journal={journal}
                                    tea={tea}
                                    getBrewName={getBrewName}
                                    onEdit={onEdit}
                                    onDelete={onDelete}
                                />
                            )
                        })}
                    </ul>
                    <Pagination {...paging} label={t('journals_all')} />
                </>
            ) : (
                <p style={{ marginTop: 8 }}>{t(total > 0 ? 'general_no_matches' : 'journals_none')}</p>
            )}
        </section>
    )
}
