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

function isIpLiteral(hostname) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':')
}

export function normalizeDomain(rawInput) {
  const input = (rawInput || '').trim().toLowerCase()
  if (!input) throw new Error('Domain is required.')
  if (input.includes('@')) throw new Error('Enter a domain name, not an email address.')

  let candidate = input
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    let parsed
    try {
      parsed = new URL(candidate)
    } catch {
      throw new Error('Enter a valid domain or website URL.')
    }
    if (parsed.username || parsed.password) {
      throw new Error('Domain cannot contain credentials.')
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

export function tryNormalizeDomain(rawInput) {
  try {
    return normalizeDomain(rawInput)
  } catch {
    return ''
  }
}

export function normalizeWebsiteUrl(rawInput) {
  const trimmed = (rawInput || '').trim()
  if (!trimmed) throw new Error('Official website URL is required.')
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  let parsed
  try {
    parsed = new URL(withScheme)
  } catch {
    throw new Error('Enter a valid website URL (for example: https://jklu.edu.in).')
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Website URL must start with http:// or https://.')
  }
  const domain = normalizeDomain(parsed.href)
  return { url: parsed.href, domain }
}

export function isLikelySubdomain(domain) {
  if (!domain) return false
  const parts = domain.split('.')
  // Common 2-label ccTLD patterns like .edu.in, .ac.uk, .co.in have 3 parts at root
  if (parts.length <= 2) return false
  if (parts.length === 3 && ['edu', 'ac', 'co', 'org', 'gov', 'net'].includes(parts[1]) && parts[2].length === 2) {
    return false
  }
  return true
}

export function formatOrgType(type) {
  if (type === 'college') return 'College / University'
  if (type === 'company') return 'Company'
  return 'Organisation'
}
