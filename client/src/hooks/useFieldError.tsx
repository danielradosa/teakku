import { useEffect, useId, useState } from 'react'
import { t } from 'i18next'

/**
 * One form message at a time, shown under the field it is about, which also
 * gets the focus. Spread `fieldProps(field)` on the input, put
 * `errorBelow(field)` after its label, and call `clearError` from the form's
 * `onChange`, so that the message goes away as soon as something is changed.
 */
export function useFieldError<Field extends string>() {
    const id = useId()
    const [error, setError] = useState<{ field: Field; messageKey: string } | null>(null)

    useEffect(() => {
        if (error) document.querySelector<HTMLElement>(`[aria-describedby="${id}"]`)?.focus()
    }, [error, id])

    return {
        showError: (field: Field, messageKey: string) => setError({ field, messageKey }),
        clearError: () => setError(null),
        fieldProps: (field: Field) =>
            error?.field === field ? { 'aria-invalid': true, 'aria-describedby': id } : {},
        errorBelow: (field: Field) =>
            error?.field === field && <p id={id} className="field-error" role="alert">{t(error.messageKey)}</p>,
    }
}
