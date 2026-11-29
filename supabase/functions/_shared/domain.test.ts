import {
  generateVerificationToken,
  getParentDomains,
  matchDnsTxtHash,
  normalizeDomain,
  parseTxtRecordString,
  sha256Hex,
} from './domain.ts'

function assertEqual<T>(actual: T, expected: T) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
  }
}

function assertNotEqual<T>(actual: T, unexpected: T) {
  if (actual === unexpected) {
    throw new Error(`Expected value not equal to ${String(unexpected)}`)
  }
}

function assertThrows(fn: () => unknown) {
  let threw = false
  try {
    fn()
  } catch {
    threw = true
  }
  if (!threw) throw new Error('Expected function to throw')
}

Deno.test('normalizeDomain strips protocol, www, port, path, and lowercases', () => {
  assertEqual(normalizeDomain('https://WWW.JKLU.EDU.IN/about/?ref=1'), 'jklu.edu.in')
  assertEqual(normalizeDomain('http://portal.Acme.com:8443/login/'), 'portal.acme.com')
  assertEqual(normalizeDomain('jklu.edu.in.'), 'jklu.edu.in')
})

Deno.test('normalizeDomain rejects localhost, IP addresses, and reserved suffixes', () => {
  assertThrows(() => normalizeDomain('localhost'))
  assertThrows(() => normalizeDomain('api.localhost'))
  assertThrows(() => normalizeDomain('127.0.0.1'))
  assertThrows(() => normalizeDomain('169.254.169.254'))
  assertThrows(() => normalizeDomain('[::1]'))
  assertThrows(() => normalizeDomain('intranet.internal'))
  assertThrows(() => normalizeDomain('printer.local'))
  assertThrows(() => normalizeDomain('https://user:pass@jklu.edu.in'))
})

Deno.test('getParentDomains computes ancestors without claiming root when subdomain verified', () => {
  assertEqual(getParentDomains('cs.dept.jklu.edu.in'), ['dept.jklu.edu.in', 'jklu.edu.in', 'edu.in'])
  assertEqual(getParentDomains('jklu.edu.in'), ['edu.in'])
  assertEqual(getParentDomains('acme.com'), [])
})

Deno.test('generateVerificationToken produces unique random values and matching SHA-256 hash', async () => {
  const first = await generateVerificationToken()
  const second = await generateVerificationToken()
  assertNotEqual(first.txtRecordValue, second.txtRecordValue)
  assertNotEqual(first.tokenHash, second.tokenHash)
  assertEqual(first.txtRecordValue.startsWith('studentvault-verify=sv_'), true)
  assertEqual(await sha256Hex(first.txtRecordValue), first.tokenHash)
})

Deno.test('parseTxtRecordString and matchDnsTxtHash validate quoted and split TXT records', async () => {
  const { txtRecordValue, tokenHash } = await generateVerificationToken()
  const half = Math.floor(txtRecordValue.length / 2)
  const splitRecord = `"${txtRecordValue.slice(0, half)}" "${txtRecordValue.slice(half)}"`

  assertEqual(parseTxtRecordString(`"${txtRecordValue}"`), txtRecordValue)
  assertEqual(parseTxtRecordString(splitRecord), txtRecordValue)
  assertEqual(await matchDnsTxtHash(['"v=spf1 include:_spf.google.com ~all"', splitRecord], tokenHash), true)
  assertEqual(await matchDnsTxtHash(['"studentvault-verify=sv_wrongtoken"'], tokenHash), false)
})
