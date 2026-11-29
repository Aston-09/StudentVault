import { useEffect, useState } from 'react'
import { AlertCircle, Check, Download, ExternalLink, ShieldAlert, ShieldCheck, ShieldOff, XCircle } from 'lucide-react'
import { Field, PageHeader } from '../components/UI'
import { DomainStatusBadge, IdentityStatusBadge, VerificationBadge } from '../components/VerificationBadge'
import { formatOrgType } from '../lib/domain'
import { getOrganisationFileUrl, organisationRequest } from '../lib/organisations'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'unverified', label: 'Unverified' },
  { id: 'verified', label: 'Verified' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'suspended', label: 'Suspended' },
]

export default function AdminVerifications() {
  const [data, setData] = useState(null)
  const [filter, setFilter] = useState('all')
  const [selectedId, setSelectedId] = useState(null)
  const [notesDraft, setNotesDraft] = useState('')
  const [approveManualDomain, setApproveManualDomain] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshIndex, setRefreshIndex] = useState(0)

  useEffect(() => {
    let active = true
    organisationRequest('admin_list_organisations')
      .then(res => {
        if (!active) return
        setData(res)
        setSelectedId(prev => prev || res.organisations?.[0]?.id || null)
      })
      .catch(err => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshIndex])

  const organisations = (data?.organisations || []).filter(org =>
    filter === 'all' ? true : org.verification_status === filter
  )
  const selected = (data?.organisations || []).find(org => org.id === selectedId) || organisations[0] || null
  const stats = data?.stats || { total: 0, verified: 0, pending: 0, rejected: 0, suspended: 0 }

  async function handleDecision(decision) {
    if (!selected) return
    if (decision === 'reject' && !notesDraft.trim()) {
      setError('Enter review notes explaining why the application was rejected.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const nextStatus = await organisationRequest('admin_review_organisation', {
        p_org_id: selected.id,
        p_decision: decision,
        p_admin_notes: notesDraft.trim() || null,
        p_approve_manual_domain: decision === 'approve' ? approveManualDomain : false,
      })
      setNotice(`Updated ${selected.name} (${nextStatus}).`)
      setNotesDraft('')
      setApproveManualDomain(false)
      setRefreshIndex(i => i + 1)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleOpenEvidence(path) {
    setError('')
    try {
      const url = await getOrganisationFileUrl(path, 60)
      if (!url) throw new Error('Evidence preview is unavailable.')
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="page">
      <PageHeader
        title="Platform verification review"
        description="Authorized Student Vault administrators review domain ownership, official evidence, and organisation identity."
      />

      {error && (
        <div className="feedback feedback-error" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="feedback" role="status">
          <Check size={19} />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <p role="status" className="field-hint">Loading verification queue…</p>
      ) : !data ? (
        <section className="panel form-panel">
          <div className="section-heading">
            <ShieldAlert size={22} />
            <div>
              <h2>Administrator access required</h2>
              <p>Only authorized Student Vault platform administrators can access this dashboard. Organisation roles do not grant platform-level review access.</p>
            </div>
          </div>
        </section>
      ) : (
        <>
          <div className="admin-stats-grid" aria-label="Organisation verification metrics">
            <div className="panel admin-stat-card"><span>Total organisations</span><strong>{stats.total}</strong></div>
            <div className="panel admin-stat-card"><span>Verified</span><strong>{stats.verified}</strong></div>
            <div className="panel admin-stat-card"><span>Pending</span><strong>{stats.pending}</strong></div>
            <div className="panel admin-stat-card"><span>Rejected</span><strong>{stats.rejected}</strong></div>
            <div className="panel admin-stat-card"><span>Suspended</span><strong>{stats.suspended}</strong></div>
          </div>

          <div role="tablist" aria-label="Filter organisations" className="profile-tabs">
            {FILTERS.map(item => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                className="profile-tab"
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="admin-split">
            <section className="panel admin-queue" aria-label="Organisations list">
              {organisations.length === 0 ? (
                <p className="field-hint">No organisations match this filter.</p>
              ) : (
                <ul className="history-list">
                  {organisations.map(org => (
                    <li key={org.id}>
                      <button
                        type="button"
                        className={`admin-org-row${selected?.id === org.id ? ' is-selected' : ''}`}
                        onClick={() => {
                          setSelectedId(org.id)
                          setNotesDraft(org.latest_identity_request?.admin_notes || '')
                          setApproveManualDomain(false)
                          setError('')
                          setNotice('')
                        }}
                      >
                        <div>
                          <strong>{org.name}</strong>
                          <small>{formatOrgType(org.organisation_type)} · {org.website_domain || 'No domain'}</small>
                        </div>
                        <VerificationBadge status={org.verification_status} size="small" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {selected && (
              <section className="panel form-panel" aria-label="Organisation review details">
                <div className="org-summary-bar" style={{ marginBottom: '24px', padding: 0, border: 0 }}>
                  <div>
                    <h2>{selected.name}</h2>
                    <span className="field-hint">
                      {formatOrgType(selected.organisation_type)} · Registered {new Date(selected.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <VerificationBadge status={selected.verification_status} />
                </div>

                <dl className="detail-dl">
                  <div>
                    <dt>Official domain</dt>
                    <dd><code>{selected.website_domain || 'Not set'}</code></dd>
                  </div>
                  <div>
                    <dt>Official website</dt>
                    <dd>
                      {selected.website_url ? (
                        <a className="inline-external-link" href={selected.website_url} target="_blank" rel="noopener noreferrer">
                          {selected.website_url} <ExternalLink size={13} />
                        </a>
                      ) : 'Not set'}
                    </dd>
                  </div>
                  <div><dt>Official email</dt><dd>{selected.official_email || '—'}</dd></div>
                  <div><dt>Address</dt><dd>{selected.address || '—'}</dd></div>
                  <div><dt>Domain ownership</dt><dd><DomainStatusBadge status={selected.domain_status} /></dd></div>
                  <div><dt>Identity status</dt><dd><IdentityStatusBadge status={selected.identity_status} /></dd></div>
                  {selected.institution_name && <div><dt>Institution name</dt><dd>{selected.institution_name}</dd></div>}
                  {selected.affiliation_info && <div><dt>Recognition / affiliation</dt><dd>{selected.affiliation_info}</dd></div>}
                  {selected.registered_company_name && <div><dt>Registered company</dt><dd>{selected.registered_company_name}</dd></div>}
                  {selected.company_registration_id && <div><dt>Registration ID</dt><dd>{selected.company_registration_id}</dd></div>}
                  {selected.registered_address && <div><dt>Registered address</dt><dd>{selected.registered_address}</dd></div>}
                </dl>

                {selected.latest_identity_request && (
                  <div className="form-section">
                    <h3>Submitted identity evidence</h3>
                    <dl className="detail-dl" style={{ marginTop: '14px' }}>
                      <div>
                        <dt>Verification mode</dt>
                        <dd>
                          {selected.latest_identity_request.verification_mode === 'manual_fallback'
                            ? 'Manual fallback (no DNS access)'
                            : 'Standard identity review'}
                        </dd>
                      </div>
                      {selected.latest_identity_request.registration_reference && (
                        <div><dt>Registration ref</dt><dd>{selected.latest_identity_request.registration_reference}</dd></div>
                      )}
                      {selected.latest_identity_request.supporting_url && (
                        <div>
                          <dt>Supporting URL</dt>
                          <dd>
                            <a className="inline-external-link" href={selected.latest_identity_request.supporting_url} target="_blank" rel="noopener noreferrer">
                              {selected.latest_identity_request.supporting_url} <ExternalLink size={13} />
                            </a>
                          </dd>
                        </div>
                      )}
                      {selected.latest_identity_request.evidence_notes && (
                        <div><dt>Applicant notes</dt><dd>{selected.latest_identity_request.evidence_notes}</dd></div>
                      )}
                    </dl>
                    {selected.latest_identity_request.proof_file_path && (
                      <div style={{ marginTop: '16px' }}>
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={() => handleOpenEvidence(selected.latest_identity_request.proof_file_path)}
                        >
                          <Download size={16} />
                          View uploaded evidence
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="form-section">
                  <Field label="Administrator review notes">
                    <textarea
                      rows={3}
                      value={notesDraft}
                      onChange={e => setNotesDraft(e.target.value)}
                      placeholder="Record approval notes, rejection reasons, or compliance findings…"
                    />
                  </Field>

                  {selected.latest_identity_request?.verification_mode === 'manual_fallback' && !selected.domain_verified && (
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={approveManualDomain}
                        onChange={e => setApproveManualDomain(e.target.checked)}
                      />
                      <span>Also approve manual domain verification (for organisations without DNS access)</span>
                    </label>
                  )}

                  <div className="action-row" style={{ marginTop: '20px' }}>
                    <button
                      type="button"
                      className="button button-primary"
                      disabled={busy || !selected.latest_identity_request}
                      onClick={() => handleDecision('approve')}
                    >
                      <ShieldCheck size={16} />
                      Approve organisation
                    </button>
                    <button
                      type="button"
                      className="button button-danger"
                      disabled={busy}
                      onClick={() => handleDecision('reject')}
                    >
                      <XCircle size={16} />
                      Reject
                    </button>
                    {selected.verification_status === 'suspended' ? (
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => handleDecision('reinstate')}
                      >
                        Reinstate
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => handleDecision('suspend')}
                      >
                        <ShieldOff size={16} />
                        Suspend
                      </button>
                    )}
                    {selected.domain_verified && (
                      <button
                        type="button"
                        className="button button-text"
                        disabled={busy}
                        onClick={() => handleDecision('revoke_domain')}
                      >
                        Revoke domain verification
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}
          </div>
        </>
      )}
    </div>
  )
}
