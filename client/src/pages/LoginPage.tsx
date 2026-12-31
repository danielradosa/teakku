import { useState } from 'react'
import { useAuthStore } from '@/stores/useAuthStore'
import { Link } from 'react-router-dom'
import { Trans } from 'react-i18next'
import { t } from 'i18next'
import Loader from '@/components/Loader'

export default function LoginPage() {
    const { signIn } = useAuthStore()

    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const handleLogin = async (e?: React.FormEvent) => {
        e?.preventDefault()
        setError('')
        setSuccess('')
        setIsSubmitting(true)

        const err = await signIn(email, password)
        setIsSubmitting(false)

        if (err) {
            console.error('[LoginPage] login error', err)
            setError(err.message || t('login_error_fallback'))
        } else {
            console.log('[LoginPage] login successful')
            setSuccess(t('login_success'))
        }
    }

    return (
        <section className="login">
            <form className="login-form" onSubmit={handleLogin}>
                <div className="logo-login">🍵</div>

                {isSubmitting && <Loader />}

                <h2>{t('login_title')}</h2>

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

                <label>
                    <span className="basic-label">
                        <span className="req">* </span>{t('auth_password_label')}:
                    </span>
                    <input
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="**************"
                        required
                    />
                </label>

                <Link to="/forgot-password" state={{ email }} className="forgot-pwd">
                    {t('login_forgot_password')}
                </Link>

                <button
                    type="submit"
                    className="btn btn-quick"
                    disabled={isSubmitting}
                >
                    {isSubmitting ? t('login_submitting') : <span>{t('login_btn')} &rarr;</span>}
                </button>

                <span className="new-account">
                    <Trans i18nKey="login_no_account" components={{ a: <Link to="/signup" /> }} />
                </span>
            </form>
        </section>
    )
}
