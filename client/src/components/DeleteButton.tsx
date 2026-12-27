import { useEffect, useId, useRef, useState } from 'react'
import { t } from 'i18next'

interface DeleteButtonProps {
    /** The trash button's name for screen readers. */
    label: string
    /** The question the box asks, naming what would be deleted. */
    question: string
    onDelete: () => void
}

/** A trash button that asks in a dialog box before it deletes. */
export default function DeleteButton({ label, question, onDelete }: DeleteButtonProps) {
    const [asking, setAsking] = useState(false)

    return (
        <>
            <button type="button" className="btn btn-danger" onClick={() => setAsking(true)} aria-label={label}>
                <i className="bxr bx-trash" />
            </button>
            {asking && <ConfirmDialog question={question} onConfirm={onDelete} onClose={() => setAsking(false)} />}
        </>
    )
}

interface ConfirmDialogProps {
    question: string
    onConfirm: () => void
    onClose: () => void
}

function ConfirmDialog({ question, onConfirm, onClose }: ConfirmDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null)
    const id = useId()

    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
    }, [])

    // Closing through the element gives the focus back to the trash button and
    // fires `close`, as Escape does.
    const close = () => dialogRef.current?.close()

    return (
        <dialog
            ref={dialogRef}
            className="confirm-dialog"
            aria-labelledby={`${id}-question`}
            aria-describedby={`${id}-note`}
            onClose={onClose}
            // The box itself is covered by its body, so only the backdrop hits the dialog.
            onClick={e => { if (e.target === e.currentTarget) close() }}
        >
            <div className="confirm-body">
                <h2 id={`${id}-question`}>{question}</h2>
                <p id={`${id}-note`}>{t('confirm_delete_note')}</p>
                <div className="confirm-actions">
                    <button type="button" className="btn btn-ghost" onClick={close}>{t('general_cancel')}</button>
                    <button type="button" className="btn btn-danger" onClick={() => { close(); onConfirm() }}>
                        <i className="bxr bx-trash" /> {t('delete')}
                    </button>
                </div>
            </div>
        </dialog>
    )
}
