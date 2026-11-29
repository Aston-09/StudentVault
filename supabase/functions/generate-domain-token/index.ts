import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'
import { generateVerificationToken, normalizeDomain } from '../_shared/domain.ts'

const TOKEN_TTL_HOURS = 48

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

    // Verify caller is owner or administrator of this organisation
    const { data: membership, error: memberError } = await adminClient
      .from('organisation_member')
      .select('role')
      .eq('organisation_id', organisationId)
      .eq('student_id', user.id)
      .maybeSingle()

    if (memberError || !membership || !['owner', 'administrator'].includes(membership.role)) {
      return jsonResponse({ error: 'Only organisation owners and administrators can generate verification tokens.' }, 403)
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

    const { txtRecordValue, tokenHash } = await generateVerificationToken()
    const expiresAt = new Date(Date.now() + TOKEN_TTL_HOURS * 60 * 60 * 1000).toISOString()

    const { data: verificationId, error: rpcError } = await adminClient.rpc('store_domain_verification_token', {
      p_org_id: organisationId,
      p_domain: normalizedDomain,
      p_token_hash: tokenHash,
      p_expires_at: expiresAt,
      p_actor: user.id,
    })

    if (rpcError) {
      return jsonResponse({ error: rpcError.message }, 400)
    }

    return jsonResponse({
      verificationId,
      domain: normalizedDomain,
      recordType: 'TXT',
      host: '@',
      value: txtRecordValue,
      expiresAt,
      status: 'pending',
    })
  } catch (err) {
    return jsonResponse({ error: (err as Error).message || 'Unable to generate verification token.' }, 500)
  }
})

