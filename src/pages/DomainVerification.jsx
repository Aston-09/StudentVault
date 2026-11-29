import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Check, Copy, Globe, RefreshCw, ShieldCheck } from 'lucide-react'
import { PageHeader } from '../components/UI'
import { DomainStatusBadge, VerificationBadge } from '../components/VerificationBadge'
import { isLikelySubdomain, normalizeDomain } from '../lib/domain'
import { invokeVerificationFunction, organisationRequest } from '../lib/organisations'

const DNS_PROVIDERS = [
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    steps: [
      'Sign in to Cloudflare and select your domain.',
      'Open DNS → Records and click Add record.',
      'Choose Type: TXT, Name: @ (or your subdomain prefix), TTL: Auto.',
      'Paste the studentvault-verify= value into Content and click Save.',
    ],
  },
  {
    id: 'godaddy',
    name: 'GoDaddy',
    steps: [
      'Sign in to GoDaddy and open My Products → DNS next to your domain.',
      'Click Add New Record and select Type: TXT.',
      'Set Name to @ (or your subdomain prefix) and paste the verification string into Value.',
      'Set TTL to Default or 600 seconds and save.',
    ],
  },
  {
    id: 'hostinger',
    name: 'Hostinger',
    steps: [
      'Open hPanel → Domains and select Manage next to your domain.',
      'Go to DNS / Nameservers → Manage DNS records.',
      'Select Type: TXT, Name: @, and paste the full studentvault-verify= text into TXT value.',
      'Click Add Record and allow a few minutes for propagation.',
    ],
  },
  {
    id: 'namecheap',
    name: 'Namecheap',
    steps: [
      'Sign in to Namecheap → Domain List → Manage → Advanced DNS.',
      'Under Host Records, click Add New Record and choose TXT Record.',
      'Enter @ in Host, paste the studentvault-verify= string in Value, and save.',
    ],
  },
]

function tokenCacheKey(orgId, domain) {
  return `studentvault:dns-token:${orgId}:${domain}`
}

