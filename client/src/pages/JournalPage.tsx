import { useState, useMemo, useEffect, useRef } from 'react'
import { useJournalsStore } from '@/stores/useJournalsStore'
import { useBrewsStore } from '@/stores/useBrewsStore'
import { useTeasStore } from '@/stores/useTeasStore'
import JournalFilters from '@/components/journal/JournalFilters'
import JournalList from '@/components/journal/JournalList'
import JournalForm from '@/components/journal/JournalForm'
import { useToggleFilters } from '@/hooks/toggleFilters'
import type { Journal } from '@/types/Journal'
import { t } from 'i18next'

export default function JournalPage() {
    const { addJournal, deleteJournal, updateJournal, visibleJournals } = useJournalsStore()
    const journals = visibleJournals()

    const { visibleTeas } = useTeasStore()
    const teas = visibleTeas()

    const { visibleBrews, visiblePresets, getBrewName } = useBrewsStore()
    const brews = visibleBrews()
    const presets = visiblePresets()

    const { showFilters, toggleFilters } = useToggleFilters()
    const [editingJournal, setEditingJournal] = useState<Journal | null>(null)

    const firstOpenRef = useRef(false)

    useEffect(() => {
        if (!editingJournal) {
            firstOpenRef.current = false
            return
        }

        if (window.innerWidth < 860) {
            setTimeout(() => {
                const el = document.querySelector('.edit-panel') as HTMLElement | null
                if (!el) return
                const y = el.getBoundingClientRect().top + window.scrollY - 150
                window.scrollTo({ top: y, behavior: 'smooth' })
            }, 0)
        }
    }, [editingJournal])

    const [typeFilter, setTypeFilter] = useState('')
    const [ratingFilter, setRatingFilter] = useState<number | ''>('')
    const [search, setSearch] = useState('')
    // An entry just added is on the list's first page, so the list goes back to it.
    const [addedCount, setAddedCount] = useState(0)
    // On phones the form for a new record stays behind a button, so the list comes first (responsive.css).
    const [adding, setAdding] = useState(false)

    const filteredJournals = useMemo(() => {
        return [...journals]
            .filter(journal => {
                const tea = teas.find(t => t.id === journal.teaId)
                return (
                    (!typeFilter || tea?.type === typeFilter) &&
                    (!ratingFilter || journal.rating === ratingFilter) &&
                    (!search ||
                        journal.title.toLowerCase().includes(search.toLowerCase()) ||
                        (tea?.name?.toLowerCase() || '').includes(search.toLowerCase()) ||
                        (tea?.type?.toLowerCase() || '').includes(search.toLowerCase())
                    )
                )
            })
    }, [journals, teas, typeFilter, ratingFilter, search])

    const handleAdd = (journal: Parameters<typeof addJournal>[0]) => {
        addJournal(journal)
        setAddedCount(count => count + 1)
        setAdding(false)
        // The form closes above the list on phones: show the list from its start.
        if (window.innerWidth <= 860) window.scrollTo({ top: 0 })
    }

    return (
        <section className="page-wrap journal-page">
            <header className="page-header">
                <h1>{t('journals_title')}</h1>
                <p className="subtitle">{t('journals_subtitle')} 🍵</p>
            </header>

            <div className={`journal-content ${adding ? 'adding' : ''}`}>
                <JournalFilters
                    journals={journals}
                    teas={teas}
                    typeFilter={typeFilter}
                    setTypeFilter={setTypeFilter}
                    ratingFilter={ratingFilter}
                    setRatingFilter={setRatingFilter}
                    search={search}
                    setSearch={setSearch}
                    showFilters={showFilters}
                    toggleFilters={toggleFilters}
                />

                <button
                    type="button"
                    className="btn btn-quick add-toggle"
                    aria-expanded={adding}
                    onClick={() => setAdding(open => !open)}
                >
                    <i className={`bxr ${adding ? 'bx-block' : 'bx-plus'}`} />
                    {adding ? t('general_close_form') : t('journal_add_new')}
                </button>

                <JournalList
                    journals={filteredJournals}
                    total={journals.length}
                    resetKey={JSON.stringify([typeFilter, ratingFilter, search, addedCount])}
                    teas={teas}
                    brews={brews}
                    presets={presets}
                    getBrewName={getBrewName}
                    onEdit={setEditingJournal}
                    onDelete={deleteJournal}
                />

                {editingJournal && (
                    <JournalForm
                        key={`edit-${editingJournal.id}`}
                        journal={editingJournal}
                        onChange={setEditingJournal}
                        onSubmit={(submitted) => {
                            // Saves what the form submits (a typed rating kept within the input's limits), not the live copy.
                            updateJournal(editingJournal.id, submitted)
                            setEditingJournal(null)
                        }}
                        isEditing
                        onCancel={() => setEditingJournal(null)}
                        teas={teas}
                        brews={brews}
                        presets={presets}
                    />
                )}

                <JournalForm
                    key="new-journal"
                    journal={null}
                    onChange={() => { }}
                    onSubmit={handleAdd}
                    isEditing={false}
                    teas={teas}
                    brews={brews}
                    presets={presets}
                />
            </div>
        </section>
    )
}
