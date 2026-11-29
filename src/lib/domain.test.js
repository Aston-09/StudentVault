import assert from 'node:assert/strict'
import test from 'node:test'
import { isLikelySubdomain, normalizeDomain, normalizeWebsiteUrl, tryNormalizeDomain } from './domain.js'

test('normalizeDomain normalizes protocols, www, paths, ports, and casing', () => {
  assert.equal(normalizeDomain('https://WWW.JKLU.EDU.IN/admissions/'), 'jklu.edu.in')
  assert.equal(normalizeDomain('acme.com:443/about'), 'acme.com')
  assert.equal(tryNormalizeDomain('invalid domain'), '')
})

test('normalizeDomain rejects localhost, private suffixes, and IP literals', () => {
  assert.throws(() => normalizeDomain('localhost'))
  assert.throws(() => normalizeDomain('127.0.0.1'))
  assert.throws(() => normalizeDomain('app.local'))
  assert.throws(() => normalizeDomain('service.internal'))
})

test('normalizeWebsiteUrl validates URL and extracts normalized domain', () => {
  assert.deepEqual(normalizeWebsiteUrl('jklu.edu.in/programs'), {
    url: 'https://jklu.edu.in/programs',
    domain: 'jklu.edu.in',
  })
  assert.throws(() => normalizeWebsiteUrl('ftp://jklu.edu.in'))
})

test('isLikelySubdomain distinguishes root ccTLD domains from subdomains', () => {
  assert.equal(isLikelySubdomain('jklu.edu.in'), false)
  assert.equal(isLikelySubdomain('acme.com'), false)
  assert.equal(isLikelySubdomain('portal.jklu.edu.in'), true)
  assert.equal(isLikelySubdomain('careers.acme.com'), true)
})