function readCachedToken(orgId, domain) {
  if (!orgId || !domain) return null
  try {
    const raw = sessionStorage.getItem(tokenCacheKey(orgId, domain))
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export default function DomainVerification() {
  const { orgId } = useParams()
  const [overview, setOverview] = useState(null)
  const [domainInput, setDomainInput] = useState('')
  const [activeToken, setActiveToken] = useState(null)
  const [providerTab, setProviderTab] = useState('cloudflare')
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshIndex, setRefreshIndex] = useState(0)

  const reload = () => setRefreshIndex(i => i + 1)

  useEffect(() => {
    let active = true
    organisationRequest('verification_overview', { org_id: orgId })
      .then(data => {
        if (!active) return
        setOverview(data)
        const currentDomain = data.organisation.website_domain || ''
        setDomainInput(currentDomain)

        const pendingAttempt = (data.domain_verifications || []).find(v => v.status === 'pending')
        const cached = readCachedToken(orgId, pendingAttempt?.domain || currentDomain)
        if (pendingAttempt && cached && cached.verificationId === pendingAttempt.verification_id) {
          setActiveToken(cached)
        } else if (pendingAttempt) {
          setActiveToken({
            verificationId: pendingAttempt.verification_id,
            domain: pendingAttempt.domain,
            recordType: 'TXT',
            host: '@',
            value: '',
            expiresAt: pendingAttempt.expires_at,
            status: pendingAttempt.status,
          })
        } else {
          setActiveToken(null)
        }
      })
      .catch(err => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [orgId, refreshIndex])

  async function handleGenerateToken(e) {
    e.preventDefault()
    setGenerating(true)
    setError('')
    setNotice('')
    try {
      const normalized = normalizeDomain(domainInput)
      setDomainInput(normalized)
      const result = await invokeVerificationFunction('generate-domain-token', {
        organisationId: orgId,
        domain: normalized,
      })
      setActiveToken(result)
      try {
        sessionStorage.setItem(tokenCacheKey(orgId, normalized), JSON.stringify(result))
      } catch {
        // Ignore sessionStorage quota issues
      }
      setNotice('Verification token generated. Add the DNS TXT record below, then click Verify Domain.')
      const updated = await organisationRequest('verification_overview', { org_id: orgId })
      setOverview(updated)
    } catch (err) {
      setError(err.message)
    } finally {
      setGenerating(false)
    }
  }

  async function handleVerifyDomain() {
    setVerifying(true)
    setError('')
    setNotice('')
    try {
      const normalized = normalizeDomain(domainInput)
      const result = await invokeVerificationFunction('verify-domain-dns', {
        organisationId: orgId,
        domain: normalized,
      })
      if (result?.verified) {
        try {
          sessionStorage.removeItem(tokenCacheKey(orgId, normalized))
        } catch {
          // Ignore
        }
        setNotice(
          result.verification_status === 'verified'
            ? 'Domain ownership verified and organisation is now fully verified!'
            : 'Domain ownership verified! Complete identity verification to receive the Verified Organisation badge.'
        )
        reload()
      } else {
        setError(
          result?.message ||
            'Verification record not found. Please check your DNS settings. DNS changes can take time to propagate.'
        )
        const updated = await organisationRequest('verification_overview', { org_id: orgId })
        setOverview(updated)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setVerifying(false)
    }
  }

  async function handleCopyValue() {
    if (!activeToken?.value) return
    try {
      await navigator.clipboard.writeText(activeToken.value)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Copy failed. Please select and copy the TXT record value manually.')
    }
  }

  const org = overview?.organisation
  const latestAttempt = overview?.domain_verifications?.[0]
  const activeDomain = activeToken?.domain || org?.website_domain || ''
  const subdomainNote = activeDomain && isLikelySubdomain(activeDomain)
  const selectedProvider = DNS_PROVIDERS.find(p => p.id === providerTab) || DNS_PROVIDERS[0]

  return (
    <div className="page">
      <Link className="button button-text" to={`/organisations/${orgId}`}>
        <ArrowLeft size={16} />
        Back to organisation dashboard
      </Link>
      <PageHeader
        title="Domain verification"
        description="Prove ownership of your official domain using a DNS TXT record."
      >
        <Link className="button button-secondary" to={`/organisations/${orgId}/verification-status`}>
          Verification status
        </Link>
      </PageHeader>

      {error && (
        <div className="feedback feedback-error" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
          {activeToken && (
            <button
              type="button"
              className="button button-secondary"
              disabled={verifying}
              onClick={handleVerifyDomain}
            >
              <RefreshCw size={15} />
              Retry Verification
            </button>
          )}
        </div>
      )}
      {notice && (
        <div className="feedback" role="status">
          <Check size={19} />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <p role="status" className="field-hint">Loading domain verification details…</p>
      ) : org && (
        <>
          <section className="panel org-summary-bar">
            <div>
              <strong>{org.name}</strong>
              <span className="field-hint">
                Domain status: <DomainStatusBadge status={org.domain_status} />
                {org.domain_verified_at && ` · Verified ${new Date(org.domain_verified_at).toLocaleString()}`}
              </span>
            </div>
            <VerificationBadge status={org.verification_status} />
          </section>

          {org.verification_status === 'suspended' ? (
            <section className="panel form-panel">
              <h2>Organisation suspended</h2>
              <p className="sharing-notice">
                This organisation is currently suspended and cannot perform domain verification. Contact a Student Vault administrator for assistance.
              </p>
            </section>
          ) : (
            <>
              <section className="panel form-panel">
                <div className="section-heading">
                  <Globe size={22} />
                  <div>
                    <h2>1. Confirm official domain & generate token</h2>
                    <p>Enter your institution or company domain (for example: <code>jklu.edu.in</code>). Subdomain verification applies strictly to that subdomain and never grants ownership of its parent domain.</p>
                  </div>
                </div>
                <form className="domain-token-form" onSubmit={handleGenerateToken}>
                  <label className="field-label" htmlFor="official-domain-input">Official domain</label>
                  <div className="domain-token-row">
                    <input
                      id="official-domain-input"
                      required
                      value={domainInput}
                      onChange={e => setDomainInput(e.target.value)}
                      placeholder="jklu.edu.in"
                    />
                    <button type="submit" className="button button-primary" disabled={generating}>
                      {generating
                        ? 'Generating…'
                        : activeToken
                          ? 'Generate new token'
                          : 'Generate verification token'}
                    </button>
                  </div>
                  <span className="field-hint">
                    Protocols, www, and URL paths are normalized automatically. Localhost and IP addresses are rejected.
                  </span>
                </form>

                {org.domain_verified && org.website_domain === domainInput.trim().toLowerCase() && (
                  <div className="feedback" role="status">
                    <ShieldCheck size={19} />
                    <span>
                      <strong>{org.website_domain}</strong> is verified. Next, make sure your{' '}
                      <Link className="auth-inline-link" to={`/organisations/${orgId}/verify-identity`}>
                        organisation identity review
                      </Link>{' '}
                      is submitted and approved.
                    </span>
                  </div>
                )}
              </section>

              {activeToken && (
                <section className="panel form-panel dns-record-card" aria-label="DNS TXT record details">
                  <div className="section-heading">
                    <ShieldCheck size={22} />
                    <div>
                      <h2>2. Add this DNS TXT record</h2>
                      <p>
                        Add the record below in your domain DNS settings for <code>{activeToken.domain}</code>.
                        {activeToken.expiresAt && ` Token expires ${new Date(activeToken.expiresAt).toLocaleString()}.`}
                      </p>
                    </div>
                  </div>

                  <div className="dns-box">
                    <div className="dns-box-header">
                      <span>DNS RECORD</span>
                      <span className="status-badge status-badge-sm badge-pending">
                        {latestAttempt?.last_error ? 'Awaiting DNS propagation' : 'Awaiting verification'}
                      </span>
                    </div>
                    <dl className="dns-fields">
                      <div>
                        <dt>Type</dt>
                        <dd><code>TXT</code></dd>
                      </div>
                      <div>
                        <dt>Host</dt>
                        <dd>
                          <code>{activeToken.host || '@'}</code>
                          {subdomainNote && (
                            <span className="field-hint">
                              For a subdomain, enter the subdomain prefix (e.g. <code>{activeToken.domain.split('.')[0]}</code>) under your root DNS zone, or <code>@</code> if it has its own zone.
                            </span>
                          )}
                        </dd>
                      </div>
                      <div className="dns-value-row">
                        <dt>Value</dt>
                        <dd>
                          {activeToken.value ? (
                            <code className="dns-token-value">{activeToken.value}</code>
                          ) : (
                            <span className="field-hint">
                              For security, raw tokens are only shown when generated in this browser session. Click <strong>Generate new token</strong> above if you need a fresh value.
                            </span>
                          )}
                        </dd>
                      </div>
                    </dl>

                    <div className="action-row">
                      {activeToken.value && (
                        <button type="button" className="button button-secondary" onClick={handleCopyValue}>
                          {copied ? <Check size={16} /> : <Copy size={16} />}
                          {copied ? 'Copied' : 'Copy Value'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="button button-primary"
                        disabled={verifying}
                        onClick={handleVerifyDomain}
                      >
                        <RefreshCw size={16} />
                        {verifying ? 'Checking DNS…' : latestAttempt?.last_error ? 'Retry Verification' : 'Verify Domain'}
                      </button>
                    </div>
                  </div>
                </section>
              )}

              <section className="panel form-panel">
                <div className="section-heading">
                  <Globe size={22} />
                  <div>
                    <h2>How to add a TXT record</h2>
                    <p>Step-by-step instructions for common DNS providers. No API keys or account linking required.</p>
                  </div>
                </div>
                <div role="tablist" aria-label="DNS providers" className="profile-tabs">
                  {DNS_PROVIDERS.map(provider => (
                    <button
                      key={provider.id}
                      type="button"
                      role="tab"
                      aria-selected={providerTab === provider.id}
                      className="profile-tab"
                      onClick={() => setProviderTab(provider.id)}
                    >
                      {provider.name}
                    </button>
                  ))}
                </div>
                <ol className="provider-steps">
                  {selectedProvider.steps.map((stepText, idx) => (
                    <li key={idx}>{stepText}</li>
                  ))}
                </ol>
              </section>

              <section className="panel form-panel">
                <div className="section-heading">
                  <AlertCircle size={22} />
                  <div>
                    <h2>Cannot manage DNS records?</h2>
                    <p>If your department or institution does not have direct access to update DNS TXT records, submit a manual verification request with official authorization documentation for administrator review.</p>
                  </div>
                </div>
                <Link
                  className="button button-secondary"
                  to={`/organisations/${orgId}/verify-identity?mode=manual_fallback`}
                >
                  Use manual document verification
                </Link>
              </section>
            </>
          )}
        </>
      )}
    </div>
  )
}
