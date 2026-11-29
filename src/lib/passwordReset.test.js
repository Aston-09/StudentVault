import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MIN_PASSWORD_LENGTH,
  hasRecoveryUrlHint,
  parseAuthRedirectError,
  validatePasswordReset,
} from './passwordReset.js'

test('hasRecoveryUrlHint detects recovery type in hash or query', () => {
  assert.equal(hasRecoveryUrlHint({ search: '', hash: '#access_token=abc&type=recovery' }), true)
  assert.equal(hasRecoveryUrlHint({ search: '?type=recovery', hash: '' }), true)
  assert.equal(hasRecoveryUrlHint({ search: '?type=signup', hash: '#access_token=abc' }), false)
  assert.equal(hasRecoveryUrlHint(null), false)
})

test('parseAuthRedirectError extracts error descriptions from query or hash', () => {
  assert.equal(
    parseAuthRedirectError({
      search: '',
      hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    }),
    'Email link is invalid or has expired'
  )
  assert.equal(
    parseAuthRedirectError({
      search: '?error=server_error&error_description=Link%20expired',
      hash: '',
    }),
    'Link expired'
  )
  assert.equal(parseAuthRedirectError({ search: '', hash: '' }), '')
})

test('validatePasswordReset enforces minimum length and matching passwords', () => {
  assert.match(validatePasswordReset('12345', '12345'), new RegExp(`${MIN_PASSWORD_LENGTH} characters`))
  assert.equal(validatePasswordReset('123456', '654321'), 'Passwords do not match.')
  assert.equal(validatePasswordReset('secret123', 'secret123'), '')
})

