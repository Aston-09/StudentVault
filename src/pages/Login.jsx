import { Field } from '../components/UI'
import { AlertCircle, ArrowLeft, Eye, EyeOff, GraduationCap, Mail } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Scenery, { SceneryToggle } from '../components/Scenery'
import { useSceneryMotion } from '../lib/useSceneryMotion'

export default function Login() {
  const [params] = useSearchParams()
  const [mode, setMode] = useState(params.get('mode') === 'forgot' ? 'forgot' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const navigate = useNavigate()
  const [orgAction, setOrgAction] = useState(['create', 'join'].includes(params.get('action')) ? params.get('action') : '')
  const { paused, toggle } = useSceneryMotion()

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown(c => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const openForgotMode = () => {
    setMode('forgot')
    setError(null)
    setNotice('')
  }

  const openLoginMode = () => {
    setMode('login')
    setError(null)
    setNotice('')
    if (params.get('mode') === 'forgot') {
      navigate(orgAction ? '/login?action=' + orgAction : '/login', { replace: true })
    }
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setNotice('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setError(error.message)
    else navigate(orgAction ? '/organisations?action=' + orgAction : '/')
    setLoading(false)
  }

  const handleForgotPassword = async (e) => {
    e.preventDefault()
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('Please enter your email address.')
      return
    }
    setLoading(true)
    setError(null)
    setNotice('')
    const redirectTo = `${window.location.origin}/reset-password`
    const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, { redirectTo })
    if (error) {
      setError(error.message)
    } else {
      setNotice(`If an account exists for ${trimmedEmail}, a password reset link has been sent. Check your inbox and spam folder.`)
      setCooldown(30)
    }
    setLoading(false)
  }

  return (
    <div className="auth-page"><Scenery paused={paused} /><div className="auth-motion-control"><SceneryToggle paused={paused} onToggle={toggle} /></div><section className="auth-card">
      <div className="auth-heading">
        <GraduationCap size={38} strokeWidth={1.4} />
        <h1>Student Vault</h1>
        <p>{mode === 'forgot' ? 'Reset your password.' : 'Welcome back to your academic space.'}</p>
      </div>
      {notice && <div className="feedback" role="status"><Mail size={19} /><span>{notice}</span></div>}
      {error && <div className="feedback feedback-error" role="alert"><AlertCircle size={19} /><span>{error}</span></div>}

      {mode === 'login' ? (
        <>
          <form onSubmit={handleLogin} className="auth-form">
            <Field label="Email address">
              <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="student@university.edu" />
            </Field>
            <div className="field">
              <div className="field-label-row">
                <label htmlFor="login-password" className="field-label">Password</label>
                <button type="button" className="auth-inline-link" onClick={openForgotMode}>Forgot password?</button>
              </div>
              <div className="password-field">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(prev => !prev)}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            <button disabled={loading} type="submit" className="button button-primary">{loading ? 'Signing in…' : 'Sign in'}</button>
          </form>
          <div className="auth-organisation"><h2>Your organisation</h2><p>{orgAction ? `Sign in to ${orgAction === 'create' ? 'create your organisation' : 'join an organisation'}.` : 'Bring your team together.'}</p><div className="action-row"><button type="button" className="button button-secondary" aria-pressed={orgAction === 'create'} onClick={() => setOrgAction('create')}>Create organisation</button><button type="button" className="button button-secondary" aria-pressed={orgAction === 'join'} onClick={() => setOrgAction('join')}>Join organisation</button></div></div>
          <p className="auth-footer">New to Student Vault?<Link to={orgAction ? '/register?action=' + orgAction : '/register'}>Create an account</Link></p>
        </>
      ) : (
        <>
          <form onSubmit={handleForgotPassword} className="auth-form">
            <Field label="Email address" hint="Enter the email linked to your account and we’ll send you a reset link.">
              <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="student@university.edu" />
            </Field>
            <div className="auth-actions">
              <button disabled={loading || cooldown > 0} type="submit" className="button button-primary">
                {loading
                  ? 'Sending reset link…'
                  : cooldown > 0
                    ? `Resend link in ${cooldown}s`
                    : notice
                      ? 'Resend reset link'
                      : 'Send reset link'}
              </button>
              <button type="button" className="button button-secondary" onClick={openLoginMode}>
                <ArrowLeft size={16} />
                Back to sign in
              </button>
            </div>
          </form>
          <p className="auth-footer">Remembered your password?<button type="button" className="auth-inline-link" style={{ marginLeft: '5px' }} onClick={openLoginMode}>Sign in</button></p>
        </>
      )}
    </section></div>
  )
}
