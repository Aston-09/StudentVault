import { useEffect, useMemo, useState } from 'react'
import { Download, ExternalLink, Plus, X } from 'lucide-react'
import { Field } from './UI'
import { organisationRequest } from '../lib/organisations'
import { supabase } from '../lib/supabase'
import { previewMode, previewCertificates, previewProjects } from '../lib/preview'

export default function OrganisationGroups({ orgId, orgRole, members, userId }) {
  const canManage = ['owner', 'administrator'].includes(orgRole)
  const [groups, setGroups] = useState([])
  const [activeId, setActiveId] = useState(null)
  const active = useMemo(() => groups.find(group => group.id === activeId), [groups, activeId])
  const [directory, setDirectory] = useState([])
  const [myItems, setMyItems] = useState({ certificates: [], projects: [] })
  const [certificateIds, setCertificateIds] = useState([])
  const [projectIds, setProjectIds] = useState([])
  const [viewing, setViewing] = useState(null)
  const [portfolio, setPortfolio] = useState(null)
  const [name, setName] = useState('')
  const [headId, setHeadId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let current = true
    organisationRequest('organisation_groups', { org_id: orgId })
      .then(data => { if (current) { setGroups(data); setLoading(false) } })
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
    const people = active.my_role || canManage ? organisationRequest('organisation_group_directory', { group_id: active.id }) : Promise.resolve([])
    Promise.all([people, own, items])
      .then(([people, shared, collection]) => {
        if (!current) return
        setDirectory(people)
        setMyItems(collection)
        setCertificateIds((shared?.certificates || []).map(item => item.certificate_id))
        setProjectIds((shared?.projects || []).map(item => item.project_id))
      })
      .catch(e => { if (current) setError(e.message) })
    return () => { current = false }
  }, [active, canManage, userId, version])

  useEffect(() => {
    if (!active || !viewing) return
    let current = true
    organisationRequest('group_portfolio', { group_id: active.id, target: viewing.student_id })
      .then(data => { if (current) setPortfolio(data) })
      .catch(e => { if (current) setError(e.message) })
    return () => { current = false }
  }, [active, viewing])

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
    const response = await perform('create_organisation_group', { org_id: orgId, group_name: name, head_id: headId }, 'Group created.')
    if (response?.ok) { setName(''); setHeadId(''); setDirectory([]); setViewing(null); setPortfolio(null); setActiveId(response.value) }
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

  return <section className="organisation-groups" aria-label="Groups">
    <div className="collection-heading"><h2>Groups</h2><span>Focused spaces within your organisation.</span></div>
    {error && <div className="feedback feedback-error" role="alert"><span>{error}</span><button className="button button-text" onClick={() => { setError(''); setVersion(value => value + 1) }}>Retry</button></div>}
    {notice && <p className="feedback" role="status">{notice}</p>}
    {canManage && <form className="panel group-create" onSubmit={createGroup}>
      <Field label="Group name"><input required minLength={2} maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Robotics" /></Field>
      <Field label="Group Head" hint="Choose an existing organisation member."><select required value={headId} onChange={event => setHeadId(event.target.value)}><option value="">Select a member</option>{members.map(member => <option key={member.student_id} value={member.student_id}>{member.first_name} {member.last_name}</option>)}</select></Field>
      <button className="button button-primary" disabled={busy}><Plus size={16} />Create group</button>
    </form>}
    {loading ? <p role="status">Loading groups…</p> : groups.length ? <div className="group-list">{groups.map(group => <button type="button" className="group-list-item" aria-pressed={activeId === group.id} key={group.id} onClick={() => { setError(''); setNotice(''); setDirectory([]); setViewing(null); setPortfolio(null); setActiveId(group.id) }}>
      <span><strong>{group.name}</strong><small>Group Head: {group.head_name || 'Not assigned'} · {group.member_count} {group.member_count === 1 ? 'member' : 'members'}</small></span>
      <span className="tag">{group.my_role === 'group_head' ? 'Group Head' : group.my_role || 'Open group'}</span>
    </button>)}</div> : <p className="field-hint">No groups yet. Organisation admins can create the first one.</p>}
    {active && <div className="panel group-detail">
      <div className="group-detail-heading"><div><h3>{active.name}</h3><p>Only work selected for this group appears below. Organisation-wide sharing remains available in the main directory.</p></div><button className="icon-button" aria-label="Close group" onClick={() => setActiveId(null)}><X size={18} /></button></div>
      <div className="group-actions">
        {!active.my_role && <button className="button button-primary" disabled={busy} onClick={() => perform('join_organisation_group', { group_id: active.id }, 'You joined the group. Choose what to share below.')}>Join group</button>}
        {active.my_role === 'member' && <button className="button button-text" disabled={busy} onClick={() => perform('leave_organisation_group', { group_id: active.id }, 'You left the group; your group shares were removed.')}>Leave group</button>}
        {canManage && <><Field label="Group Head"><select value={active.head_id || ''} disabled={busy} onChange={event => perform('assign_group_head', { group_id: active.id, target: event.target.value }, 'Group Head updated.')}><option value="">Select a member</option>{members.map(member => <option key={member.student_id} value={member.student_id}>{member.first_name} {member.last_name}</option>)}</select></Field><button className="button button-danger" disabled={busy} onClick={() => { if (confirm('Delete this group and its selected shares?')) perform('delete_organisation_group', { group_id: active.id }, 'Group deleted.').then(response => { if (response?.ok) setActiveId(null) }) }}>Delete group</button></>}
      </div>
      {active.my_role && <form className="group-share" onSubmit={event => { event.preventDefault(); perform('set_group_shares', { group_id: active.id, certificate_ids: certificateIds, project_ids: projectIds }, 'Your group sharing was saved.') }}>
        <h4>What you share with this group</h4><p>Select items from your collection. You can change this anytime.</p>
        <div className="group-share-columns">{[['Certificates', myItems.certificates, 'certificate_id', certificateIds, setCertificateIds], ['Projects', myItems.projects, 'project_id', projectIds, setProjectIds]].map(([label, items, key, values, setValues]) => <fieldset key={label}><legend>{label}</legend>{items.length ? items.map(item => <label className="group-share-option" key={item[key]}><input type="checkbox" checked={values.includes(item[key])} onChange={() => toggleId(item[key], values, setValues)} /><span>{item.title}</span></label>) : <p>No {label.toLowerCase()} in your collection yet.</p>}</fieldset>)}</div>
        <button className="button button-secondary" disabled={busy}>Save group sharing</button>
      </form>}
      {(active.my_role || canManage) && <div className="group-directory"><h4>Group members</h4>{directory.length ? directory.map(member => <div className="group-member" key={member.student_id}><span><strong>{member.first_name} {member.last_name}</strong><small>{member.role === 'group_head' ? 'Group Head' : 'Member'} · {member.department || 'Student'}</small></span>{(canManage || active.my_role === 'group_head' || member.student_id === userId) && <button className="button button-text" onClick={() => { setError(''); setPortfolio(null); setViewing(member) }}>View shared work</button>}</div>) : <p className="field-hint">No members yet.</p>}</div>}
      {viewing && <div className="group-portfolio"><div className="group-detail-heading"><h4>{viewing.first_name} {viewing.last_name}’s group work</h4><button className="icon-button" aria-label="Close shared work" onClick={() => setViewing(null)}><X size={18} /></button></div>
        {!portfolio ? <p role="status">Loading selected work…</p> : <div className="group-share-columns">{['certificates', 'projects'].map(kind => <div key={kind}><h5>{kind === 'certificates' ? 'Certificates' : 'Projects'}</h5>{portfolio[kind].length ? portfolio[kind].map(item => <article className="shared-record" key={item.certificate_id || item.project_id}><strong>{item.title}</strong><p>{item.issuer || item.description}</p><div className="project-links">{item.project_url && /^https?:\/\//i.test(item.project_url) && <a className="button button-text" href={item.project_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />Visit project</a>}{item.file_path && <button className="button button-text" disabled={previewMode} onClick={() => openFile(item.file_path)}><Download size={16} />View file</button>}</div></article>) : <p className="field-hint">Nothing selected yet.</p>}</div>)}</div>}
      </div>}
    </div>}
  </section>
}
