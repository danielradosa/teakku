import Pagination from '@/components/Pagination'
import BrewItem from '@/components/brew/BrewItem'
import { usePagination } from '@/hooks/usePagination'
import { newestStartedFirst } from '@/helpers/addedOrder'
import type { Brew, Preset } from '@/types/Brew'
import type { Tea } from '@/types/Tea'
import { t } from 'i18next'

interface BrewListProps {
    brews: Brew[]
    /** The brews the filters let through. */
    filteredBrews: Brew[]
    /** Changes when the list should start again from page 1. */
    resetKey?: string
    teas: Tea[]
    presets: Preset[]
    activeBrewId: string | null
    liveInfusionNumber: number | null
    liveInfusionSecs: number | null
    isLiveRunning: boolean
    onToPreset: (brew: Brew) => void
    onDelete: (id: string) => void
}

export default function BrewList({
    brews,
    filteredBrews,
    resetKey,
    teas,
    presets,
    activeBrewId,
    liveInfusionNumber,
    liveInfusionSecs,
    isLiveRunning,
    onToPreset,
    onDelete,
}: BrewListProps) {
    const sortedBrews = [...filteredBrews].sort(newestStartedFirst)
    const { pageItems, headingRef, ...paging } = usePagination(sortedBrews, resetKey)

    return (
        <section className="recent-sessions">
            <h2 ref={headingRef} className="list-heading">{t('brews_recent_title')}</h2>
            {sortedBrews.length > 0 ? (
                <>
                    <ul className="brew-list">
                        {pageItems.map(brew => (
                            <BrewItem
                                key={brew.id}
                                brew={brew}
                                teas={teas}
                                presets={presets}
                                activeBrewId={activeBrewId}
                                liveInfusionNumber={liveInfusionNumber}
                                liveInfusionSecs={liveInfusionSecs}
                                isLiveRunning={isLiveRunning}
                                onToPreset={onToPreset}
                                onDelete={onDelete}
                            />
                        ))}
                    </ul>
                    <Pagination {...paging} label={t('brews_recent_title')} />
                </>
            ) : (
                <p style={{ marginTop: 8 }}>{t(brews.length > 0 ? 'general_no_matches' : 'brews_no_yet')}</p>
            )}
        </section>
    )
}
