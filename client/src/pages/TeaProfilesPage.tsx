import { useState, useMemo, useEffect, useRef } from 'react'
import { useTeasStore } from '@/stores/useTeasStore'
import TeaFilters from '@/components/tea/TeaFilters'
import TeaList from '@/components/tea/TeaList'
import TeaForm from '@/components/tea/TeaForm'
import { useToggleFilters } from '@/hooks/toggleFilters'
import type { Tea } from '@/types/Tea'
import { t } from 'i18next'

export default function TeaProfilesPage() {
    const { addTea, deleteTea, updateTea, visibleTeas } = useTeasStore()
    const teas = visibleTeas()

    const { showFilters, toggleFilters } = useToggleFilters()
    const [editingTea, setEditingTea] = useState<Tea | null>(null)
    // The photo the tea had when the edit opened: saving deletes that one only if the edit changed it.
    const [editBaseImagePath, setEditBaseImagePath] = useState<string | null>(null)

    const firstOpenRef = useRef(false)

    useEffect(() => {
        if (!editingTea) {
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
    }, [editingTea])

    const [typeFilter, setTypeFilter] = useState('')
    const [yearFilter, setYearFilter] = useState('')
    const [search, setSearch] = useState('')
    // A tea just added is on the list's first page, so the list goes back to it.
    const [addedCount, setAddedCount] = useState(0)
    // On phones the form for a new record stays behind a button, so the list comes first (responsive.css).
    const [adding, setAdding] = useState(false)

    const filteredTeas = useMemo(() => {
        return [...teas]
            .filter(tea =>
                (!typeFilter || tea.type === typeFilter) &&
                (!yearFilter || tea.year === yearFilter) &&
                (!search ||
                    tea.name.toLowerCase().includes(search.toLowerCase()) ||
                    tea.type.toLowerCase().includes(search.toLowerCase()))
            )
    }, [teas, typeFilter, yearFilter, search])

    const handleAdd = (tea: Parameters<typeof addTea>[0]) => {
        addTea(tea)
        setAddedCount(count => count + 1)
        setAdding(false)
        // The form closes above the list on phones: show the list from its start.
        if (window.innerWidth <= 860) window.scrollTo({ top: 0 })
    }

    return (
        <section className="page-wrap tea-page">
            <header className="page-header">
                <h1>{t('teas_title')}</h1>
                <p className="subtitle">{t('teas_subtitle')} 🍵</p>
            </header>

            <div className={`tea-content ${adding ? 'adding' : ''}`}>
                <TeaFilters
                    teas={teas}
                    typeFilter={typeFilter}
                    setTypeFilter={setTypeFilter}
                    yearFilter={yearFilter}
                    setYearFilter={setYearFilter}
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
                    {adding ? t('general_close_form') : t('teas_add_new')}
                </button>

                <TeaList
                    teas={filteredTeas}
                    total={teas.length}
                    resetKey={JSON.stringify([typeFilter, yearFilter, search, addedCount])}
                    deleteTea={(id: string) => {
                        deleteTea(id)
                        if (editingTea?.id === id) setEditingTea(null)
                    }}
                    onEdit={tea => { setEditingTea(tea); setEditBaseImagePath(tea.image_path ?? null) }}
                />

                {editingTea && (
                    <TeaForm
                        key={editingTea.id}
                        tea={editingTea}
                        onChange={setEditingTea}
                        onSubmit={() => { updateTea(editingTea.id, editingTea, editBaseImagePath); setEditingTea(null) }}
                        isEditing
                        onCancel={() => setEditingTea(null)}
                    />
                )}

                <TeaForm
                    tea={null}
                    onChange={() => { }}
                    onSubmit={handleAdd}
                    isEditing={false}
                />
            </div>
        </section>
    )
}
