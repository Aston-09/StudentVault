import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { VerificationBadge } from './VerificationBadge'
import { organisationRequest } from '../lib/organisations'

export default function JoinOrganisationByName({ joinedOrgIds, onClose, onJoined }) {
  const dialogRef = useRef(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [joiningId, setJoiningId] = useState(null)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    dialog.querySelector('input')?.focus()
    return () => dialog.close()
  }, [])

  useEffect(() => {
    const name = query.trim()
    if (name.length < 2) return
    let active = true
    const timer = setTimeout(() => {
      organisationRequest('search_organisations', { search_name: name })
        .then(data => { if (active) { setResults(data); setLoading(false) } })
        .catch(err => { if (active) { setError(err.message); setLoading(false) } })
    }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [query])

  async function join(org) {
    setJoiningId(org.id)
    setError('')
    try {
      await organisationRequest('join_organisation_by_id', { org_id: org.id })
      await onJoined(org.name)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setJoiningId(null)
    }
  }

  return <dialog ref={dialogRef} className="organisation-search-dialog" aria-labelledby="organisation-search-title" onCancel={event => { event.preventDefault(); onClose() }} onClick={event => {
    if (event.target !== dialogRef.current) return
    const rect = dialogRef.current.getBoundingClientRect()
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose()
  }}>
    <div className="organisation-search-header">
      <div><h2 id="organisation-search-title">Find an organisation</h2><p>Search by name, then choose the organisation you want to join.</p></div>
      <button type="button" className="icon-button" aria-label="Close search" onClick={onClose}><X size={20} /></button>
    </div>
    <label className="organisation-search-input">
      <Search size={19} aria-hidden="true" />
      <span className="sr-only">Organisation name</span>
      <input autoFocus value={query} maxLength={80} placeholder="Type an organisation name" onChange={event => {
        setQuery(event.target.value); setResults([]); setError(''); setLoading(event.target.value.trim().length >= 2)
      }} />
    </label>
    <div className="organisation-search-results" aria-live="polite">
      {error && <p className="feedback feedback-error" role="alert">{error}</p>}
      {query.trim().length < 2 ? <p className="field-hint">Enter at least 2 characters to search.</p>
        : loading ? <p className="field-hint" role="status">Searching organisations…</p>
          : !error && results.length === 0 ? <p className="field-hint">No organisations match “{query.trim()}”. Try another name.</p>
            : <ul>{results.map(org => <li key={org.id}>
              <div className="organisation-search-details">
                <strong>{org.name}</strong>
                <div><VerificationBadge status={org.verification_status} size="small" /><span>{org.member_count} {org.member_count === 1 ? 'member' : 'members'}</span></div>
              </div>
              <button type="button" className="button button-secondary" disabled={joiningId !== null || joinedOrgIds.includes(org.id)} onClick={() => join(org)}>{joinedOrgIds.includes(org.id) ? 'Joined' : joiningId === org.id ? 'Joining…' : 'Join'}</button>
            </li>)}</ul>}
    </div>
  </dialog>
}
