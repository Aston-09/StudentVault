import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowLeft, ArrowRight, Building2, Check, GraduationCap, ImagePlus } from 'lucide-react'
import { Field, PageHeader } from '../components/UI'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { previewMode } from '../lib/preview'
import { validateUpload } from '../lib/uploadPolicy'
import { normalizeDomain, normalizeWebsiteUrl, tryNormalizeDomain } from '../lib/domain'
import { organisationRequest } from '../lib/organisations'

const STEPS = [
  { id: 1, label: 'Organisation type' },
  { id: 2, label: 'Organisation details' },
  { id: 3, label: 'Review & create' },
]

export default function OrganisationRegister() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [step, setStep] = useState(1)
  const [orgType, setOrgType] = useState('')
  const [domainEdited, setDomainEdited] = useState(false)
  const [logoFile, setLogoFile] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    name: '',
    websiteUrl: '',
    websiteDomain: '',
    officialEmail: '',
    address: '',
    description: '',
    institutionName: '',
    affiliationInfo: '',
    supportingInfo: '',
    registeredCompanyName: '',
    companyRegistrationId: '',
    registeredAddress: '',
  })

  function updateField(field, value) {
    setForm(prev => {
      const next = { ...prev, [field]: value }
      if (field === 'websiteUrl' && !domainEdited) {
        const inferred = tryNormalizeDomain(value)
        if (inferred) next.websiteDomain = inferred
      }
      if (field === 'name' && orgType === 'college' && !prev.institutionName) {
        next.institutionName = value
      }
      if (field === 'name' && orgType === 'company' && !prev.registeredCompanyName) {
        next.registeredCompanyName = value
      }
      return next
    })
  }

  function handleSelectType(type) {
    setOrgType(type)
    setError('')
    setStep(2)
  }

  function validateStepTwo(e) {
    e.preventDefault()
    setError('')
    try {
      if (form.name.trim().length < 2 || form.name.trim().length > 80) {
        throw new Error('Organisation name must be between 2 and 80 characters.')
      }
      const { domain } = normalizeWebsiteUrl(form.websiteUrl)
      const normalizedDomain = form.websiteDomain.trim()
        ? normalizeDomain(form.websiteDomain)
        : domain

      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.officialEmail.trim())) {
        throw new Error('Enter a valid official email address.')
      }
      if (form.address.trim().length < 5) {
        throw new Error('Enter the organisation address.')
      }
      if (orgType === 'college' && form.institutionName.trim().length < 2) {
        throw new Error('Enter the official institution name.')
      }
      if (orgType === 'company') {
        if (form.registeredCompanyName.trim().length < 2) {
          throw new Error('Enter the registered company name.')
        }
        if (form.companyRegistrationId.trim().length < 3) {
          throw new Error('Enter the CIN/LLPIN or applicable registration identifier.')
        }
      }
      if (logoFile) {
        validateUpload(logoFile, ['jpg', 'jpeg', 'png'])
      }

      setForm(prev => ({ ...prev, websiteDomain: normalizedDomain }))
      setStep(3)
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleCreate() {
    setSubmitting(true)
    setError('')
    let uploadedLogoPath = null

    try {
      const { url: cleanWebsite, domain: fallbackDomain } = normalizeWebsiteUrl(form.websiteUrl)
      const normDomain = form.websiteDomain.trim() ? normalizeDomain(form.websiteDomain) : fallbackDomain

      if (logoFile && !previewMode) {
        const { extension, contentType } = validateUpload(logoFile, ['jpg', 'jpeg', 'png'])
        uploadedLogoPath = `logos/${user.id}/${crypto.randomUUID()}.${extension}`
        const { error: uploadErr } = await supabase.storage
          .from('organisation-files')
          .upload(uploadedLogoPath, logoFile, { contentType })
        if (uploadErr) throw uploadErr
      }

      const fullDescription = [form.description.trim(), form.supportingInfo.trim()]
        .filter(Boolean)
        .join('\n\n')

      const orgId = await organisationRequest('register_organisation', {
        p_name: form.name.trim(),
        p_type: orgType,
        p_official_email: form.officialEmail.trim().toLowerCase(),
        p_website_url: cleanWebsite,
        p_website_domain: normDomain,
        p_address: form.address.trim(),
        p_description: fullDescription,
        p_logo_url: uploadedLogoPath,
        p_institution_name: orgType === 'college' ? form.institutionName.trim() : null,
        p_affiliation_info: orgType === 'college' ? form.affiliationInfo.trim() : null,
        p_registered_company_name: orgType === 'company' ? form.registeredCompanyName.trim() : null,
        p_company_registration_id: orgType === 'company' ? form.companyRegistrationId.trim() : null,
        p_registered_address: orgType === 'company' ? (form.registeredAddress.trim() || form.address.trim()) : null,
      })

      navigate(`/organisations/${orgId}`, { replace: true })
    } catch (err) {
      if (uploadedLogoPath && !previewMode) {
        await supabase.storage.from('organisation-files').remove([uploadedLogoPath])
      }
      setError(err.message || 'Unable to create organisation.')
      setSubmitting(false)
    }
  }

  return (
    <div className="page">
      <Link className="button button-text" to="/organisations">
        <ArrowLeft size={16} />
        All organisations
      </Link>
      <PageHeader
        title="Register an organisation"
        description="Create an official space for your college, university, or company. Domain and identity verification can be completed right after registration."
      />

      <ol className="wizard-steps" aria-label="Registration steps">
        {STEPS.map(item => (
          <li
            key={item.id}
            className={`wizard-step${step === item.id ? ' is-current' : ''}${step > item.id ? ' is-done' : ''}`}
          >
            <span className="wizard-step-num">{step > item.id ? <Check size={14} /> : item.id}</span>
            <span>{item.label}</span>
          </li>
        ))}
      </ol>

      {error && (
        <div className="feedback feedback-error" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
        </div>
      )}

      {step === 1 && (
        <section className="panel form-panel">
          <div className="section-heading">
            <Building2 size={22} />
            <div>
              <h2>Select organisation type</h2>
              <p>Student Vault issues Verified Organisation badges strictly to authentic educational institutions and companies—not student clubs or informal groups.</p>
            </div>
          </div>
          <div className="org-type-grid">
            <button
              type="button"
              className={`org-type-card${orgType === 'college' ? ' is-selected' : ''}`}
              onClick={() => handleSelectType('college')}
            >
              <GraduationCap size={28} strokeWidth={1.5} />
              <strong>College / University</strong>
              <p>Accredited colleges, universities, institutes, and academic departments interacting with student portfolios.</p>
              <span className="button button-secondary">Continue as College / University</span>
            </button>
            <button
              type="button"
              className={`org-type-card${orgType === 'company' ? ' is-selected' : ''}`}
              onClick={() => handleSelectType('company')}
            >
              <Building2 size={28} strokeWidth={1.5} />
              <strong>Company</strong>
              <p>Registered businesses, startups, and enterprises reviewing student credentials and projects.</p>
              <span className="button button-secondary">Continue as Company</span>
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="panel form-panel">
          <div className="section-heading">
            {orgType === 'college' ? <GraduationCap size={22} /> : <Building2 size={22} />}
            <div>
              <h2>{orgType === 'college' ? 'College / University details' : 'Company details'}</h2>
              <p>Provide official institutional details. Your organisation will start in an unverified state until domain ownership and identity are approved.</p>
            </div>
          </div>

          <form onSubmit={validateStepTwo}>
            <div className="form-grid">
              <Field label="Organisation name">
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={form.name}
                  onChange={e => updateField('name', e.target.value)}
                  placeholder={orgType === 'college' ? 'e.g. JK Lakshmipat University' : 'e.g. Acme Technologies Pvt Ltd'}
                />
              </Field>
              <Field label="Official email">
                <input
                  type="email"
                  required
                  value={form.officialEmail}
                  onChange={e => updateField('officialEmail', e.target.value)}
                  placeholder={orgType === 'college' ? 'registrar@jklu.edu.in' : 'verify@acme.com'}
                />
              </Field>
              <Field label="Official website">
                <input
                  required
                  value={form.websiteUrl}
                  onChange={e => updateField('websiteUrl', e.target.value)}
                  placeholder={orgType === 'college' ? 'https://jklu.edu.in' : 'https://acme.com'}
                />
              </Field>
              <Field
                label="Official domain"
                hint="Normalized automatically (e.g. jklu.edu.in). Subdomains do not claim parent domains."
              >
                <input
                  required
                  value={form.websiteDomain}
                  onChange={e => {
                    setDomainEdited(true)
                    updateField('websiteDomain', e.target.value)
                  }}
                  placeholder={orgType === 'college' ? 'jklu.edu.in' : 'acme.com'}
                />
              </Field>
              <div className="full-width">
                <Field label="Address">
                  <input
                    required
                    value={form.address}
                    onChange={e => updateField('address', e.target.value)}
                    placeholder="Street address, city, state, country"
                  />
                </Field>
              </div>
              <div className="full-width">
                <Field label="Description">
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={e => updateField('description', e.target.value)}
                    placeholder="Briefly describe your institution or company."
                  />
                </Field>
              </div>

              {orgType === 'college' ? (
                <>
                  <Field label="Official institution name">
                    <input
                      required
                      value={form.institutionName}
                      onChange={e => updateField('institutionName', e.target.value)}
                      placeholder="Full legal / accredited institution name"
                    />
                  </Field>
                  <Field label="Recognition / affiliation information" hint="e.g. UGC, AICTE, NAAC, or affiliating university">
                    <input
                      value={form.affiliationInfo}
                      onChange={e => updateField('affiliationInfo', e.target.value)}
                      placeholder="e.g. UGC Recognized University / AISHE Code"
                    />
                  </Field>
                  <div className="full-width">
                    <Field label="Supporting institutional information (optional)">
                      <textarea
                        rows={2}
                        value={form.supportingInfo}
                        onChange={e => updateField('supportingInfo', e.target.value)}
                        placeholder="Additional campus, accreditation, or official directory context."
                      />
                    </Field>
                  </div>
                </>
              ) : (
                <>
                  <Field label="Registered company name">
                    <input
                      required
                      value={form.registeredCompanyName}
                      onChange={e => updateField('registeredCompanyName', e.target.value)}
                      placeholder="Legal name on incorporation certificate"
                    />
                  </Field>
                  <Field label="CIN / LLPIN / Registration ID">
                    <input
                      required
                      value={form.companyRegistrationId}
                      onChange={e => updateField('companyRegistrationId', e.target.value)}
                      placeholder="e.g. U72900DL2020PTC123456"
                    />
                  </Field>
                  <div className="full-width">
                    <Field label="Registered office address">
                      <input
                        value={form.registeredAddress}
                        onChange={e => updateField('registeredAddress', e.target.value)}
                        placeholder="Leave blank if same as primary address above"
                      />
                    </Field>
                  </div>
                </>
              )}
            </div>

            <div className="upload-field">
              <span className="field-label">Organisation logo (optional)</span>
              <div className="upload-area">
                <ImagePlus size={24} strokeWidth={1.5} />
                <div>
                  <label className="upload-label">
                    Choose a logo
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png"
                      className="sr-only"
                      onChange={e => setLogoFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  <p>{logoFile ? logoFile.name : 'JPG or PNG, up to 10 MB.'}</p>
                </div>
              </div>
            </div>

            <div className="form-actions">
              <button type="button" className="button button-secondary" onClick={() => setStep(1)}>
                <ArrowLeft size={16} />
                Change type
              </button>
              <button type="submit" className="button button-primary">
                Review details
                <ArrowRight size={16} />
              </button>
            </div>
          </form>
        </section>
      )}

      {step === 3 && (
        <section className="panel form-panel">
          <div className="section-heading">
            <Check size={22} />
            <div>
              <h2>Review and create organisation</h2>
              <p>You will become the initial organisation owner. Your organisation will be created as Not Verified until both DNS domain ownership and identity review are completed.</p>
            </div>
          </div>

          <dl className="detail-dl">
            <div><dt>Organisation type</dt><dd>{orgType === 'college' ? 'College / University' : 'Company'}</dd></div>
            <div><dt>Organisation name</dt><dd>{form.name}</dd></div>
            <div><dt>Official domain</dt><dd><code>{form.websiteDomain}</code></dd></div>
            <div><dt>Official website</dt><dd>{form.websiteUrl}</dd></div>
            <div><dt>Official email</dt><dd>{form.officialEmail}</dd></div>
            <div><dt>Address</dt><dd>{form.address}</dd></div>
            {orgType === 'college' ? (
              <>
                <div><dt>Institution name</dt><dd>{form.institutionName}</dd></div>
                {form.affiliationInfo && <div><dt>Recognition / affiliation</dt><dd>{form.affiliationInfo}</dd></div>}
              </>
            ) : (
              <>
                <div><dt>Registered company name</dt><dd>{form.registeredCompanyName}</dd></div>
                <div><dt>Registration identifier</dt><dd>{form.companyRegistrationId}</dd></div>
                <div><dt>Registered address</dt><dd>{form.registeredAddress || form.address}</dd></div>
              </>
            )}
            {logoFile && <div><dt>Logo selected</dt><dd>{logoFile.name}</dd></div>}
          </dl>

          <div className="form-actions">
            <button type="button" className="button button-secondary" disabled={submitting} onClick={() => setStep(2)}>
              <ArrowLeft size={16} />
              Edit details
            </button>
            <button type="button" className="button button-primary" disabled={submitting} onClick={handleCreate}>
              {submitting ? 'Creating organisation…' : 'Create organisation'}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

