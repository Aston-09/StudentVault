import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Building2, Check, ExternalLink, Globe, GraduationCap, Pencil, ShieldCheck } from 'lucide-react'
import { Field, PageHeader } from '../components/UI'
import { DomainStatusBadge, IdentityStatusBadge, VerificationBadge } from '../components/VerificationBadge'
import { getOrganisationFileUrl, organisationRequest } from '../lib/organisations'
import { formatOrgType, normalizeDomain, normalizeWebsiteUrl } from '../lib/domain'

export default function OrganisationProfile() {
  const { orgId } = useParams()
  const [org, setOrg] = useState(null)
  const [logoSrc, setLogoSrc] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState(null)
  const [refreshIndex, setRefreshIndex] = useState(0)

  useEffect(() => {
    let active = true
    organisationRequest('organisation_details', { org_id: orgId })
      .then(async data => {
        if (!active) return
        setOrg(data)
        if (data.logo_url) {
          try {
            const url = await getOrganisationFileUrl(data.logo_url, 300)
            if (active) setLogoSrc(url)
          } catch {
            if (active) setLogoSrc('')
          }
        } else {
          setLogoSrc('')
        }
      })
      .catch(err => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [orgId, refreshIndex])

  function startEditing() {
    setDraft({
      name: org.name || '',
      officialEmail: org.official_email || '',
      websiteUrl: org.website_url || '',
      websiteDomain: org.website_domain || '',
      address: org.address || '',
      description: org.description || '',
      institutionName: org.institution_name || '',
      affiliationInfo: org.affiliation_info || '',
      registeredCompanyName: org.registered_company_name || '',
      companyRegistrationId: org.company_registration_id || '',
      registeredAddress: org.registered_address || '',
    })
    setEditing(true)
    setError('')
    setNotice('')
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const cleanWebsite = draft.websiteUrl ? normalizeWebsiteUrl(draft.websiteUrl).url : null
      const normDomain = draft.websiteDomain ? normalizeDomain(draft.websiteDomain) : null
      await organisationRequest('update_organisation_profile', {
        p_org_id: orgId,
        p_name: draft.name,
        p_official_email: draft.officialEmail || null,
        p_website_url: cleanWebsite,
        p_website_domain: normDomain,
        p_address: draft.address || null,
        p_description: draft.description,
        p_institution_name: draft.institutionName || null,
        p_affiliation_info: draft.affiliationInfo || null,
        p_registered_company_name: draft.registeredCompanyName || null,
        p_company_registration_id: draft.companyRegistrationId || null,
        p_registered_address: draft.registeredAddress || null,
      })
      setEditing(false)
      setNotice('Organisation profile updated.')
      setRefreshIndex(i => i + 1)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const isManager = org && ['owner', 'administrator'].includes(org.role)

  return (
    <div className="page">
      <Link className="button button-text" to={`/organisations/${orgId}`}>
        <ArrowLeft size={16} />
        Back to organisation dashboard
      </Link>
      <PageHeader title="Organisation profile" description={isManager ? 'Official details and verification standing.' : 'About this organisation.'}>
        {org?.role === 'owner' && !editing && (
          <button type="button" className="button button-secondary" onClick={startEditing}>
            <Pencil size={16} />
            Edit profile
          </button>
        )}
        {isManager && <Link className="button button-secondary" to={`/organisations/${orgId}/verification-status`}>
          <ShieldCheck size={16} />
          Verification status
        </Link>}
      </PageHeader>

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
        <p role="status" className="field-hint">Loading organisation profile…</p>
      ) : org && (
        <>
          <section className="panel org-profile-hero">
            <div className="org-logo-box">
              {logoSrc ? (
                <img src={logoSrc} alt={`${org.name} logo`} />
              ) : org.organisation_type === 'college' ? (
                <GraduationCap size={32} strokeWidth={1.4} />
              ) : (
                <Building2 size={32} strokeWidth={1.4} />
              )}
            </div>
            <div className="org-hero-body">
              <div className="org-hero-title">
                <h2>{org.name}</h2>
                <VerificationBadge status={org.verification_status} />
              </div>
              <p className="org-hero-meta">
                <span>{formatOrgType(org.organisation_type)}</span>
                {isManager && org.website_domain && <span><Globe size={14} /> {org.website_domain}</span>}
              </p>
              {org.description && <p className="org-hero-desc">{org.description}</p>}
            </div>
          </section>

          {editing && draft ? (
            <section className="panel form-panel">
              <div className="section-heading">
                <Pencil size={21} />
                <div>
                  <h2>Edit organisation profile</h2>
                  <p>Changing the official domain resets domain verification and requires re-verifying DNS TXT ownership.</p>
                </div>
              </div>
              <form onSubmit={handleSave}>
                <div className="form-grid">
                  <Field label="Organisation name">
                    <input required minLength={2} maxLength={80} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
                  </Field>
                  <Field label="Official email">
                    <input type="email" value={draft.officialEmail} onChange={e => setDraft({ ...draft, officialEmail: e.target.value })} />
                  </Field>
                  <Field label="Official website">
                    <input value={draft.websiteUrl} onChange={e => setDraft({ ...draft, websiteUrl: e.target.value })} />
                  </Field>
                  <Field label="Official domain">
                    <input value={draft.websiteDomain} onChange={e => setDraft({ ...draft, websiteDomain: e.target.value })} />
                  </Field>
                  <div className="full-width">
                    <Field label="Address">
                      <input value={draft.address} onChange={e => setDraft({ ...draft, address: e.target.value })} />
                    </Field>
                  </div>
                  <div className="full-width">
                    <Field label="Description">
                      <textarea rows={3} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} />
                    </Field>
                  </div>
                  {org.organisation_type === 'college' ? (
                    <>
                      <Field label="Institution name">
                        <input value={draft.institutionName} onChange={e => setDraft({ ...draft, institutionName: e.target.value })} />
                      </Field>
                      <Field label="Recognition / affiliation">
                        <input value={draft.affiliationInfo} onChange={e => setDraft({ ...draft, affiliationInfo: e.target.value })} />
                      </Field>
                    </>
                  ) : org.organisation_type === 'company' ? (
                    <>
                      <Field label="Registered company name">
                        <input value={draft.registeredCompanyName} onChange={e => setDraft({ ...draft, registeredCompanyName: e.target.value })} />
                      </Field>
                      <Field label="CIN / LLPIN / Registration ID">
                        <input value={draft.companyRegistrationId} onChange={e => setDraft({ ...draft, companyRegistrationId: e.target.value })} />
                      </Field>
                      <div className="full-width">
                        <Field label="Registered address">
                          <input value={draft.registeredAddress} onChange={e => setDraft({ ...draft, registeredAddress: e.target.value })} />
                        </Field>
                      </div>
                    </>
                  ) : null}
                </div>
                <div className="form-actions">
                  <button type="button" className="button button-secondary" disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
                  <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
                </div>
              </form>
            </section>
          ) : isManager && (
            <div className="organisation-grid">
              <section className="panel organisation-panel">
                <h3>Institutional details</h3>
                <dl className="detail-dl">
                  <div><dt>Type</dt><dd>{formatOrgType(org.organisation_type)}</dd></div>
                  {org.website_url && (
                    <div>
                      <dt>Website</dt>
                      <dd>
                        <a className="inline-external-link" href={org.website_url} target="_blank" rel="noopener noreferrer">
                          {org.website_url} <ExternalLink size={13} />
                        </a>
                      </dd>
                    </div>
                  )}
                  {org.website_domain && <div><dt>Official domain</dt><dd><code>{org.website_domain}</code></dd></div>}
                  {org.official_email && <div><dt>Official email</dt><dd>{org.official_email}</dd></div>}
                  {org.address && <div><dt>Address</dt><dd>{org.address}</dd></div>}
                  {org.organisation_type === 'college' && (
                    <>
                      {org.institution_name && <div><dt>Institution name</dt><dd>{org.institution_name}</dd></div>}
                      {org.affiliation_info && <div><dt>Recognition / affiliation</dt><dd>{org.affiliation_info}</dd></div>}
                    </>
                  )}
                  {org.organisation_type === 'company' && (
                    <>
                      {org.registered_company_name && <div><dt>Registered company</dt><dd>{org.registered_company_name}</dd></div>}
                      {org.company_registration_id && <div><dt>Registration ID</dt><dd>{org.company_registration_id}</dd></div>}
                      {org.registered_address && <div><dt>Registered address</dt><dd>{org.registered_address}</dd></div>}
                    </>
                  )}
                </dl>
              </section>

              <section className="panel organisation-panel">
                <h3>Verification summary</h3>
                <dl className="detail-dl">
                  <div><dt>Overall status</dt><dd><VerificationBadge status={org.verification_status} size="small" /></dd></div>
                  <div><dt>Domain ownership</dt><dd><DomainStatusBadge status={org.domain_status} /></dd></div>
                  {org.domain_verified_at && (
                    <div><dt>Domain verified at</dt><dd>{new Date(org.domain_verified_at).toLocaleString()}</dd></div>
                  )}
                  <div><dt>Organisation identity</dt><dd><IdentityStatusBadge status={org.identity_status} /></dd></div>
                  {org.identity_verified_at && (
                    <div><dt>Identity approved at</dt><dd>{new Date(org.identity_verified_at).toLocaleString()}</dd></div>
                  )}
                </dl>
                {isManager && (
                  <div className="action-row">
                    <Link className="button button-primary" to={`/organisations/${orgId}/verify-domain`}>Domain verification</Link>
                    <Link className="button button-secondary" to={`/organisations/${orgId}/verify-identity`}>Identity verification</Link>
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  )
}
