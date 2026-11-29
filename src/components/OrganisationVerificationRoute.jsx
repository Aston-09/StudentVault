import { useEffect, useState } from 'react'
import { Navigate, Outlet, useParams } from 'react-router-dom'
import { organisationRequest } from '../lib/organisations'

export default function OrganisationVerificationRoute() {
  const { orgId } = useParams()
  const [access, setAccess] = useState(null)

  useEffect(() => {
    let active = true
    organisationRequest('my_organisations')
      .then(orgs => {
        if (active) setAccess({ orgId, allowed: ['owner', 'administrator'].includes(orgs.find(org => org.id === orgId)?.role) })
      })
      .catch(() => { if (active) setAccess({ orgId, allowed: false }) })
    return () => { active = false }
  }, [orgId])

  if (access?.orgId !== orgId) return <p role="status" className="field-hint">Loading organisation…</p>
  if (!access.allowed) return <Navigate to={`/organisations/${orgId}`} replace />
  return <Outlet />
}
