import { PageHeader, Field } from '../components/UI'
import { useState, useEffect } from 'react'
import {
  User,
  Mail,
  Phone,
  GraduationCap,
  KeyRound,
  Copy,
  Check,
  Plus,
  Trash2,
  Save,
  Eye,
  EyeOff,
  AlertCircle,
  RefreshCw,
  X
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { previewMode, previewProfile, previewCertificates, previewProjects } from '../lib/preview'
import { useAuth } from '../contexts/AuthContext'

export default function Profile() {
  const { user } = useAuth()

  // Active navigation tab ('personal' | 'phones' | 'security')
  const [activeTab, setActiveTab] = useState('personal')

  // Loading states
  const [pageLoading, setPageLoading] = useState(!previewMode)
  const [profileSaving, setProfileSaving] = useState(false)
  const [phoneAdding, setPhoneAdding] = useState(false)
  const [phoneDeleting, setPhoneDeleting] = useState(null)
  const [passwordSaving, setPasswordSaving] = useState(false)

  // Feedback notifications
  const [statusMessage, setStatusMessage] = useState(null) // { type: 'success' | 'error', text: string }

  // Student profile form data
  const [profileData, setProfileData] = useState(previewMode ? previewProfile : {
    firstName: '',
    lastName: '',
    email: '',
    department: ''
  })
  const [initialProfileData, setInitialProfileData] = useState(previewMode ? previewProfile : {
    firstName: '',
    lastName: '',
    email: '',
    department: ''
  })

  // Phone numbers list
  const [phones, setPhones] = useState(previewMode ? ['+1 (555) 010-2026'] : [])
  const [newPhone, setNewPhone] = useState('')

  // Password change state
  const [passwordForm, setPasswordForm] = useState({
    newPassword: '',
    confirmPassword: ''
  })
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  // Summary counts for header
  const [stats, setStats] = useState(previewMode ? { certCount: previewCertificates.length, projCount: previewProjects.length } : {
    certCount: 0,
    projCount: 0
  })

  // Copied student ID feedback
  const [copiedId, setCopiedId] = useState(false)
  const [studentCode, setStudentCode] = useState(previewMode ? '48371926' : '')

  // Predefined department suggestions
  const departmentSuggestions = [
    'Computer Science',
    'Information Technology',
    'Software Engineering',
    'Data Science & AI',
    'Electronics & Communication',
    'Mechanical Engineering',
    'Business Administration'
  ]

  // Clear notification after 4 seconds
  const showFeedback = (type, text) => {
    setStatusMessage({ type, text })
    setTimeout(() => {
      setStatusMessage(null)
    }, 4500)
  }

  const [refreshIndex, setRefreshIndex] = useState(0)

  const handleRefresh = () => {
    if (previewMode) return
    setPageLoading(true)
    setRefreshIndex(prev => prev + 1)
  }

  // Fetch all profile details
  useEffect(() => {
    if (previewMode) return
    let ignore = false

    async function load() {
      if (!user) return
      try {
        // 1. Fetch student record
        const { data: studentRecord, error: studentError } = await supabase
          .from('student')
          .select('*')
          .eq('student_id', user.id)
          .maybeSingle()

        if (studentError && studentError.code !== 'PGRST116') {
          console.error('Error fetching student record:', studentError)
        }

        const fName = studentRecord?.first_name || user.user_metadata?.first_name || ''
        const lName = studentRecord?.last_name || user.user_metadata?.last_name || ''
        const email = studentRecord?.email || user.email || ''
        const dept = studentRecord?.department || ''

        const loadedProfile = {
          firstName: fName,
          lastName: lName,
          email: email,
          department: dept
        }

        // 2. Fetch student phone numbers
        const { data: phoneRecords, error: phoneError } = await supabase
          .from('student_phone')
          .select('phone')
          .eq('student_id', user.id)

        if (phoneError) {
          console.error('Error fetching phone numbers:', phoneError)
        }

        // 3. Fetch header counts
        const [certsRes, projsRes] = await Promise.all([
          supabase.from('certificate').select('*', { count: 'exact', head: true }),
          supabase.from('project').select('*', { count: 'exact', head: true })
        ])

        if (!ignore) {
          setStudentCode(studentRecord?.student_code || '')
          setProfileData(loadedProfile)
          setInitialProfileData(loadedProfile)
          setPhones(phoneRecords ? phoneRecords.map(p => p.phone) : [])
          setStats({
            certCount: certsRes.count || 0,
            projCount: projsRes.count || 0
          })
          setPageLoading(false)
        }
      } catch (err) {
        if (!ignore) {
          console.error('Unexpected error loading profile:', err)
          showFeedback('error', 'Failed to load some profile details.')
          setPageLoading(false)
        }
      }
    }

    load()

    return () => {
      ignore = true
    }
  }, [user, refreshIndex])

  // Handle profile form input change
  const handleProfileChange = (e) => {
    const { name, value } = e.target
    setProfileData(prev => ({ ...prev, [name]: value }))
  }

  // Save profile updates
  const handleSaveProfile = async (e) => {
    e.preventDefault()
    if (previewMode) return
    if (!profileData.firstName.trim() || !profileData.lastName.trim()) {
      showFeedback('error', 'First name and last name are required.')
      return
    }

    setProfileSaving(true)
    try {
      // Upsert into STUDENT table
      const { error: upsertError } = await supabase.from('student').upsert({
        student_id: user.id,
        first_name: profileData.firstName.trim(),
        last_name: profileData.lastName.trim(),
        email: user.email,
        department: profileData.department.trim()
      })

      if (upsertError) {
        throw upsertError
      }

      // Also update auth user metadata
      await supabase.auth.updateUser({
        data: {
          first_name: profileData.firstName.trim(),
          last_name: profileData.lastName.trim(),
          department: profileData.department.trim()
        }
      })

      setInitialProfileData(profileData)
      showFeedback('success', 'Profile information updated successfully!')
    } catch (err) {
      console.error('Error saving profile:', err)
      showFeedback('error', err.message || 'Failed to update profile information.')
    } finally {
      setProfileSaving(false)
    }
  }

  // Check if profile form is modified
  const isProfileModified =
    profileData.firstName !== initialProfileData.firstName ||
    profileData.lastName !== initialProfileData.lastName ||
    profileData.department !== initialProfileData.department

  // Copy Student ID to clipboard
  const handleCopyId = () => {
    if (!studentCode) return
    navigator.clipboard.writeText(studentCode)
    setCopiedId(true)
    setTimeout(() => setCopiedId(false), 2000)
  }

  // Add Phone Number
  const handleAddPhone = async (e) => {
    e.preventDefault()
    if (previewMode) return
    const cleanPhone = newPhone.trim()

    if (!cleanPhone) {
      showFeedback('error', 'Please enter a valid phone number.')
      return
    }

    if (phones.includes(cleanPhone)) {
      showFeedback('error', 'This phone number is already added.')
      return
    }

    setPhoneAdding(true)
    try {
      const { error } = await supabase.from('student_phone').insert({
        student_id: user.id,
        phone: cleanPhone
      })

      if (error) {
        throw error
      }

      setPhones(prev => [...prev, cleanPhone])
      setNewPhone('')
      showFeedback('success', 'Phone number registered successfully!')
    } catch (err) {
      console.error('Error adding phone number:', err)
      showFeedback('error', err.message || 'Failed to add phone number.')
    } finally {
      setPhoneAdding(false)
    }
  }

  // Delete Phone Number
  const handleDeletePhone = async (phoneToDelete) => {
    if (previewMode) return
    setPhoneDeleting(phoneToDelete)
    try {
      const { error } = await supabase
        .from('student_phone')
        .delete()
        .eq('student_id', user.id)
        .eq('phone', phoneToDelete)

      if (error) {
        throw error
      }

      setPhones(prev => prev.filter(p => p !== phoneToDelete))
      showFeedback('success', 'Phone number removed.')
    } catch (err) {
      console.error('Error deleting phone number:', err)
      showFeedback('error', err.message || 'Failed to remove phone number.')
    } finally {
      setPhoneDeleting(null)
    }
  }

  // Update Password
  const handleUpdatePassword = async (e) => {
    e.preventDefault()
    if (previewMode) return
    if (passwordForm.newPassword.length < 6) {
      showFeedback('error', 'New password must be at least 6 characters long.')
      return
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      showFeedback('error', 'New passwords do not match.')
      return
    }

    setPasswordSaving(true)
    try {
      const { error } = await supabase.auth.updateUser({
        password: passwordForm.newPassword
      })

      if (error) {
        throw error
      }

      setPasswordForm({ newPassword: '', confirmPassword: '' })
      showFeedback('success', 'Password updated successfully!')
    } catch (err) {
      console.error('Error updating password:', err)
      showFeedback('error', err.message || 'Failed to update password.')
    } finally {
      setPasswordSaving(false)
    }
  }

  // Format initials
  const initials = (
    (profileData.firstName?.[0] || user?.email?.[0] || 'S') +
    (profileData.lastName?.[0] || '')
  ).toUpperCase()

  // Format account creation date
  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    : 'Recent'

  return (
    <div className="page profile-page">
      <PageHeader title="Student profile" description="Your details, with a little room to breathe."><button className="button button-secondary" onClick={handleRefresh} disabled={pageLoading || previewMode}><RefreshCw size={16} />{pageLoading ? 'Refreshing…' : 'Refresh'}</button></PageHeader>
      {statusMessage && <div className={`feedback ${statusMessage.type === 'error' ? 'feedback-error' : ''}`} role={statusMessage.type === 'error' ? 'alert' : 'status'}>{statusMessage.type === 'error' ? <AlertCircle size={19} /> : <Check size={19} />}<span>{statusMessage.text}</span><button className="icon-button" aria-label="Dismiss notification" onClick={() => setStatusMessage(null)}><X size={17} /></button></div>}
      <section className="panel profile-identity" aria-label="Your profile summary">
        <div className="avatar avatar-large">{initials}</div>
        <div className="profile-name"><h2>{`${profileData.firstName} ${profileData.lastName}`.trim() || 'Student'}</h2><p><Mail size={14} />{profileData.email || user?.email}</p>{profileData.department && <p><GraduationCap size={15} />{profileData.department}</p>}</div>
        <div className="profile-id"><span>Student ID</span><button className="id-copy" onClick={handleCopyId} disabled={!studentCode} title="Copy Student ID"><span>{studentCode || 'Unavailable'}</span>{copiedId ? <Check size={15} /> : <Copy size={15} />}</button><span>{copiedId ? 'Copied to clipboard' : 'Click to copy'}</span></div>
      </section>
      <div role="tablist" aria-label="Profile settings" className="profile-tabs">
        {[{ id: 'personal', name: 'Personal', icon: User }, { id: 'phones', name: 'Contact', icon: Phone }, { id: 'security', name: 'Security', icon: KeyRound }].map(({ id, name, icon: Icon }) => <button key={id} role="tab" id={`tab-${id}`} aria-selected={activeTab === id} aria-controls={`panel-${id}`} tabIndex={activeTab === id ? 0 : -1} onClick={() => setActiveTab(id)} onKeyDown={e => { const tabs = ['personal', 'phones', 'security']; if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { e.preventDefault(); const next = e.key === 'Home' ? 0 : e.key === 'End' ? 2 : (tabs.indexOf(id) + (e.key === 'ArrowRight' ? 1 : 2)) % 3; setActiveTab(tabs[next]); document.getElementById(`tab-${tabs[next]}`)?.focus(); } }} className="profile-tab"><Icon size={17} strokeWidth={1.6} />{name}</button>)}
      </div>
      <section role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`} className="panel profile-form">
        {activeTab === 'personal' && <>
          <div className="section-heading"><User size={21} strokeWidth={1.5} /><div><h2>Student details</h2><p>The basics that make this space yours.</p></div></div>
          <form onSubmit={handleSaveProfile}>
            <div className="form-grid">
              <Field label="First name"><input name="firstName" required value={profileData.firstName} onChange={handleProfileChange} placeholder="Your first name" /></Field>
              <Field label="Last name"><input name="lastName" required value={profileData.lastName} onChange={handleProfileChange} placeholder="Your last name" /></Field>
              <div className="full-width"><Field label="Department / major"><input name="department" list="departments" value={profileData.department} onChange={handleProfileChange} placeholder="Select or enter your department" /><datalist id="departments">{departmentSuggestions.map(dept => <option value={dept} key={dept} />)}</datalist></Field></div>
              <div className="full-width"><Field label="Email address" hint="Your email is managed through your account."><input type="email" disabled value={profileData.email} /></Field></div>
            </div>
            <div className="form-actions"><span className="field-hint">{previewMode ? 'Changes aren’t saved in frontend preview.' : isProfileModified ? 'You have unsaved changes.' : 'Your details are up to date.'}</span><button className="button button-primary" type="submit" disabled={previewMode || profileSaving || !isProfileModified}><Save size={16} />{profileSaving ? 'Saving…' : 'Save changes'}</button></div>
          </form>
        </>}
        {activeTab === 'phones' && <>
          <div className="section-heading"><Phone size={21} strokeWidth={1.5} /><div><h2>Phone numbers</h2><p>Keep your contact details together.</p></div></div>
          <form className="phone-form" onSubmit={handleAddPhone}><Field label="Add a phone number"><input type="tel" value={newPhone} onChange={e => setNewPhone(e.target.value)} placeholder="+1 (555) 000-0000" /></Field><button className="button button-primary" type="submit" disabled={previewMode || phoneAdding || !newPhone.trim()}><Plus size={17} />{phoneAdding ? 'Adding…' : 'Add number'}</button></form>
          {phones.length ? <ul className="phone-list">{phones.map(phone => <li key={phone}><Phone size={17} /><span>{phone}</span><button className="icon-button" aria-label={`Copy ${phone}`} onClick={() => { navigator.clipboard.writeText(phone); showFeedback('success', 'Phone number copied.'); }}><Copy size={16} /></button><button className="icon-button danger" aria-label={`Delete ${phone}`} disabled={previewMode || phoneDeleting === phone} onClick={() => handleDeletePhone(phone)}><Trash2 size={17} /></button></li>)}</ul> : <p className="field-hint">No phone numbers yet. Add one above when you’re ready.</p>}
          {previewMode && <p className="field-hint">Adding and removing numbers is paused in frontend preview.</p>}
        </>}
        {activeTab === 'security' && <>
          <div className="section-heading"><KeyRound size={21} strokeWidth={1.5} /><div><h2>Change password</h2><p>Choose a password you haven’t used elsewhere.</p></div></div>
          <form onSubmit={handleUpdatePassword}>
            <div className="form-grid">
              <Field label="New password" hint="Use at least 6 characters."><div className="password-field"><input type={showNewPassword ? 'text' : 'password'} required minLength={6} autoComplete="new-password" value={passwordForm.newPassword} onChange={e => setPasswordForm(prev => ({ ...prev, newPassword: e.target.value }))} placeholder="Enter a new password" /><button className="icon-button" type="button" aria-label={showNewPassword ? 'Hide new password' : 'Show new password'} onClick={() => setShowNewPassword(!showNewPassword)}>{showNewPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></Field>
              <Field label="Confirm password"><div className="password-field"><input type={showConfirmPassword ? 'text' : 'password'} required autoComplete="new-password" value={passwordForm.confirmPassword} onChange={e => setPasswordForm(prev => ({ ...prev, confirmPassword: e.target.value }))} placeholder="Enter it once more" /><button className="icon-button" type="button" aria-label={showConfirmPassword ? 'Hide confirmed password' : 'Show confirmed password'} onClick={() => setShowConfirmPassword(!showConfirmPassword)}>{showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></Field>
            </div>
            <div className="form-actions">{previewMode && <span className="field-hint">Password updates are paused in frontend preview.</span>}<button className="button button-primary" type="submit" disabled={previewMode || passwordSaving || !passwordForm.newPassword || passwordForm.newPassword !== passwordForm.confirmPassword}>{passwordSaving ? 'Updating…' : 'Update password'}</button></div>
          </form>
        </>}
      </section>
      <div className="profile-meta"><span>Joined {memberSince}</span><span>{stats.certCount} {stats.certCount === 1 ? 'certificate' : 'certificates'}</span><span>{stats.projCount} {stats.projCount === 1 ? 'project' : 'projects'}</span></div>
    </div>
  )
}
