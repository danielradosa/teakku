import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Trans } from 'react-i18next'
import { t } from 'i18next'
import toast from 'react-hot-toast'
import { useAuthStore } from '@/stores/useAuthStore'
import Loader from '@/components/Loader'

// The link in the e-mail opens this page. The auth client signs its user in and
// empties the address's hash before the app renders; what it could not use (an
// error, or tokens it could not check) is still there. The form then stays
// away: it would change the password of whoever is signed in to this browser.
const linkWasRefused = () => window.location.hash.length > 1

export default function ResetPasswordPage() {
    const user = useAuthStore((s) => s.user)
    const updatePassword = useAuthStore((s) => s.updatePassword)
    const navigate = useNavigate()

    const [refused] = useState(linkWasRefused)
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [error, setError] = useState('')

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')

        if (password !== confirmPassword) {
            setError(t('signup_error_mismatch'))
            return
        }

        setIsSubmitting(true)
        const err = await updatePassword(password)
        setIsSubmitting(false)

        if (err) {
            console.error('[ResetPasswordPage] saving the password failed', err)
            setError(err.message || t('signup_error_fallback'))
            return
        }
        toast.success(t('reset_password_success'))
        navigate('/', { replace: true })
    }

    if (refused || !user) {
        return (
            <section className="login">
                <div className="login-form password-form">
                    <div className="logo-login">🍵</div>
                    <h2>{t('reset_password_title')}</h2>
                    <div className="msg error">
                        <Trans i18nKey="reset_password_link_dead" components={{ a: <Link to="/forgot-password" /> }} />
                    </div>
                </div>
            </section>
        )
    }

    return (
        <section className="login">
            <form className="login-form password-form" onSubmit={handleSubmit}>
                <div className="logo-login">🍵</div>

                {isSubmitting && <Loader />}

                <h2>{t('reset_password_title')}</h2>

                {error && <div className="msg error">{error}</div>}

                <label>
                    <span className="basic-label">
                        <span className="req">* </span>{t('reset_password_label')}:
                    </span>
                    <input
                        type="password"
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="***********"
                        required
                    />
                </label>

                <label>
                    <span className="basic-label">
                        <span className="req">* </span>{t('signup_confirm_password_label')}:
                    </span>
                    <input
                        type="password"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="***********"
                        required
                    />
                </label>

                <button type="submit" className="btn btn-quick" disabled={isSubmitting}>
                    {isSubmitting ? t('reset_password_submitting') : <span>{t('reset_password_btn')} &rarr;</span>}
                </button>
            </form>
        </section>
    )
}
