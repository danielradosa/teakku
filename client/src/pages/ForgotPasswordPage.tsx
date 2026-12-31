import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Trans } from 'react-i18next'
import { t } from 'i18next'
import { useAuthStore } from '@/stores/useAuthStore'
import Loader from '@/components/Loader'

export default function ForgotPasswordPage() {
    const sendPasswordLink = useAuthStore((s) => s.sendPasswordLink)
    // The login page hands over the e-mail typed there.
    const typedEmail = (useLocation().state as { email?: string } | null)?.email

    const [email, setEmail] = useState(typedEmail ?? '')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')
        setSuccess('')
        setIsSubmitting(true)

        const err = await sendPasswordLink(email)
        setIsSubmitting(false)

        if (err) {
            console.error('[ForgotPasswordPage] sending the link failed', err)
            setError(err.message || t('signup_error_fallback'))
        } else {
            setSuccess(t('forgot_password_success'))
        }
    }

    return (
        <section className="login">
            <form className="login-form password-form" onSubmit={handleSubmit}>
                <div className="logo-login">🍵</div>

                {isSubmitting && <Loader />}

                <h2>{t('forgot_password_title')}</h2>
                <p>{t('forgot_password_text')}</p>

                {error && <div className="msg error">{error}</div>}
                {success && <div className="msg success">{success}</div>}

                <label>
                    <span className="basic-label">
                        <span className="req">* </span>{t('account_email')}:
                    </span>
                    <input
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t('login_email_p')}
                        required
                    />
                </label>

                <button type="submit" className="btn btn-quick" disabled={isSubmitting}>
                    {isSubmitting ? t('forgot_password_submitting') : <span>{t('forgot_password_btn')} &rarr;</span>}
                </button>

                <span className="new-account">
                    <Trans i18nKey="forgot_password_back" components={{ a: <Link to="/login" /> }} />
                </span>
            </form>
        </section>
    )
}
