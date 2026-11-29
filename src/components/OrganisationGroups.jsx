import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, Download, ExternalLink, Plus } from 'lucide-react'
import { Field } from './UI'
import { organisationRequest } from '../lib/organisations'
import { supabase } from '../lib/supabase'
import { previewMode, previewCertificates, previewProjects } from '../lib/preview'

export default function OrganisationGroups({ orgId, orgName, orgRole, members, userId, mode, groupId, onTrailChange }) {
  const navigate = useNavigate()
  const canManage = ['owner', 'administrator'].includes(orgRole)
  const [groups, setGroups] = useState([])
  const active = groups.find(group => group.id === groupId)
  const [myInvitations, setMyInvitations] = useState([])
  const [pending, setPending] = useState([])
  const [inviteeId, setInviteeId] = useState('')
  const [descriptionDraft, setDescriptionDraft] = useState('')
  const [editingDescription, setEditingDescription] = useState(false)
  const [directory, setDirectory] = useState([])
  const [rosterLoading, setRosterLoading] = useState(true)
  const [myItems, setMyItems] = useState({ certificates: [], projects: [] })
  const [certificateIds, setCertificateIds] = useState([])
  const [projectIds, setProjectIds] = useState([])
  const [viewing, setViewing] = useState(null)
  const [portfolio, setPortfolio] = useState(null)
  const [name, setName] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [headId, setHeadId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (mode === 'detail') onTrailChange?.({ id: groupId, name: active?.name || 'Group', member: viewing ? viewing.first_name + ' ' + viewing.last_name : null, back: () => setViewing(null) })
  }, [mode, groupId, active?.name, viewing, onTrailChange])

  useEffect(() => {
    let current = true
    Promise.all([organisationRequest('organisation_groups', { org_id: orgId }), organisationRequest('my_group_invitations', { org_id: orgId })])
      .then(([data, invitations]) => { if (current) { setGroups(data); setMyInvitations(invitations); setLoading(false) } })
      .catch(e => { if (current) { setError(e.message); setLoading(false) } })
    return () => { current = false }
  }, [orgId, version])

  useEffect(() => {
    if (!active) return
    let current = true
    const own = active.my_role ? organisationRequest('group_portfolio', { group_id: active.id, target: userId }) : Promise.resolve(null)
    const items = active.my_role ? (previewMode
      ? Promise.resolve({ certificates: previewCertificates, projects: previewProjects })
      : Promise.all([
        supabase.from('certificate').select('certificate_id,title').order('title'),
        supabase.from('project').select('project_id,title').order('title')
      ]).then(([certificates, projects]) => {
        if (certificates.error || projects.error) throw certificates.error || projects.error
        return { certificates: certificates.data || [], projects: projects.data || [] }
      })) : Promise.resolve({ certificates: [], projects: [] })
    const people = organisationRequest('organisation_group_directory', { group_id: active.id })
    const invites = canManage ? organisationRequest('organisation_group_invitations', { group_id: active.id }) : Promise.resolve([])
    Promise.all([people, own, items, invites])
      .then(([people, shared, collection, invitations]) => {
        if (!current) return
        setDirectory(people)
        setPending(invitations)
        setMyItems(collection)
        setCertificateIds((shared?.certificates || []).map(item => item.certificate_id))
        setProjectIds((shared?.projects || []).map(item => item.project_id))
      })
      .catch(e => { if (current) setError(e.message) })
      .finally(() => { if (current) setRosterLoading(false) })
    return () => { current = false }
  }, [active, canManage, userId, version])

  useEffect(() => {
    if (!active || !viewing || viewing.student_id === userId) return
    let current = true
    organisationRequest('group_portfolio', { group_id: active.id, target: viewing.student_id })
      .then(data => { if (current) setPortfolio(data) })
      .catch(e => { if (current) setError(e.message) })
    return () => { current = false }
  }, [active, viewing, userId])

  async function perform(name, args, message) {
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await organisationRequest(name, args)
      setVersion(value => value + 1)
      setNotice(message)
      return { ok: true, value: result }
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  async function createGroup(event) {
    event.preventDefault()
    const response = await perform('create_organisation_group', { org_id: orgId, group_name: name, head_id: headId, group_description: newDescription }, 'Group created.')
    if (response?.ok) { setName(''); setNewDescription(''); setHeadId(''); navigate('/organisations/' + orgId + '/groups/' + response.value, { state: { from: 'manage' } }) }
  }

  async function openFile(path) {
    try {
      const { data, error: fileError } = await supabase.storage.from('student-files').createSignedUrl(path, 60)
      if (fileError) throw fileError
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
    } catch (e) { setError(e.message) }
  }

  function toggleId(id, values, setValues) {
    setValues(values.includes(id) ? values.filter(value => value !== id) : [...values, id])
  }

  function personRow(member) {
    return <button type="button" className="group-name-button" key={member.student_id} onClick={() => { setError(''); setPortfolio(null); setViewing(member) }}>
      <span>{member.first_name} {member.last_name}</span><ChevronRight size={18} aria-hidden="true" />
    </button>
  }

  return <section className="organisation-groups" aria-label="Groups">
    {mode !== 'detail' && <div className="collection-heading"><h2>{mode === 'manage' ? 'Create and manage groups' : 'Groups'}</h2><span>Focused spaces within your organisation.</span></div>}
    {error && <div className="feedback feedback-error" role="alert"><span>{error}</span><button className="button button-text" onClick={() => { setError(''); setVersion(value => value + 1) }}>Retry</button></div>}
    {notice && <p className="feedback" role="status">{notice}</p>}
    {mode === 'overview' && myInvitations.length > 0 && <div className="organisation-invitations"><h3>Group invitations for you</h3>{myInvitations.map(invitation => <div className="organisation-invitation" key={invitation.group_id}><div><strong>{invitation.group_name}</strong><small>Accept to join and choose what to share.</small></div><button className="button button-secondary" disabled={busy} onClick={() => perform('respond_group_invitation', { group_id: invitation.group_id, accept_invite: false }, 'Invitation declined.')}>Decline</button><button className="button button-primary" disabled={busy} onClick={() => perform('respond_group_invitation', { group_id: invitation.group_id, accept_invite: true }, 'You joined the group.')}>Accept invitation</button></div>)}</div>}
    {mode === 'manage' && canManage && <form className="panel group-create" onSubmit={createGroup}>
      <Field label="Group name"><input required minLength={2} maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Robotics" /></Field>
      <Field label="Group description"><textarea required minLength={2} maxLength={600} rows={3} value={newDescription} onChange={event => setNewDescription(event.target.value)} placeholder="What will this group work on?" /></Field>
      <Field label="Group Head" hint="Choose an existing organisation member."><select required value={headId} onChange={event => setHeadId(event.target.value)}><option value="">Select a member</option>{members.map(member => <option key={member.student_id} value={member.student_id}>{member.first_name} {member.last_name}</option>)}</select></Field>
      <button className="button button-primary" disabled={busy}><Plus size={16} />Create group</button>
    </form>}
    {mode !== 'detail' && (loading ? <p role="status">Loading groups…</p> : groups.length ? <div className="group-list">{groups.map(group => <div className="group-list-item" key={group.id}>
      <Link className="group-list-main" to={'/organisations/' + orgId + '/groups/' + group.id} state={mode === 'manage' ? { from: 'manage' } : undefined}><strong>{group.name}</strong><small>Group Head: {group.head_name || 'Not assigned'} · {group.member_count} {group.member_count === 1 ? 'member' : 'members'}</small></Link>
      {mode === 'overview' && !group.my_role ? <button className="button button-primary" disabled={busy} onClick={() => perform('join_organisation_group', { group_id: group.id }, 'You joined the group. Choose what to share inside it.')}>Join group</button> : <span className="tag">{group.my_role === 'group_head' ? 'Group Head' : group.my_role || 'Open group'}</span>}
    </div>)}</div> : <p className="field-hint">No groups yet. Organisation admins can create the first one.</p>)}
    {mode === 'detail' && loading && <p role="status">Loading group…</p>}
    {mode === 'detail' && !loading && !active && <p className="field-hint">This group is unavailable.</p>}
    {mode === 'detail' && active && <>
      <header className="group-home-intro">
        <h1>{active.name}</h1>
        <p className={active.description ? 'group-home-description' : 'group-home-description field-hint'}>{active.description || 'No description yet. The Group Head or an administrator can add one.'}</p>
        <div className="group-home-meta"><span>In {orgName}</span><span>{active.member_count} {active.member_count === 1 ? 'person' : 'people'}</span>{active.my_role && <span className="tag">{active.my_role === 'group_head' ? 'Group Head' : 'Member'}</span>}</div>
        {(canManage || active.my_role === 'group_head') && <button className="button button-secondary" aria-expanded={editingDescription} onClick={() => { setDescriptionDraft(active.description || ''); setEditingDescription(value => !value) }}>{editingDescription ? 'Cancel editing' : 'Edit description'}</button>}
        {editingDescription && <form className="group-description-form" onSubmit={event => { event.preventDefault(); perform('set_organisation_group_description', { group_id: active.id, group_description: descriptionDraft }, 'Group description saved.').then(response => { if (response?.ok) setEditingDescription(false) }) }}><Field label="Group description" hint="Tell members what this group does. Up to 600 characters."><textarea required minLength={2} maxLength={600} rows={4} value={descriptionDraft} onChange={event => setDescriptionDraft(event.target.value)} /></Field><button className="button button-primary" disabled={busy}>Save description</button></form>}
      </header>
      <div className="panel group-detail">
        {!viewing && <>
        <section className="group-roster" aria-label="Group people">
          <div className="collection-heading"><h2>Group Head</h2></div>
          {rosterLoading ? <p role="status">Loading members…</p> : directory.find(member => member.role === 'group_head') ? personRow(directory.find(member => member.role === 'group_head')) : <p className="field-hint">No Group Head is assigned.</p>}
          <div className="collection-heading"><h2>Members</h2></div>
          {rosterLoading ? <p role="status">Loading members…</p> : directory.some(member => member.role !== 'group_head') ? directory.filter(member => member.role !== 'group_head').map(member => personRow(member)) : <p className="field-hint">No other members yet. Organisation members can join this group.</p>}
        </section>
        {!active.my_role && <div className="group-actions">
          {!active.my_role && <button className="button button-primary" disabled={busy} onClick={() => perform('join_organisation_group', { group_id: active.id }, 'You joined the group. Choose what to share below.')}>Join group</button>}
        </div>}
        {active.my_role === 'member' && <details className="group-admin"><summary>Group options</summary><button className="button button-text" disabled={busy} onClick={() => perform('leave_organisation_group', { group_id: active.id }, 'You left the group; your group shares were removed.')}>Leave group</button></details>}
        {canManage && <details className="group-admin"><summary>Manage group</summary><div className="group-actions"><Field label="Group Head"><select value={active.head_id || ''} disabled={busy} onChange={event => perform('assign_group_head', { group_id: active.id, target: event.target.value }, 'Group Head updated.')}><option value="">Select a member</option>{members.map(member => <option key={member.student_id} value={member.student_id}>{member.first_name} {member.last_name}</option>)}</select></Field><button className="button button-danger" disabled={busy} onClick={() => { if (confirm('Delete this group and its selected shares?')) perform('delete_organisation_group', { group_id: active.id }, 'Group deleted.').then(response => { if (response?.ok) navigate('/organisations/' + orgId + '/manage') }) }}>Delete group</button></div><div className="group-directory"><h3>Invite organisation members</h3><p className="field-hint">Invited members can accept or decline. Anyone in the organisation can also join themselves.</p><form className="group-invite-form" onSubmit={event => { event.preventDefault(); perform('invite_organisation_group_member', { group_id: active.id, target: inviteeId }, 'Group invitation sent.').then(response => { if (response?.ok) setInviteeId('') }) }}><Field label="Member"><select required value={inviteeId} onChange={event => setInviteeId(event.target.value)}><option value="">Select a member</option>{members.filter(member => !directory.some(person => person.student_id === member.student_id) && !pending.some(invitation => invitation.student_id === member.student_id)).map(member => <option key={member.student_id} value={member.student_id}>{member.first_name} {member.last_name}</option>)}</select></Field><button className="button button-secondary" disabled={busy || !inviteeId}>Send invitation</button></form>{pending.length > 0 && <div className="organisation-pending"><h4>Pending group invitations</h4>{pending.map(invitation => <div className="organisation-pending-row" key={invitation.student_id}><span>{invitation.first_name} {invitation.last_name}</span><button className="button button-text" disabled={busy} onClick={() => perform('cancel_group_invitation', { group_id: active.id, target: invitation.student_id }, 'Group invitation cancelled.')}>Cancel</button></div>)}</div>}</div></details>}
        </>}
        {viewing && <div className="group-person-detail"><button className="button button-secondary organisation-back" onClick={() => setViewing(null)}><ArrowLeft size={17} />Back to group</button><h2>{viewing.student_id === userId ? 'Your group work' : viewing.first_name + ' ' + viewing.last_name + '’s group work'}</h2>
          {viewing.student_id === userId ? <form className="group-share" onSubmit={event => { event.preventDefault(); perform('set_group_shares', { group_id: active.id, certificate_ids: certificateIds, project_ids: projectIds }, 'Your group sharing was saved.') }}><p>Select the certificates and projects you want to show in this group.</p><div className="group-share-columns">{[['Certificates', myItems.certificates, 'certificate_id', certificateIds, setCertificateIds], ['Projects', myItems.projects, 'project_id', projectIds, setProjectIds]].map(([label, items, key, values, setValues]) => <fieldset key={label}><legend>{label}</legend>{items.length ? items.map(item => <label className="group-share-option" key={item[key]}><input type="checkbox" checked={values.includes(item[key])} onChange={() => toggleId(item[key], values, setValues)} /><span>{item.title}</span></label>) : <p>No {label.toLowerCase()} in your collection yet.</p>}</fieldset>)}</div><button className="button button-secondary" disabled={busy}>Save group sharing</button></form> : !portfolio ? <p role="status">{error ? 'Group work is unavailable. Try again.' : 'Loading selected work…'}</p> : <div className="group-share-columns">{['certificates', 'projects'].map(kind => <section key={kind}><h3>{kind === 'certificates' ? 'Certificates' : 'Projects'}</h3>{portfolio[kind].length ? portfolio[kind].map(item => <article className="shared-record" key={item.certificate_id || item.project_id}><strong>{item.title}</strong><p>{item.issuer || item.description}</p><div className="project-links">{item.project_url && /^https?:\/\//i.test(item.project_url) && <a className="button button-text" href={item.project_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />Visit project</a>}{item.file_path && <button className="button button-text" disabled={previewMode} onClick={() => openFile(item.file_path)}><Download size={16} />View file</button>}</div></article>) : <p className="field-hint">Nothing selected yet.</p>}</section>)}</div>}
        </div>}
      </div>
    </>}
  </section>
}
