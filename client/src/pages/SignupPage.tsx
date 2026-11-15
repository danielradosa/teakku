import { useState } from 'react'
import { useAuthStore } from '@/stores/useAuthStore'
import { Link, Navigate } from 'react-router-dom'
import { Trans } from 'react-i18next'
import { t } from 'i18next'
import Loader from '@/components/Loader'

export default function SignupPage() {
  const { signUp, user } = useAuthStore()

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [agreeTerms, setAgreeTerms] = useState(false)
  const [agreePrivacy, setAgreePrivacy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (user) return <Navigate to="/" replace />

  const handleSignup = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setError('')
    setSuccess('')

    if (!firstName || !lastName || !email || !password || !confirmPassword) {
      setError(t('signup_error_required'))
      return
    }

    if (password !== confirmPassword) {
      setError(t('signup_error_mismatch'))
      return
    }

    if (!agreeTerms || !agreePrivacy) {
      setError(t('signup_error_agree'))
      return
    }

    setIsSubmitting(true)
    const err = await signUp(email, password)
    setIsSubmitting(false)

    if (err) setError(err.message || t('signup_error_fallback'))
    else setSuccess(t('signup_success'))
  }

  return (
    <section className="signup">
      <form className="signup-form" onSubmit={handleSignup}>
        <div className="logo-signup">🍵</div>

        {isSubmitting && (
          <Loader />
        )}

        <h2>{t('signup_title')}</h2>

        {error && <div className="msg error">{error}</div>}
        {success && <div className="msg success">{success}</div>}

        <div className="name-row">
          <label>
            <span className="basic-label"><span className="req">* </span>{t('signup_first_name_label')}:</span>
            <input value={firstName} onChange={e => setFirstName(e.target.value)} placeholder={t('signup_first_name_p')} required />
          </label>
          <label>
            <span className="basic-label"><span className="req">* </span>{t('signup_last_name_label')}:</span>
            <input value={lastName} onChange={e => setLastName(e.target.value)} placeholder={t('signup_last_name_p')} required />
          </label>
        </div>

        <label>
          <span className="basic-label"><span className="req">*</span> {t('account_email')}:</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('signup_email_p')}
            required
          />
        </label>

        <label>
          <span className="basic-label"><span className="req">*</span> {t('auth_password_label')}:</span>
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
          <span className="basic-label"><span className="req">*</span> {t('signup_confirm_password_label')}:</span>
          <input
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="***********"
            required
          />
        </label>

        <label className="checkbox-label" style={{ marginTop: '16px' }}>
          <input
            type="checkbox"
            checked={agreeTerms}
            required
            onChange={(e) => setAgreeTerms(e.target.checked)}
          />
          <span><Trans i18nKey="signup_agree_terms" components={{ a: <Link to="https://docs.teanote.xyz/terms" target="_blank" /> }} /></span>
        </label>

        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={agreePrivacy}
            required
            onChange={(e) => setAgreePrivacy(e.target.checked)}
          />
          <span><Trans i18nKey="signup_agree_privacy" components={{ a: <Link to="https://docs.teanote.xyz/privacy" target="_blank" /> }} /></span>
        </label>

        <button
          type="submit"
          className="btn btn-quick signup-btn"
          disabled={isSubmitting}
        >
          {isSubmitting ? t('signup_submitting') : <span>{t('signup_btn')} &rarr;</span>}
        </button>

        <span className="existing-account">
          <Trans i18nKey="signup_have_account" components={{ a: <Link to="/login" /> }} />
        </span>
      </form>
    </section>
  )
}
