import { Field } from '../components/UI'
import { GraduationCap } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Scenery, { SceneryToggle } from '../components/Scenery'
import { useSceneryMotion } from '../lib/useSceneryMotion'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [orgAction, setOrgAction] = useState(['create', 'join'].includes(params.get('action')) ? params.get('action') : '')
  const { paused, toggle } = useSceneryMotion()

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setError(error.message)
    else navigate(orgAction ? '/organisations?action=' + orgAction : '/')
    setLoading(false)
  }

  return (
    <div className="auth-page"><Scenery paused={paused} /><div className="auth-motion-control"><SceneryToggle paused={paused} onToggle={toggle} /></div><section className="auth-card">
      <div className="auth-heading"><GraduationCap size={38} strokeWidth={1.4} /><h1>Student Vault</h1><p>Welcome back to your academic space.</p></div>
      {error && <div className="feedback feedback-error" role="alert">{error}</div>}
      <form onSubmit={handleLogin} className="auth-form">
        <Field label="Email address"><input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="student@university.edu" /></Field>
        <Field label="Password"><input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" /></Field>
        <button disabled={loading} type="submit" className="button button-primary">{loading ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <div className="auth-organisation"><h2>Your organisation</h2><p>{orgAction ? `Sign in to ${orgAction === 'create' ? 'create your organisation' : 'join an organisation'}.` : 'Bring your team together.'}</p><div className="action-row"><button type="button" className="button button-secondary" aria-pressed={orgAction === 'create'} onClick={() => setOrgAction('create')}>Create organisation</button><button type="button" className="button button-secondary" aria-pressed={orgAction === 'join'} onClick={() => setOrgAction('join')}>Join organisation</button></div></div>
      <p className="auth-footer">New to Student Vault?<Link to={orgAction ? '/register?action=' + orgAction : '/register'}>Create an account</Link></p>
    </section></div>
  )
}
