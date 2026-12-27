import Pagination from '@/components/Pagination'
import TeaItem from '@/components/tea/TeaItem'
import { usePagination } from '@/hooks/usePagination'
import { newestAddedFirst } from '@/helpers/addedOrder'
import { teaImageSrc, useSignedTeaImages } from '@/helpers/teaImages'
import type { Tea } from '@/types/Tea'
import { t } from 'i18next'

interface TeaListProps {
    teas: Tea[]
    /** How many teas there are before filtering. */
    total?: number
    /** Changes when the list should start again from page 1. */
    resetKey?: string
    deleteTea: (id: string) => void
    onEdit: (tea: Tea) => void
}

export default function TeaList({ teas, total = teas.length, resetKey, deleteTea, onEdit }: TeaListProps) {
    const sortedTeas = [...teas].sort(newestAddedFirst)

    const { pageItems: shownTeas, headingRef, ...paging } = usePagination(sortedTeas, resetKey)
    const signedImages = useSignedTeaImages(shownTeas)

    return (
        <section className="tea-table">
            <h2 ref={headingRef} className="list-heading">{t('teas_all_teas')}</h2>
            {sortedTeas.length > 0 ? (
                <>
                    <ul className="tea-list">
                        {shownTeas.map(tea => (
                            <TeaItem
                                key={tea.id}
                                tea={tea}
                                imageSrc={teaImageSrc(tea, signedImages)}
                                deleteTea={deleteTea}
                                onEdit={onEdit}
                            />
                        ))}
                    </ul>
                    <Pagination {...paging} label={t('teas_all_teas')} />
                </>
            ) : (
                <p style={{ marginTop: 8 }}>{t(total > 0 ? 'general_no_matches' : 'teas_no_teas_yet')}</p>
            )}
        </section>
    )
}
