import Pagination from '@/components/Pagination'
import PresetItem from '@/components/brew/PresetItem'
import { usePagination } from '@/hooks/usePagination'
import type { Preset } from '@/types/Brew'
import type { Tea } from '@/types/Tea'
import { t } from 'i18next'

interface PresetListProps {
    presets: Preset[]
    /** Changes when the list should start again from page 1. */
    resetKey?: string
    teas: Tea[]
    onEdit: (preset: Preset) => void
    onDelete: (id: string) => void
    onSyncType: (presetId: string, newType: string) => void
}

export default function PresetList({ presets, resetKey, teas, onEdit, onDelete, onSyncType }: PresetListProps) {
    const { pageItems, headingRef, ...paging } = usePagination(presets, resetKey)

    return (
        <div style={{ marginTop: '16px' }}>
            <h2 ref={headingRef} className="list-heading">{t('presets_all_title')}</h2>
            <ul className="brew-list">
                {presets.length === 0 && <p>{t('presets_none')}</p>}
                {pageItems.map(preset => (
                    <PresetItem
                        key={preset.id}
                        preset={preset}
                        teas={teas}
                        onEdit={onEdit}
                        onDelete={onDelete}
                        onSyncType={onSyncType}
                    />
                ))}
            </ul>
            <Pagination {...paging} label={t('presets_all_title')} />
        </div>
    )
}
