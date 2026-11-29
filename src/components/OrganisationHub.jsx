import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Building2, Plus, Users } from 'lucide-react'
import { Field } from './UI'
import { organisationRequest } from '../lib/organisations'
import { previewMode } from '../lib/preview'

export default function OrganisationHub({ compact = false }) {
  const [orgs, setOrgs] = useState([])
  const [invitations, setInvitations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [searchParams] = useSearchParams()
  const [mode, setMode] = useState(['create', 'join'].includes(searchParams.get('action')) ? searchParams.get('action') : '')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  async function load() {
    setLoading(true); setError('')
    try {
      const [joined, pending] = await Promise.all([organisationRequest('my_organisations'), organisationRequest('my_organisation_invitations')])
      setOrgs(joined); setInvitations(pending)
    } catch (e) { setError(e.message) } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])
  async function respond(orgId, accept) {
    setBusy(true); setError(''); setNotice('')
    try {
      await organisationRequest('respond_organisation_invitation', { org_id: orgId, accept_invite: accept })
      await load(); setNotice(accept ? 'You’ve joined the organisation.' : 'Invitation declined.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      await organisationRequest(mode === 'create' ? 'create_organisation' : 'join_organisation', mode === 'create' ? { org_name: name } : { code })
      setMode(''); setName(''); setCode(''); await load()
      setNotice(mode === 'create' ? 'Your organisation is ready.' : 'You’ve joined the organisation.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  return <section className="organisation-hub" aria-label="Organisations">
    <div className="collection-heading"><h2>Your organisations</h2>{compact && <Link className="button button-text" to="/organisations">Manage organisations</Link>}</div>
    {error && <div className="feedback feedback-error" role="alert"><span>{error}</span><button className="button button-text" onClick={load}>Retry</button></div>}
    {notice && <p className="feedback" role="status">{notice}</p>}
    {invitations.length > 0 && <div className="organisation-invitations"><h3>Invitations for you</h3>{invitations.map(invitation => <div className="organisation-invitation" key={invitation.organisation_id}><div><strong>{invitation.organisation_name}</strong><small>Invited as {invitation.role} · Accept to share your portfolio with this organisation.</small></div><button className="button button-secondary" disabled={busy} onClick={() => respond(invitation.organisation_id, false)}>Decline</button><button className="button button-primary" disabled={busy} onClick={() => respond(invitation.organisation_id, true)}>Accept invitation</button></div>)}</div>}
    <div className="organisation-grid">
      <div className="panel organisation-panel">
        <Building2 size={24} strokeWidth={1.4} /><h3>Your organisation</h3>
        {loading ? <p role="status">Loading organisations…</p> : orgs.length ? <ul className="organisation-list">{orgs.map(org => <li key={org.id}><Link className="organisation-list-main" to={'/organisations/' + org.id}><span>{org.name}<small>{org.member_count} {org.member_count === 1 ? 'member' : 'members'}</small></span><span className="tag">{org.role}</span></Link>{['owner', 'administrator'].includes(org.role) && <Link className="organisation-manage-link" to={'/organisations/' + org.id + '?manage=1'} aria-label={'Manage ' + org.name}>Manage</Link>}</li>)}</ul> : <p>Create a shared space for your class, club, or team.</p>}
        <button className="button button-secondary" onClick={() => { setMode('create'); setNotice('') }} aria-expanded={mode === 'create'}><Plus size={16} />Create organisation</button>
      </div>
      <div className="panel organisation-panel">
        <Users size={24} strokeWidth={1.4} /><h3>Join an organisation</h3><p>Find your people. Explore their projects and celebrate their achievements.</p>
        <button className="button button-secondary" onClick={() => { setMode('join'); setNotice('') }} aria-expanded={mode === 'join'}>Enter invite code</button>
        {previewMode && <span className="field-hint">Try the sample code: studentvault-demo</span>}
      </div>
    </div>
    {mode && <form className="panel form-panel organisation-form" onSubmit={submit}>
      <h3>{mode === 'create' ? 'Create your organisation' : 'Join your organisation'}</h3>
      <p className="sharing-notice">Members of the same organisation can view each other’s profile name, department, projects, certificates, and attached files. Email addresses and phone numbers stay private.</p>
      {mode === 'create' ? <Field label="Organisation name"><input autoFocus required minLength={2} maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Design Society" /></Field> : <Field label="Invite code"><input autoFocus required maxLength={64} value={code} onChange={e => setCode(e.target.value)} placeholder="Ask an owner or administrator for a code" /></Field>}
      <div className="form-actions"><button type="button" disabled={busy} className="button button-secondary" onClick={() => setMode('')}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'create' ? 'Create organisation' : 'Join organisation'}</button></div>
    </form>}
  </section>
}
