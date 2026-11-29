import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Check, FileCheck2, ShieldCheck, Upload } from 'lucide-react'
import { Field, PageHeader } from '../components/UI'
import { IdentityStatusBadge, VerificationBadge } from '../components/VerificationBadge'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { previewMode } from '../lib/preview'
import { validateUpload } from '../lib/uploadPolicy'
import { organisationRequest } from '../lib/organisations'

export default function IdentityVerification() {
  const { orgId } = useParams()
  const [searchParams] = useSearchParams()
  const { user } = useAuth()

  const [overview, setOverview] = useState(null)
  const [mode, setMode] = useState(searchParams.get('mode') === 'manual_fallback' ? 'manual_fallback' : 'standard')
  const [registrationRef, setRegistrationRef] = useState('')
  const [supportingUrl, setSupportingUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [proofFile, setProofFile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshIndex, setRefreshIndex] = useState(0)

  useEffect(() => {
    let active = true
    organisationRequest('verification_overview', { org_id: orgId })
      .then(data => {
        if (!active) return
        setOverview(data)
        const org = data.organisation
        if (org) {
          setRegistrationRef(prev => prev || org.company_registration_id || org.affiliation_info || '')
          setSupportingUrl(prev => prev || org.website_url || '')
        }
      })
      .catch(err => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [orgId, refreshIndex])

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    setNotice('')
    let uploadedPath = null

    try {
      if (!proofFile && !supportingUrl.trim()) {
        throw new Error('Upload a verification document or provide an official verification webpage.')
      }

      if (supportingUrl.trim()) {
        let parsed
        try {
          parsed = new URL(supportingUrl.trim())
        } catch {
          throw new Error('Enter a valid supporting webpage URL starting with https:// or http://.')
        }
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          throw new Error('Supporting webpage URL must start with https:// or http://.')
        }
      }

      if (proofFile) {
        const { extension, contentType } = validateUpload(proofFile, ['pdf', 'jpg', 'jpeg', 'png'])
        uploadedPath = `verification/${orgId}/${user.id}/${crypto.randomUUID()}.${extension}`
        if (!previewMode) {
          const { error: uploadErr } = await supabase.storage
            .from('organisation-files')
            .upload(uploadedPath, proofFile, { contentType })
          if (uploadErr) throw uploadErr
        }
      }

      await organisationRequest('submit_identity_verification', {
        p_org_id: orgId,
        p_mode: mode,
        p_proof_file_path: uploadedPath,
        p_supporting_url: supportingUrl.trim() || null,
        p_registration_ref: registrationRef.trim() || null,
        p_evidence_notes: notes.trim() || null,
      })

      setProofFile(null)
      setNotes('')
      setNotice('Identity verification evidence submitted for Student Vault administrator review.')
      setRefreshIndex(i => i + 1)
    } catch (err) {
      if (uploadedPath && !previewMode) {
        await supabase.storage.from('organisation-files').remove([uploadedPath])
      }
      setError(err.message || 'Unable to submit identity verification.')
    } finally {
      setSubmitting(false)
    }
  }

  const org = overview?.organisation
  const latestRequest = overview?.identity_requests?.[0]
  const isCollege = org?.organisation_type === 'college'

  return (
    <div className="page">
      <Link className="button button-text" to={`/organisations/${orgId}`}>
        <ArrowLeft size={16} />
        Back to organisation dashboard
      </Link>
      <PageHeader
        title="Identity verification"
        description="Submit institutional or business registration evidence for Student Vault administrator approval."
      >
        <Link className="button button-secondary" to={`/organisations/${orgId}/verification-status`}>
          Verification status
        </Link>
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
        <p role="status" className="field-hint">Loading identity verification…</p>
      ) : org && (
        <>
          <section className="panel org-summary-bar">
            <div>
              <strong>{org.name}</strong>
              <span className="field-hint">
                Identity status: <IdentityStatusBadge status={org.identity_status} />
                {org.identity_verified_at && ` · Approved ${new Date(org.identity_verified_at).toLocaleString()}`}
              </span>
            </div>
            <VerificationBadge status={org.verification_status} />
          </section>

          {latestRequest?.identity_status === 'rejected' && (
            <div className="feedback feedback-error" role="alert">
              <AlertCircle size={19} />
              <span>
                <strong>Previous submission rejected:</strong>{' '}
                {latestRequest.admin_notes || 'Please review your institutional evidence and resubmit below.'}
              </span>
            </div>
          )}

          {org.verification_status === 'suspended' ? (
            <section className="panel form-panel">
              <h2>Organisation suspended</h2>
              <p className="sharing-notice">
                This organisation is currently suspended and cannot submit identity verification requests.
              </p>
            </section>
          ) : (
            <section className="panel form-panel">
              <div className="section-heading">
                <FileCheck2 size={22} />
                <div>
                  <h2>Submit verification evidence</h2>
                  <p>
                    {isCollege
                      ? 'Provide official recognition/affiliation details, an institutional webpage, and an authorization letter or accreditation document.'
                      : 'Provide your company registration identifier (CIN/LLPIN), official corporate/registry webpage, and incorporation or business identity proof.'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="form-grid">
                  <div className="full-width">
                    <Field label="Verification pathway">
                      <select value={mode} onChange={e => setMode(e.target.value)}>
                        <option value="standard">Standard identity review (paired with DNS TXT domain verification)</option>
                        <option value="manual_fallback">Manual fallback (we cannot edit DNS records and need manual domain + identity review)</option>
                      </select>
                    </Field>
                  </div>
                  <Field
                    label={isCollege ? 'Recognition / affiliation reference' : 'Registration identifier (CIN / LLPIN / Reg. No.)'}
                  >
                    <input
                      required
                      value={registrationRef}
                      onChange={e => setRegistrationRef(e.target.value)}
                      placeholder={isCollege ? 'e.g. UGC Recognition / AISHE ID' : 'e.g. U72900DL2020PTC123456'}
                    />
                  </Field>
                  <Field label={isCollege ? 'Official institutional webpage' : 'Official company or registry URL'}>
                    <input
                      type="url"
                      value={supportingUrl}
                      onChange={e => setSupportingUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </Field>
                  <div className="full-width">
                    <Field label="Supporting notes for reviewer">
                      <textarea
                        rows={3}
                        value={notes}
                        onChange={e => setNotes(e.target.value)}
                        placeholder={
                          mode === 'manual_fallback'
                            ? 'Explain why DNS access is unavailable and describe the attached authorization document.'
                            : 'Add context such as signatory name, department, or public registry listing.'
                        }
                      />
                    </Field>
                  </div>
                </div>

                <div className="upload-field">
                  <span className="field-label">
                    {mode === 'manual_fallback'
                      ? 'Official domain & identity authorization document'
                      : isCollege
                        ? 'Authorization / recognition document'
                        : 'Company registration / incorporation evidence'}
                  </span>
                  <div className="upload-area">
                    <Upload size={24} strokeWidth={1.5} />
                    <div>
                      <label className="upload-label">
                        Choose a document
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          className="sr-only"
                          onChange={e => setProofFile(e.target.files?.[0] || null)}
                        />
                      </label>
                      <p>{proofFile ? proofFile.name : 'PDF, JPG, or PNG up to 10 MB. Stored privately for reviewer access only.'}</p>
                    </div>
                  </div>
                </div>

                <div className="form-actions">
                  <span className="field-hint">
                    <ShieldCheck size={14} style={{ display: 'inline', verticalAlign: 'text-bottom' }} /> Documents are stored in private storage and visible only to your organisation managers and Student Vault administrators.
                  </span>
                  <button type="submit" className="button button-primary" disabled={submitting}>
                    {submitting
                      ? 'Submitting…'
                      : latestRequest
                        ? 'Resubmit for review'
                        : 'Submit for review'}
                  </button>
                </div>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  )
}
