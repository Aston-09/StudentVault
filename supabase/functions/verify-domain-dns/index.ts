import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'
import { matchDnsTxtHash, normalizeDomain } from '../_shared/domain.ts'

const PROPAGATION_MESSAGE =
  'Verification record not found. Please check your DNS settings. DNS changes can take time to propagate.'

async function queryDohTxt(endpoint: string): Promise<string[]> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/dns-json' },
      redirect: 'error',
      signal: controller.signal,
    })
    if (!res.ok) {
      throw new Error(`DNS resolver returned HTTP ${res.status}`)
    }
    const json = await res.json()
    if (!Array.isArray(json?.Answer)) {
      return []
    }
    return json.Answer
      .filter((entry: { type?: number; data?: unknown }) => entry?.type === 16 && typeof entry?.data === 'string')
      .map((entry: { data: string }) => entry.data)
  } finally {
    clearTimeout(timer)
  }
}

async function resolveDomainTxtRecords(domain: string): Promise<string[]> {
  const encoded = encodeURIComponent(domain)
  const resolvers = [
    `https://cloudflare-dns.com/dns-query?name=${encoded}&type=TXT`,
    `https://dns.google/resolve?name=${encoded}&type=TXT`,
  ]

  const collected: string[] = []
  let succeeded = false
  for (const url of resolvers) {
    try {
      const records = await queryDohTxt(url)
      succeeded = true
      collected.push(...records)
      if (records.length > 0) {
        return collected
      }
    } catch {
      // Try next public DNS-over-HTTPS resolver
    }
  }

  if (!succeeded) {
    throw new Error('Unable to reach public DNS resolvers right now. Please try again shortly.')
  }
  return collected
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse({ error: 'Server configuration is incomplete.' }, 500)
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return jsonResponse({ error: 'Missing authorization header.' }, 401)
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user }, error: userError } = await userClient.auth.getUser()
    if (userError || !user) {
      return jsonResponse({ error: 'Unauthorized.' }, 401)
    }

    const payload = await req.json()
    const organisationId = typeof payload?.organisationId === 'string' ? payload.organisationId.trim() : ''
    const rawDomain = typeof payload?.domain === 'string' ? payload.domain : ''
    if (!organisationId) {
      return jsonResponse({ error: 'Organisation ID is required.' }, 400)
    }

    let normalizedDomain: string
    try {
      normalizedDomain = normalizeDomain(rawDomain)
    } catch (err) {
      return jsonResponse({ error: (err as Error).message }, 400)
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey)

    const { data: membership, error: memberError } = await adminClient
      .from('organisation_member')
      .select('role')
      .eq('organisation_id', organisationId)
      .eq('student_id', user.id)
      .maybeSingle()

    if (memberError || !membership || !['owner', 'administrator'].includes(membership.role)) {
      return jsonResponse({ error: 'Only organisation owners and administrators can verify domain ownership.' }, 403)
    }

    const { data: org, error: orgError } = await adminClient
      .from('organisation')
      .select('id, verification_status, website_domain, domain_verified')
      .eq('id', organisationId)
      .single()

    if (orgError || !org) {
      return jsonResponse({ error: 'Organisation not found.' }, 404)
    }
    if (org.verification_status === 'suspended') {
      return jsonResponse({ error: 'Suspended organisations cannot verify domains.' }, 403)
    }

    const { data: pendingRecord, error: pendingError } = await adminClient
      .from('domain_verification')
      .select('verification_id, domain, verification_token_hash, status, expires_at')
      .eq('organisation_id', organisationId)
      .eq('domain', normalizedDomain)
      .eq('verification_method', 'dns_txt')
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (pendingError) {
      return jsonResponse({ error: pendingError.message }, 500)
    }
    if (!pendingRecord) {
      return jsonResponse({
        verified: false,
        status: 'not_found',
        error: 'No active verification token found for this domain. Generate a verification token first.',
      }, 400)
    }

    if (new Date(pendingRecord.expires_at).getTime() <= Date.now()) {
      await adminClient.rpc('expire_domain_verification', {
        p_verification_id: pendingRecord.verification_id,
        p_org_id: organisationId,
      })
      return jsonResponse({
        verified: false,
        status: 'expired',
        error: 'Verification token has expired. Generate a new verification token to continue.',
      }, 400)
    }

    const txtRecords = await resolveDomainTxtRecords(normalizedDomain)
    const matched = await matchDnsTxtHash(txtRecords, pendingRecord.verification_token_hash)

    if (!matched) {
      await adminClient.rpc('record_domain_verification_attempt_error', {
        p_verification_id: pendingRecord.verification_id,
        p_error: PROPAGATION_MESSAGE,
      })
      return jsonResponse({
        verified: false,
        status: 'pending',
        message: PROPAGATION_MESSAGE,
      }, 200)
    }

    const { data: completion, error: completeError } = await adminClient.rpc('complete_domain_verification', {
      p_verification_id: pendingRecord.verification_id,
      p_org_id: organisationId,
      p_domain: normalizedDomain,
    })

    if (completeError) {
      return jsonResponse({
        verified: false,
        status: 'failed',
        error: completeError.message,
      }, 400)
    }

    return jsonResponse(completion, 200)
  } catch (err) {
    return jsonResponse({ error: (err as Error).message || 'Unable to verify domain.' }, 500)
  }
})

