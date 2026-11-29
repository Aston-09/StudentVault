import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, BadgeCheck, CheckCircle2, Clock3, Globe, ShieldCheck } from 'lucide-react'
import { PageHeader } from '../components/UI'
import { DomainStatusBadge, IdentityStatusBadge, VerificationBadge } from '../components/VerificationBadge'
import { organisationRequest } from '../lib/organisations'

export default function VerificationStatus() {
  const { orgId } = useParams()
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    organisationRequest('verification_overview', { org_id: orgId })
      .then(data => { if (active) setOverview(data) })
      .catch(err => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [orgId])

  const org = overview?.organisation
  const domainHistory = overview?.domain_verifications || []
  const identityHistory = overview?.identity_requests || []

  return (
    <div className="page">
      <Link className="button button-text" to={`/organisations/${orgId}`}>
        <ArrowLeft size={16} />
        Back to organisation dashboard
      </Link>
      <PageHeader
        title="Verification status"
        description="Track domain ownership, identity approval, and verification history."
      />

      {error && (
        <div className="feedback feedback-error" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <p role="status" className="field-hint">Loading verification status…</p>
      ) : org && (
        <>
          <section className="panel org-summary-bar">
            <div>
              <strong>{org.name}</strong>
              {org.website_domain && <span className="field-hint">{org.website_domain}</span>}
            </div>
            <VerificationBadge status={org.verification_status} />
          </section>

          <div className="organisation-grid">
            <section className="panel organisation-panel">
              <Globe size={24} strokeWidth={1.4} />
              <h3>A. Domain ownership</h3>
              <p>Proves technical control of <code>{org.website_domain || 'your domain'}</code> via DNS TXT verification.</p>
              <DomainStatusBadge status={org.domain_status} />
              {org.domain_verified_at && (
                <span className="field-hint">Verified on {new Date(org.domain_verified_at).toLocaleString()}</span>
              )}
              <Link className="button button-secondary" to={`/organisations/${orgId}/verify-domain`}>
                {org.domain_verified ? 'Manage domain verification' : 'Verify domain'}
              </Link>
            </section>

            <section className="panel organisation-panel">
              <ShieldCheck size={24} strokeWidth={1.4} />
              <h3>B. Organisation identity</h3>
              <p>Reviewed by a Student Vault administrator to confirm your institution or company registration.</p>
              <IdentityStatusBadge status={org.identity_status} />
              {org.identity_verified_at && (
                <span className="field-hint">Approved on {new Date(org.identity_verified_at).toLocaleString()}</span>
              )}
              <Link className="button button-secondary" to={`/organisations/${orgId}/verify-identity`}>
                {org.identity_status === 'rejected'
                  ? 'Resubmit identity evidence'
                  : org.identity_status === 'not_submitted'
                    ? 'Submit identity evidence'
                    : 'View or update evidence'}
              </Link>
            </section>
          </div>

          <section className="panel form-panel" style={{ marginTop: '24px' }}>
            <div className="section-heading">
              <BadgeCheck size={22} />
              <div>
                <h2>Requirements for the Verified Organisation badge</h2>
                <p>Both checks must pass before the Verified Organisation badge appears on your profile.</p>
              </div>
            </div>
            <ul className="checklist">
              <li className={org.domain_verified ? 'is-done' : ''}>
                {org.domain_verified ? <CheckCircle2 size={18} /> : <Clock3 size={18} />}
                <span>1. Domain ownership verified ({org.domain_status.replace('_', ' ')})</span>
              </li>
              <li className={org.identity_status === 'approved' ? 'is-done' : ''}>
                {org.identity_status === 'approved' ? <CheckCircle2 size={18} /> : <Clock3 size={18} />}
                <span>2. Organisation identity approved by Student Vault administrator ({org.identity_status.replace('_', ' ')})</span>
              </li>
              <li className={org.verification_status === 'verified' ? 'is-done' : ''}>
                {org.verification_status === 'verified' ? <CheckCircle2 size={18} /> : <Clock3 size={18} />}
                <span>3. Active status (not rejected or suspended)</span>
              </li>
            </ul>
          </section>

          <div className="organisation-grid">
            <section className="panel organisation-panel">
              <h3>Domain verification history</h3>
              {domainHistory.length === 0 ? (
                <p className="field-hint">No domain verification attempts yet.</p>
              ) : (
                <ul className="history-list">
                  {domainHistory.map(item => (
                    <li key={item.verification_id}>
                      <div>
                        <strong>{item.domain}</strong>
                        <small>
                          {item.verification_method === 'manual_document' ? 'Manual fallback' : 'DNS TXT'} · {new Date(item.created_at).toLocaleString()}
                        </small>
                        {item.last_error && item.status !== 'verified' && (
                          <small className="history-error">{item.last_error}</small>
                        )}
                      </div>
                      <span className="tag">{item.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel organisation-panel">
              <h3>Identity review history</h3>
              {identityHistory.length === 0 ? (
                <p className="field-hint">No identity verification submissions yet.</p>
              ) : (
                <ul className="history-list">
                  {identityHistory.map(item => (
                    <li key={item.request_id}>
                      <div>
                        <strong>
                          {item.verification_mode === 'manual_fallback' ? 'Manual fallback request' : 'Identity verification'}
                        </strong>
                        <small>Submitted {new Date(item.submitted_at).toLocaleString()}</small>
                        {item.registration_reference && <small>Ref: {item.registration_reference}</small>}
                        {item.admin_notes && <small>Reviewer notes: {item.admin_notes}</small>}
                      </div>
                      <IdentityStatusBadge status={item.identity_status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  )
}

