import { Field } from '../components/UI'
import { AlertCircle, ArrowLeft, Check, Eye, EyeOff, GraduationCap } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import Scenery, { SceneryToggle } from '../components/Scenery'
import { useSceneryMotion } from '../lib/useSceneryMotion'
import { MIN_PASSWORD_LENGTH, parseAuthRedirectError, validatePasswordReset } from '../lib/passwordReset'

export default function ResetPassword() {
  const { user, clearPasswordRecovery } = useAuth()
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState(() => parseAuthRedirectError())
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const navigate = useNavigate()
  const { paused, toggle } = useSceneryMotion()

  const handleUpdatePassword = async (e) => {
    e.preventDefault()
    const validationError = validatePasswordReset(newPassword, confirmPassword)
    if (validationError) {
      setError(validationError)
      return
    }

    setLoading(true)
    setError('')
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
    if (updateError) {
      setError(updateError.message)
      setLoading(false)
      return
    }

    clearPasswordRecovery()
    setNewPassword('')
    setConfirmPassword('')
    setSuccess(true)
    setLoading(false)
  }

  const handleSignOutToLogin = async () => {
    clearPasswordRecovery()
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="auth-page">
      <Scenery paused={paused} />
      <div className="auth-motion-control">
        <SceneryToggle paused={paused} onToggle={toggle} />
      </div>
      <section className="auth-card">
        <div className="auth-heading">
          <GraduationCap size={38} strokeWidth={1.4} />
          <h1>Student Vault</h1>
          <p>
            {success
              ? 'Your password is updated.'
              : user
                ? `Choose a new password${user.email ? ` for ${user.email}` : ''}.`
                : 'Password reset link unavailable.'}
          </p>
        </div>

        {success ? (
          <>
            <div className="feedback" role="status">
              <Check size={19} />
              <span>Your password has been updated successfully.</span>
            </div>
            <div className="auth-actions">
              <button
                type="button"
                className="button button-primary"
                onClick={() => navigate('/', { replace: true })}
              >
                Continue to Student Vault
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={handleSignOutToLogin}
              >
                Sign out and sign in again
              </button>
            </div>
          </>
        ) : user ? (
          <>
            {error && (
              <div className="feedback feedback-error" role="alert">
                <AlertCircle size={19} />
                <span>{error}</span>
              </div>
            )}
            <form onSubmit={handleUpdatePassword} className="auth-form">
              <Field label="New password" hint={`Use at least ${MIN_PASSWORD_LENGTH} characters.`}>
                <div className="password-field">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="Enter a new password"
                  />
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    onClick={() => setShowNewPassword(prev => !prev)}
                  >
                    {showNewPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </Field>
              <Field label="Confirm password">
                <div className="password-field">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Enter it once more"
                  />
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={showConfirmPassword ? 'Hide confirmed password' : 'Show confirmed password'}
                    onClick={() => setShowConfirmPassword(prev => !prev)}
                  >
                    {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </Field>
              <div className="auth-actions">
                <button
                  disabled={loading || !newPassword || !confirmPassword}
                  type="submit"
                  className="button button-primary"
                >
                  {loading ? 'Updating password…' : 'Update password'}
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={handleSignOutToLogin}
                >
                  <ArrowLeft size={16} />
                  Back to sign in
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            <div className="feedback feedback-error" role="alert">
              <AlertCircle size={19} />
              <span>{error || 'This password reset link is invalid or has expired. Request a new link to continue.'}</span>
            </div>
            <div className="auth-actions">
              <Link to="/login?mode=forgot" className="button button-primary">
                Request a new reset link
              </Link>
              <Link to="/login" className="button button-secondary">
                <ArrowLeft size={16} />
                Back to sign in
              </Link>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
