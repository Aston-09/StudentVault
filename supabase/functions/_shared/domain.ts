const RESERVED_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.lan',
  '.home',
  '.corp',
  '.arpa',
  '.localdomain',
  '.invalid',
  '.test',
  '.example',
]

function isIpLiteral(hostname: string): boolean {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return true
  if (hostname.includes(':')) return true
  return false
}

export function normalizeDomain(rawInput: string): string {
  const input = (rawInput || '').trim().toLowerCase()
  if (!input) {
    throw new Error('Domain is required.')
  }
  if (input.includes('@')) {
    throw new Error('Domain cannot include credentials or email prefixes.')
  }

  let candidate = input
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    let parsed: URL
    try {
      parsed = new URL(candidate)
    } catch {
      throw new Error('Enter a valid domain or website URL.')
    }
    if (parsed.username || parsed.password) {
      throw new Error('Domain cannot include credentials.')
    }
    candidate = parsed.hostname.toLowerCase()
  } else {
    candidate = candidate.split('/')[0].split('?')[0].split('#')[0]
    if (candidate.startsWith('[') && candidate.endsWith(']')) {
      throw new Error('IP addresses are not allowed as domains.')
    }
    const colonIdx = candidate.indexOf(':')
    if (colonIdx !== -1) {
      candidate = candidate.slice(0, colonIdx)
    }
  }

  candidate = candidate.replace(/\.+$/, '').replace(/^www\./, '')

  if (!candidate || candidate.length < 4 || candidate.length > 253) {
    throw new Error('Enter a valid domain name.')
  }
  if (isIpLiteral(candidate)) {
    throw new Error('IP addresses are not allowed as domains.')
  }
  if (candidate === 'localhost' || RESERVED_SUFFIXES.some(suffix => candidate.endsWith(suffix))) {
    throw new Error('Local and reserved domains are not permitted.')
  }
  if (!/^[a-z0-9.-]+$/.test(candidate) || !candidate.includes('.') || candidate.includes('..')) {
    throw new Error('Enter a valid domain name (for example: jklu.edu.in).')
  }

  const labels = candidate.split('.')
  if (labels.length < 2) {
    throw new Error('Enter a full domain name with a top-level domain.')
  }
  for (const label of labels) {
    if (label.length < 1 || label.length > 63 || label.startsWith('-') || label.endsWith('-')) {
      throw new Error('Invalid domain label format.')
    }
  }

  const tld = labels[labels.length - 1]
  if (tld.length < 2 || /^\d+$/.test(tld)) {
    throw new Error('Invalid top-level domain.')
  }

  return candidate
}

export function getParentDomains(normalizedDomain: string): string[] {
  const parts = normalizedDomain.split('.')
  const ancestors: string[] = []
  for (let i = 1; i < parts.length - 1; i++) {
    ancestors.push(parts.slice(i).join('.'))
  }
  return ancestors
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function generateVerificationToken(): Promise<{
  txtRecordValue: string
  tokenHash: string
}> {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  const randomHex = Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
  const txtRecordValue = `studentvault-verify=sv_${randomHex}`
  const tokenHash = await sha256Hex(txtRecordValue)
  return { txtRecordValue, tokenHash }
}

export function parseTxtRecordString(rawData: string): string {
  const trimmed = (rawData || '').trim()
  if (!trimmed) return ''
  // Join adjacent quoted chunks such as `"part1" "part2"`
  const quotedChunks = [...trimmed.matchAll(/"((?:\\.|[^"\\])*)"/g)]
  if (quotedChunks.length > 0) {
    return quotedChunks
      .map(match => match[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\'))
      .join('')
      .trim()
  }
  return trimmed
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

export async function matchDnsTxtHash(
  txtValues: string[],
  expectedHash: string
): Promise<boolean> {
  for (const raw of txtValues) {
    const parsed = parseTxtRecordString(raw)
    if (!parsed || !parsed.startsWith('studentvault-verify=')) continue
    const candidateHash = await sha256Hex(parsed)
    if (constantTimeEqual(candidateHash, expectedHash)) {
      return true
    }
  }
  return false
}

