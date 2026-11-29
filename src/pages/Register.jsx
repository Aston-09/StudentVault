import { Field } from '../components/UI'
import { GraduationCap } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Scenery from '../components/Scenery'

export default function Register() {
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    department: ''
  })
  const [notice, setNotice] = useState('')
  const [params] = useSearchParams()
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleChange = (e) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    
    // 1. Register with Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: formData.email,
      password: formData.password,
      options: { data: { first_name: formData.firstName.trim(), last_name: formData.lastName.trim(), department: formData.department.trim() } }
    })

    if (authError) {
      setError(authError.message)
      setLoading(false)
      return
    }

    if (!authData.session) {
      setNotice('Check your email to confirm your account, then sign in to continue.'); setLoading(false); return
    }
    if (authData.user) {
      // 2. Create student record
      const { error: dbError } = await supabase.from('student').upsert({
        student_id: authData.user.id,
        first_name: formData.firstName,
        last_name: formData.lastName,
        email: formData.email,
        department: formData.department
      })

      if (dbError) {
        setError(dbError.message)
      } else {
        const action = params.get('action')
        navigate(action === 'create' ? '/organisations/register' : action === 'join' ? '/organisations?action=join' : '/')
      }
    }
    setLoading(false)
  }

  return (
    <div className="auth-page"><Scenery /><section className="auth-card">
      <div className="auth-heading"><GraduationCap size={38} strokeWidth={1.4} /><h1>Student Vault</h1><p>A space for your academic achievements.</p></div>
      {notice && <p className="feedback" role="status">{notice}</p>}
      {error && <div className="feedback feedback-error" role="alert">{error}</div>}
      <form onSubmit={handleRegister} className="auth-form">
        <div className="form-grid">
          <Field label="First name"><input name="firstName" required autoComplete="given-name" value={formData.firstName} onChange={handleChange} /></Field>
          <Field label="Last name"><input name="lastName" required autoComplete="family-name" value={formData.lastName} onChange={handleChange} /></Field>
        </div>
        <Field label="Email address"><input type="email" name="email" required autoComplete="email" value={formData.email} onChange={handleChange} placeholder="student@university.edu" /></Field>
        <Field label="Password"><input type="password" name="password" required minLength={6} autoComplete="new-password" value={formData.password} onChange={handleChange} placeholder="Choose a password" /></Field>
        <Field label="Department / major"><input name="department" required value={formData.department} onChange={handleChange} placeholder="e.g. Computer Science" /></Field>
        <button disabled={loading} type="submit" className="button button-primary">{loading ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="auth-footer">Already have an account?<Link to={['create', 'join'].includes(params.get('action')) ? '/login?action=' + params.get('action') : '/login'}>Sign in</Link></p>
    </section></div>
  )
}
