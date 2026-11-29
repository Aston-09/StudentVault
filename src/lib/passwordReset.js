export const MIN_PASSWORD_LENGTH = 6

/**
 * Checks whether the current URL carries an explicit password-recovery hint
 * before Supabase strips the hash/query parameters during initialization.
 */
export function hasRecoveryUrlHint(locationLike = typeof window !== 'undefined' ? window.location : null) {
  if (!locationLike) return false
  const searchParams = new URLSearchParams(locationLike.search || '')
  const hashString = (locationLike.hash || '').replace(/^#/, '')
  const hashParams = new URLSearchParams(hashString)
  return searchParams.get('type') === 'recovery' || hashParams.get('type') === 'recovery'
}

/**
 * Extracts an error message returned by Supabase in either query or hash params
 * when a password reset link is invalid or expired.
 */
export function parseAuthRedirectError(locationLike = typeof window !== 'undefined' ? window.location : null) {
  if (!locationLike) return ''
  const searchParams = new URLSearchParams(locationLike.search || '')
  const hashString = (locationLike.hash || '').replace(/^#/, '')
  const hashParams = new URLSearchParams(hashString)

  const description =
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error')

  return description ? description.replace(/\+/g, ' ').trim() : ''
}

/**
 * Validates a new password and confirmation pair for password reset.
 */
export function validatePasswordReset(newPassword, confirmPassword) {
  if (!newPassword || newPassword.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`
  }
  if (newPassword !== confirmPassword) {
    return 'Passwords do not match.'
  }
  return ''
}

