import { BadgeCheck, Clock3, ShieldAlert, ShieldOff, XCircle } from 'lucide-react'

const ORG_STATUS_META = {
  verified: { label: 'Verified Organisation', className: 'badge-verified', icon: BadgeCheck },
  pending: { label: 'Verification Pending', className: 'badge-pending', icon: Clock3 },
  unverified: { label: 'Not Verified', className: 'badge-unverified', icon: ShieldAlert },
  rejected: { label: 'Rejected', className: 'badge-rejected', icon: XCircle },
  suspended: { label: 'Suspended', className: 'badge-suspended', icon: ShieldOff },
}

const DOMAIN_STATUS_META = {
  not_verified: { label: 'Not verified', className: 'badge-unverified' },
  pending: { label: 'Pending DNS check', className: 'badge-pending' },
  verified: { label: 'Verified', className: 'badge-verified' },
  expired: { label: 'Expired', className: 'badge-rejected' },
}

const IDENTITY_STATUS_META = {
  not_submitted: { label: 'Not submitted', className: 'badge-unverified' },
  pending_review: { label: 'Pending review', className: 'badge-pending' },
  approved: { label: 'Approved', className: 'badge-verified' },
  rejected: { label: 'Rejected', className: 'badge-rejected' },
}

export function VerificationBadge({ status = 'unverified', size = 'default' }) {
  const meta = ORG_STATUS_META[status] || ORG_STATUS_META.unverified
  const Icon = meta.icon
  return (
    <span className={`status-badge ${meta.className}${size === 'small' ? ' status-badge-sm' : ''}`}>
      <Icon size={size === 'small' ? 13 : 15} strokeWidth={1.8} />
      <span>{meta.label}</span>
    </span>
  )
}

export function DomainStatusBadge({ status = 'not_verified' }) {
  const meta = DOMAIN_STATUS_META[status] || DOMAIN_STATUS_META.not_verified
  return <span className={`status-badge status-badge-sm ${meta.className}`}>{meta.label}</span>
}

export function IdentityStatusBadge({ status = 'not_submitted' }) {
  const meta = IDENTITY_STATUS_META[status] || IDENTITY_STATUS_META.not_submitted
  return <span className={`status-badge status-badge-sm ${meta.className}`}>{meta.label}</span>
}
