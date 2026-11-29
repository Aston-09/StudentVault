import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Building2, Plus, Users } from 'lucide-react'
import { Field } from './UI'
import { VerificationBadge } from './VerificationBadge'
import { formatOrgType } from '../lib/domain'
import { organisationRequest } from '../lib/organisations'
import { previewMode } from '../lib/preview'
import JoinOrganisationByName from './JoinOrganisationByName'

export default function OrganisationHub({ compact = false }) {
  const [orgs, setOrgs] = useState([])
  const [invitations, setInvitations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [searchParams] = useSearchParams()
  const [joinOpen, setJoinOpen] = useState(searchParams.get('action') === 'join')
  const [nameOpen, setNameOpen] = useState(false)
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
  async function submitJoin(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      await organisationRequest('join_organisation', { code })
      setJoinOpen(false); setCode(''); await load()
      setNotice('You’ve joined the organisation.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function joinedByName(name) {
    await load()
    setNotice(`You’ve joined ${name}.`)
  }
  return <section className="organisation-hub" aria-label="Organisations">
    <div className="collection-heading"><h2>Your organisations</h2>{compact && <Link className="button button-text" to="/organisations">Manage organisations</Link>}</div>
    {error && <div className="feedback feedback-error" role="alert"><span>{error}</span><button className="button button-text" onClick={load}>Retry</button></div>}
    {notice && <p className="feedback" role="status">{notice}</p>}
    {invitations.length > 0 && <div className="organisation-invitations"><h3>Invitations for you</h3>{invitations.map(invitation => <div className="organisation-invitation" key={invitation.organisation_id}><div><strong>{invitation.organisation_name}</strong><small>Invited as {invitation.role} · Accept to share your portfolio with this organisation.</small></div><button className="button button-secondary" disabled={busy} onClick={() => respond(invitation.organisation_id, false)}>Decline</button><button className="button button-primary" disabled={busy} onClick={() => respond(invitation.organisation_id, true)}>Accept invitation</button></div>)}</div>}
    <div className="organisation-grid">
      <div className="panel organisation-panel">
        <Building2 size={24} strokeWidth={1.4} /><h3>Your organisation</h3>
        {loading ? <p role="status">Loading organisations…</p> : orgs.length ? <ul className="organisation-list">{orgs.map(org => <li key={org.id}><Link className="organisation-list-main" to={'/organisations/' + org.id}><span>{org.name}<small>{org.organisation_type ? `${formatOrgType(org.organisation_type)} · ` : ''}{['owner', 'administrator'].includes(org.role) && org.website_domain ? `${org.website_domain} · ` : ''}{org.member_count} {org.member_count === 1 ? 'member' : 'members'}</small></span><span className="org-list-badges"><VerificationBadge status={org.verification_status} size="small" /><span className="tag">{org.role}</span></span></Link></li>)}</ul> : <p>Register an official College / University or Company space.</p>}
        <Link className="button button-secondary" to="/organisations/register"><Plus size={16} />Register organisation</Link>
      </div>
      <div className="panel organisation-panel">
        <Users size={24} strokeWidth={1.4} /><h3>Join an organisation</h3><p>Connect with your college or company by name or invite code to share your portfolio.</p>
        <div className="organisation-join-actions"><button className="button button-secondary" onClick={() => { setJoinOpen(v => !v); setNotice('') }} aria-expanded={joinOpen}>Enter invite code</button><button className="button button-secondary" onClick={() => { setNameOpen(true); setNotice('') }}>Search by name</button></div>
        {previewMode && <span className="field-hint">Try the sample code: studentvault-demo</span>}
      </div>
    </div>
    {joinOpen && <form className="panel form-panel organisation-form" onSubmit={submitJoin}>
      <h3>Join your organisation</h3>
      <p className="sharing-notice">Members of the same organisation can view each other’s profile name, department, projects, certificates, and attached files. Email addresses and phone numbers stay private.</p>
      <Field label="Invite code"><input autoFocus required maxLength={64} value={code} onChange={e => setCode(e.target.value)} placeholder="Ask an owner or administrator for a code" /></Field>
      <div className="form-actions"><button type="button" disabled={busy} className="button button-secondary" onClick={() => setJoinOpen(false)}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? 'Please wait…' : 'Join organisation'}</button></div>
    </form>}
    {nameOpen && <JoinOrganisationByName joinedOrgIds={orgs.map(org => org.id)} onClose={() => setNameOpen(false)} onJoined={joinedByName} />}
  </section>
}
