import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { ArrowLeft, Building2, Copy, Download, ExternalLink, FileCheck2, Globe, Settings2, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react'
import { Field, PageHeader } from '../components/UI'
import OrganisationHub from '../components/OrganisationHub'
import OrganisationGroups from '../components/OrganisationGroups'
import { DomainStatusBadge, IdentityStatusBadge, VerificationBadge } from '../components/VerificationBadge'
import { formatOrgType } from '../lib/domain'
import { organisationRequest } from '../lib/organisations'
import { supabase } from '../lib/supabase'
import { previewMode } from '../lib/preview'
import { useAuth } from '../contexts/AuthContext'

export default function Organisations() {
  const { orgId, groupId, memberId } = useParams()
  const navigate = useNavigate()
  const { pathname, state } = useLocation()
  const setOrganisationTrail = useOutletContext()
  const isManage = pathname.replace(/\/$/, '').endsWith('/manage')
  const fromManage = state?.from === 'manage'
  const orgPath = '/organisations/' + orgId
  const backPath = isManage ? orgPath : groupId || memberId ? fromManage ? orgPath + '/manage' : orgPath : '/organisations'
  const { user } = useAuth()
  const [org, setOrg] = useState(null)
  const [members, setMembers] = useState([])
  const [invitations, setInvitations] = useState([])
  const [portfolio, setPortfolio] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const selected = members.find(member => member.student_id === memberId)
  const [nameDraft, setNameDraft] = useState(null)
  const orgName = nameDraft && nameDraft.orgId === orgId ? nameDraft.value : org?.name || ''
  const [memberEmail, setMemberEmail] = useState('')
  const [inviteBy, setInviteBy] = useState('email')
  const [memberRole, setMemberRole] = useState('member')
  const [deleteName, setDeleteName] = useState('')
  const [groupTrail, setGroupTrail] = useState(null)
  useEffect(() => {
    const items = [{ name: 'Organisations', path: '/organisations' }]
    if (orgId) items.push({ name: org?.id === orgId ? org.name : 'Organisation', path: '/organisations/' + orgId })
    if (isManage) items.push({ name: 'Manage organisation' })
    if (fromManage && (groupId || memberId)) items.push({ name: 'Manage organisation', path: orgPath + '/manage' })
    if (groupId) {
      items.push({ name: 'Groups', path: fromManage ? orgPath + '/manage' : orgPath })
      items.push({ name: groupTrail?.id === groupId ? groupTrail.name : 'Group' })
      if (groupTrail?.id === groupId && groupTrail.member) {
        items[items.length - 1].back = groupTrail.back
        items.push({ name: groupTrail.member })
      }
    }
    if (memberId) items.push({ name: selected ? selected.first_name + ' ' + selected.last_name : 'Member info' })
    setOrganisationTrail({ pathname, items })
  }, [pathname, orgId, org?.id, org?.name, isManage, fromManage, orgPath, groupId, groupTrail, memberId, selected, setOrganisationTrail])
  useEffect(() => {
    if (!orgId) return
    let active = true
    setLoading(true); setError(''); setPortfolio(null)
    Promise.all([organisationRequest('my_organisations'), organisationRequest('organisation_directory', { org_id: orgId })])
      .then(async ([orgs, people]) => {
        const found = orgs.find(o => o.id === orgId)
        const pending = found && ['owner', 'administrator'].includes(found.role) ? await organisationRequest('organisation_invitations', { org_id: orgId }) : []
        if (active) { setOrg(found); setMembers(people); setInvitations(pending) }
      })
      .catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [orgId, version])
  useEffect(() => {
    if (!selected) return
    let active = true
    setPortfolio(null); setError('')
    organisationRequest('member_portfolio', { target: selected.student_id }).then(data => { if (active) setPortfolio(data) }).catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [selected])
  async function action(name, args) {
    setBusy(true); setError(''); setNotice('')
    try { await organisationRequest(name, args); setVersion(v => v + 1); setNotice('Organisation updated.'); return true }
    catch (e) { setError(e.message); return false } finally { setBusy(false) }
  }
  async function saveName(event) {
    event.preventDefault()
    if (orgName.trim() === org.name) return
    await action('rename_organisation', { org_id: orgId, org_name: orgName })
  }
  async function addMember(event) {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      await organisationRequest(inviteBy === 'email' ? 'invite_organisation_member' : 'invite_organisation_member_by_id', { org_id: orgId, [inviteBy === 'email' ? 'member_email' : 'member_code']: memberEmail.trim(), member_role: memberRole })
      setMemberEmail(''); setMemberRole('member'); setVersion(v => v + 1); setNotice('Invitation created. They can accept it from Organisations.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function deleteOrganisation() {
    if (deleteName !== org.name) return
    setBusy(true); setError('')
    try { await organisationRequest('delete_organisation', { org_id: orgId }); navigate('/organisations', { replace: true }) }
    catch (e) { setError(e.message); setBusy(false) }
  }
  async function openFile(path) {
    setError('')
    try {
      const { data, error: fileError } = await supabase.storage.from('student-files').createSignedUrl(path, 60)
      if (fileError) throw fileError
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
    } catch (e) { setError(e.message) }
  }
  if (!orgId) return <div className="page"><PageHeader title="Organisations" description="A shared space for the work you’re proud of." /><OrganisationHub /></div>
  return <div className="page">
    <Link className="button button-secondary organisation-back" to={backPath}><ArrowLeft size={17} />{groupId ? 'Back to groups' : fromManage && memberId ? 'Back to management' : isManage || memberId ? 'Back to organisation' : 'All organisations'}</Link>
    {!groupId && <PageHeader title={isManage ? 'Manage ' + (org?.name || 'Organisation') : selected ? selected.first_name + ' ' + selected.last_name : org?.name || 'Organisation'} description={isManage ? 'Groups, invitations and membership.' : memberId ? 'Projects and certificates shared with this organisation.' : 'Explore the people and work in your organisation.'}>
      {org && !isManage && !groupId && !memberId && ['owner', 'administrator'].includes(org.role) && <Link className="button button-secondary" to={'/organisations/' + orgId + '/manage'}><Settings2 size={17} />Manage organisation</Link>}
    </PageHeader>}
    {error && <div className="feedback feedback-error" role="alert"><span>{error}</span><button className="button button-text" onClick={() => setVersion(v => v + 1)}>Retry</button></div>}
    {notice && <p className="feedback" role="status">{notice}</p>}
    {loading ? <p role="status">Loading organisation…</p> : !org ? <p className="field-hint">Join this organisation to view its members.</p> : isManage && !['owner', 'administrator'].includes(org.role) ? <p className="field-hint">Only organisation owners and administrators can manage this space.</p> : <>
      {!isManage && !groupId && !memberId && (
        <>
          <div className="organisation-toolbar">
            <VerificationBadge status={org.verification_status} />
            {org.organisation_type && <span className="tag">{formatOrgType(org.organisation_type)}</span>}
            {['owner', 'administrator'].includes(org.role) && org.website_domain && <span className="tag">{org.website_domain}</span>}
            <span className="tag">Your role: {org.role}</span>
            <Link className="button button-text" to={`/organisations/${orgId}/profile`}>
              <Building2 size={15} />
              Organisation profile
            </Link>
            {['owner', 'administrator'].includes(org.role) && <Link className="button button-text" to={`/organisations/${orgId}/verification-status`}>
              <ShieldCheck size={15} />
              Verification status
            </Link>}
            {org.role !== 'owner' && <button className="button button-text" disabled={busy} onClick={async () => { if (confirm('Leave this organisation? Its members will no longer have access through this organisation.') && await action('manage_organisation_member', { org_id: orgId, target: user.id, new_role: null })) navigate('/organisations', { replace: true }) }}>Leave organisation</button>}
          </div>
          {['owner', 'administrator'].includes(org.role) && (
            <section className="organisation-grid org-verification-cards" aria-label="Verification controls">
              <div className="panel organisation-panel">
                <Globe size={22} strokeWidth={1.4} />
                <h3>Domain ownership</h3>
                <p>
                  {org.website_domain
                    ? <>Official domain: <code>{org.website_domain}</code></>
                    : 'Add your official domain and verify DNS TXT ownership.'}
                </p>
                <DomainStatusBadge status={org.domain_status} />
                <Link className="button button-secondary" to={`/organisations/${orgId}/verify-domain`}>
                  {org.domain_verified ? 'Domain settings' : 'Verify domain'}
                </Link>
              </div>
              <div className="panel organisation-panel">
                <FileCheck2 size={22} strokeWidth={1.4} />
                <h3>Identity verification</h3>
                <p>Submit official institutional or company registration documents for Student Vault review.</p>
                <IdentityStatusBadge status={org.identity_status} />
                <Link className="button button-secondary" to={`/organisations/${orgId}/verify-identity`}>
                  {org.identity_status === 'rejected'
                    ? 'Resubmit identity'
                    : org.identity_status === 'not_submitted'
                      ? 'Submit identity'
                      : 'View identity review'}
                </Link>
              </div>
            </section>
          )}
        </>
      )}
      {isManage && <OrganisationGroups key={'manage-' + orgId} orgId={orgId} orgRole={org.role} members={members} userId={user.id} mode="manage" />}
      {isManage && <section id="organisation-management" className="panel organisation-management" aria-label="Manage organisation">
        <div className="collection-heading"><h2>Manage organisation</h2><span>Invite and organise your people.</span></div>
        {org.role === 'owner' && <form className="organisation-management-form" onSubmit={saveName}><Field label="Organisation name"><input required minLength={2} maxLength={80} value={orgName} onChange={e => setNameDraft({ orgId, value: e.target.value })} /></Field><button className="button button-secondary" disabled={busy || orgName.trim() === org.name}>Save name</button></form>}
        <form className="organisation-management-form" onSubmit={addMember}><Field label="Find member by"><select value={inviteBy} onChange={e => { setInviteBy(e.target.value); setMemberEmail('') }}><option value="email">Email</option><option value="id">Student ID</option></select></Field><Field label={inviteBy === 'email' ? 'Email address' : '8-digit Student ID'} hint="They need an existing Student Vault account and must accept before their work is shared."><input type={inviteBy === 'email' ? 'email' : 'text'} required inputMode={inviteBy === 'id' ? 'numeric' : undefined} pattern={inviteBy === 'id' ? '[0-9]{8}' : undefined} maxLength={inviteBy === 'id' ? 8 : undefined} value={memberEmail} onChange={e => setMemberEmail(e.target.value)} placeholder={inviteBy === 'email' ? 'student@university.edu' : '12345678'} /></Field>{org.role === 'owner' && <Field label="Role"><select value={memberRole} onChange={e => setMemberRole(e.target.value)}><option value="member">Member</option><option value="administrator">Administrator</option></select></Field>}<button className="button button-primary" disabled={busy}><UserPlus size={16} />Invite member</button></form>
        {invitations.length > 0 && <div className="organisation-pending"><h3>Pending invitations</h3>{invitations.map(invitation => <div className="organisation-pending-row" key={invitation.student_id}><span>{invitation.email}<small>{invitation.role}</small></span><button className="button button-text" disabled={busy} onClick={() => action('cancel_organisation_invitation', { org_id: orgId, target: invitation.student_id })}>Cancel</button></div>)}</div>}
        {org.invite_code && <div className="organisation-invite"><div><strong>Invite code</strong><p>Share this code so students can join themselves.</p></div><code>{org.invite_code}</code><button className="button button-secondary" onClick={async () => { try { await navigator.clipboard.writeText(org.invite_code); setNotice('Invite code copied.') } catch { setError('Copy failed. Your invite code is ' + org.invite_code) } }}><Copy size={16} />Copy</button><button className="button button-text" disabled={busy} onClick={() => { if (confirm('Reset the invite code? The previous code will stop working.')) action('rotate_organisation_invite', { org_id: orgId }) }}>Reset code</button></div>}
        {org.role === 'owner' && <div className="organisation-delete"><div><h3>Delete organisation</h3><p>This removes the shared space and all memberships. Members’ own projects and certificates stay in their accounts.</p></div><Field label="Type the organisation name to confirm"><input value={deleteName} onChange={e => setDeleteName(e.target.value)} autoComplete="off" /></Field><button className="button button-danger" disabled={busy || deleteName !== org.name} onClick={deleteOrganisation}><Trash2 size={16} />Delete organisation</button></div>}
      </section>}
      {!isManage && !memberId && <OrganisationGroups key={groupId || 'overview'} orgId={orgId} orgName={org.name} orgRole={org.role} members={members} userId={user.id} mode={groupId ? 'detail' : 'overview'} groupId={groupId} onTrailChange={setGroupTrail} />}
      {!groupId && !memberId && <><div className="collection-heading"><h2>{isManage ? 'Manage members' : 'Organisation members'}</h2><span>{isManage ? 'Change roles or remove members.' : 'Full portfolios shared with the organisation.'}</span></div>
      <div className="member-list">{members.map(member => <article className="member-row" key={member.student_id}>
        <Link className="member-profile-link" to={'/organisations/' + orgId + '/members/' + member.student_id} state={isManage ? { from: 'manage' } : undefined}><span className="avatar avatar-small">{member.first_name[0]}{member.last_name[0]}</span><span><strong>{member.first_name} {member.last_name}</strong><small>{member.department || 'Student'}</small></span></Link>
        <span className="tag">{member.role}</span>
        {isManage && org.role === 'owner' && member.role !== 'owner' && <select aria-label={'Role for ' + member.first_name + ' ' + member.last_name} disabled={busy} value={member.role} onChange={e => action('manage_organisation_member', { org_id: orgId, target: member.student_id, new_role: e.target.value })}><option value="member">Member</option><option value="administrator">Administrator</option></select>}
        {isManage && (org.role === 'owner' || (org.role === 'administrator' && member.role === 'member')) && member.student_id !== user.id && member.role !== 'owner' && <button className="icon-button danger" disabled={busy} aria-label={'Remove ' + member.first_name} onClick={() => { if (confirm('Remove this member from the organisation?')) action('manage_organisation_member', { org_id: orgId, target: member.student_id, new_role: null }) }}><X size={17} /></button>}
      </article>)}</div></>}
      {memberId && !selected && <p className="field-hint">This member is not in the organisation.</p>}
      {selected && <section className="member-portfolio" aria-label="Member portfolio">
        <div className="collection-heading"><h2>{selected.first_name} {selected.last_name}’s portfolio</h2></div>
        {previewMode && <p className="field-hint">Sample portfolio · preview content</p>}
        {!portfolio ? <p role="status">{error ? 'Portfolio unavailable.' : 'Loading portfolio…'}</p> : <div className="organisation-grid">{['projects','certificates'].map(kind => <section className="panel organisation-panel" key={kind}><h3>{kind === 'projects' ? 'Projects' : 'Certificates'} <span className="collection-count">{portfolio[kind].length}</span></h3>
          {portfolio[kind].length ? portfolio[kind].map(record => <article className="shared-record" key={record.project_id || record.certificate_id}><h4>{record.title}</h4><p>{record.issuer || record.description}</p>{record.category_name && <span className="tag">{record.category_name}</span>}<div className="project-links">{record.project_url && /^https?:\/\//i.test(record.project_url) && <a className="button button-secondary" href={record.project_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />Visit project</a>}<button className="button button-text" disabled={previewMode || !record.file_path} onClick={() => openFile(record.file_path)}><Download size={16} />View {kind === 'projects' ? 'project file' : 'certificate'}</button></div></article>) : <p>No {kind} shared yet.</p>}
        </section>)}</div>}
      </section>}
    </>}
  </div>
}
