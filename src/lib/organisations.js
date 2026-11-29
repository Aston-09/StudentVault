import { supabase } from './supabase'
import { previewMode, previewUser, previewCertificates, previewProjects } from './preview'
import { normalizeDomain } from './domain'

const key = 'studentvault:organisations-preview'
function readPreview() {
  try { return JSON.parse(sessionStorage.getItem(key)) || [] } catch { return [] }
}
const demoMembers = [
  { student_id: 'demo-ava', student_code: '76028415', email: 'ava@example.com', first_name: 'Ava', last_name: 'Shah', department: 'Design', role: 'owner' },
  { student_id: 'demo-arjun', student_code: '19463782', email: 'arjun@example.com', first_name: 'Arjun', last_name: 'Rao', department: 'Computer Science', role: 'member' },
]

export async function invokeVerificationFunction(fnName, body) {
  if (previewMode) {
    return previewEdgeFunction(fnName, body)
  }
  const { data, error } = await supabase.functions.invoke(fnName, { body })
  if (error) {
    let message = error.message || 'Verification request failed.'
    if (error.context && typeof error.context.json === 'function') {
      try {
        const parsed = await error.context.json()
        if (parsed?.error) message = parsed.error
        else if (parsed?.message) message = parsed.message
      } catch {
        // Keep fallback error message
      }
    }
    throw new Error(message)
  }
  return data
}

export async function getOrganisationFileUrl(path, expiresSeconds = 120) {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  if (previewMode) return ''
  const { data, error } = await supabase.storage
    .from('organisation-files')
    .createSignedUrl(path, expiresSeconds)
  if (error) throw error
  return data.signedUrl
}

function recomputePreviewStatus(org) {
  if (org.verification_status === 'suspended') return 'suspended'
  if (org.domain_verified && org.identity_status === 'approved') return 'verified'
  if (org.identity_status === 'rejected') return 'rejected'
  if (org.domain_status === 'pending' || org.identity_status === 'pending_review' || org.domain_verified || org.identity_status === 'approved') {
    return 'pending'
  }
  return 'unverified'
}

function previewEdgeFunction(fnName, body) {
  const orgs = readPreview()
  const org = orgs.find(item => item.id === body.organisationId)
  if (!org) throw new Error('Organisation not found.')
  const normDomain = normalizeDomain(body.domain)

  if (fnName === 'generate-domain-token') {
    const claimed = orgs.find(other => other.id !== org.id && other.domain_verified && other.website_domain === normDomain)
    if (claimed) throw new Error('This domain is already verified by another organisation.')
    const tokenValue = `studentvault-verify=sv_preview_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
    org.website_domain = normDomain
    org.domain_status = 'pending'
    org.domain_verified = false
    org.preview_txt_value = tokenValue
    org.domain_verifications = [
      {
        verification_id: crypto.randomUUID(),
        domain: normDomain,
        verification_method: 'dns_txt',
        status: 'pending',
        expires_at: expiresAt,
        created_at: new Date().toISOString(),
      },
      ...(org.domain_verifications || []).map(v => v.status === 'pending' ? { ...v, status: 'superseded' } : v),
    ]
    org.verification_status = recomputePreviewStatus(org)
    sessionStorage.setItem(key, JSON.stringify(orgs))
    return {
      verificationId: org.domain_verifications[0].verification_id,
      domain: normDomain,
      recordType: 'TXT',
      host: '@',
      value: tokenValue,
      expiresAt,
      status: 'pending',
    }
  }

  if (fnName === 'verify-domain-dns') {
    return {
      verified: false,
      status: 'pending',
      message: 'Verification record not found. Please check your DNS settings. DNS changes can take time to propagate. (Live DNS checks require Supabase Edge Functions.)',
    }
  }

  throw new Error('Unknown verification function')
}

export async function organisationRequest(name, args = {}) {
  if (!previewMode) {
    const { data, error } = await supabase.rpc(name, args)
    if (error) {
      throw new Error(
        error.code === 'PGRST202'
          ? 'Organisations need the database migration. See the setup instructions in README.'
          : error.message
      )
    }
    return data
  }

  const orgs = readPreview()
  const org = orgs.find(item => item.id === (args.org_id || args.p_org_id))
  const groupOrg = orgs.find(item => item.groups?.some(group => group.id === args.group_id))
  const group = groupOrg?.groups.find(item => item.id === args.group_id)
  const me = { student_id: previewUser.id, student_code: '48371926', email: previewUser.email, first_name: 'Preview', last_name: 'Student', department: 'Computer Science', role: 'member' }
  const save = () => sessionStorage.setItem(key, JSON.stringify(orgs))

  switch (name) {
    case 'search_organisations':
      return [
        { id: 'demo-campus', name: 'Campus Collective University', verification_status: 'verified', member_count: orgs.find(item => item.id === 'demo-campus')?.members.length || demoMembers.length },
        ...orgs.filter(item => item.id !== 'demo-campus').map(item => ({ id: item.id, name: item.name, verification_status: item.verification_status || 'unverified', member_count: item.members.length })),
      ].filter(item => item.name.toLowerCase().includes(args.search_name.trim().toLowerCase()))
    case 'join_organisation_by_id':
      if (args.org_id === 'demo-campus') return organisationRequest('join_organisation', { code: 'studentvault-demo' })
      if (orgs.some(item => item.id === args.org_id)) return args.org_id
      throw new Error('Organisation not found.')
    case 'am_i_platform_admin':
      return false
    case 'my_organisations':
      return orgs.map(item => ({
        ...item,
        verification_status: item.verification_status || 'unverified',
        domain_status: item.domain_status || 'not_verified',
        domain_verified: Boolean(item.domain_verified),
        identity_status: item.identity_status || 'not_submitted',
        member_count: item.members.length,
      }))
    case 'create_organisation': {
      const id = crypto.randomUUID()
      orgs.push({
        id,
        name: args.org_name.trim(),
        role: 'owner',
        verification_status: 'unverified',
        domain_status: 'not_verified',
        domain_verified: false,
        identity_status: 'not_submitted',
        invite_code: crypto.randomUUID().replaceAll('-', ''),
        members: [{ ...me, role: 'owner' }],
      })
      save()
      return id
    }
    case 'register_organisation': {
      const id = crypto.randomUUID()
      const domain = normalizeDomain(args.p_website_domain || args.p_website_url)
      orgs.push({
        id,
        name: args.p_name.trim(),
        organisation_type: args.p_type,
        official_email: args.p_official_email.trim().toLowerCase(),
        website_url: args.p_website_url.trim(),
        website_domain: domain,
        address: args.p_address.trim(),
        description: args.p_description || '',
        logo_url: args.p_logo_url || null,
        institution_name: args.p_institution_name || null,
        affiliation_info: args.p_affiliation_info || null,
        registered_company_name: args.p_registered_company_name || null,
        company_registration_id: args.p_company_registration_id || null,
        registered_address: args.p_registered_address || null,
        verification_status: 'unverified',
        domain_status: 'not_verified',
        domain_verified: false,
        identity_status: 'not_submitted',
        created_at: new Date().toISOString(),
        role: 'owner',
        invite_code: crypto.randomUUID().replaceAll('-', ''),
        members: [{ ...me, role: 'owner' }],
        domain_verifications: [],
        identity_requests: [],
      })
      save()
      return id
    }
    case 'organisation_details':
      if (!org) throw new Error('Organisation not found.')
      return {
        ...org,
        verification_status: org.verification_status || 'unverified',
        domain_status: org.domain_status || 'not_verified',
        domain_verified: Boolean(org.domain_verified),
        identity_status: org.identity_status || 'not_submitted',
      }
    case 'verification_overview':
      if (!org) throw new Error('Organisation not found.')
      return {
        organisation: {
          ...org,
          verification_status: org.verification_status || 'unverified',
          domain_status: org.domain_status || 'not_verified',
          domain_verified: Boolean(org.domain_verified),
          identity_status: org.identity_status || 'not_submitted',
        },
        domain_verifications: org.domain_verifications || [],
        identity_requests: org.identity_requests || [],
      }
    case 'submit_identity_verification': {
      if (!org) throw new Error('Organisation not found.')
      const req = {
        request_id: crypto.randomUUID(),
        verification_mode: args.p_mode || 'standard',
        proof_file_path: args.p_proof_file_path || null,
        supporting_url: args.p_supporting_url || null,
        registration_reference: args.p_registration_reference || null,
        evidence_notes: args.p_evidence_notes || null,
        identity_status: 'pending_review',
        admin_notes: null,
        submitted_at: new Date().toISOString(),
        reviewed_at: null,
      }
      org.identity_requests = [req, ...(org.identity_requests || [])]
      org.identity_status = 'pending_review'
      org.verification_status = recomputePreviewStatus(org)
      save()
      return req.request_id
    }
    case 'update_organisation_profile': {
      if (!org || org.role !== 'owner') throw new Error('Only the organisation owner can update organisation details.')
      const nextDomain = args.p_website_domain ? normalizeDomain(args.p_website_domain) : org.website_domain
      const domainChanged = nextDomain !== org.website_domain
      Object.assign(org, {
        name: args.p_name?.trim() || org.name,
        official_email: args.p_official_email?.trim().toLowerCase() || org.official_email,
        website_url: args.p_website_url?.trim() || org.website_url,
        website_domain: nextDomain,
        address: args.p_address?.trim() || org.address,
        description: args.p_description ?? org.description,
        institution_name: args.p_institution_name ?? org.institution_name,
        affiliation_info: args.p_affiliation_info ?? org.affiliation_info,
        registered_company_name: args.p_registered_company_name ?? org.registered_company_name,
        company_registration_id: args.p_company_registration_id ?? org.company_registration_id,
        registered_address: args.p_registered_address ?? org.registered_address,
      })
      if (domainChanged) {
        org.domain_verified = false
        org.domain_status = 'not_verified'
        org.domain_verified_at = null
        org.verification_status = recomputePreviewStatus(org)
      }
      save()
      return
    }
    case 'join_organisation': {
      if (args.code.trim().toLowerCase() !== 'studentvault-demo') throw new Error('Try studentvault-demo to join the sample organisation.')
      let demo = orgs.find(item => item.id === 'demo-campus')
      if (!demo) {
        demo = {
          id: 'demo-campus',
          name: 'Campus Collective University',
          organisation_type: 'college',
          website_domain: 'campuscollective.edu',
          website_url: 'https://campuscollective.edu',
          verification_status: 'verified',
          domain_status: 'verified',
          domain_verified: true,
          identity_status: 'approved',
          role: 'member',
          members: [...demoMembers, me],
        }
        orgs.push(demo)
      }
      save()
      return demo.id
    }
    case 'organisation_directory': return org?.members || []
    case 'member_portfolio': return { certificates: previewCertificates, projects: previewProjects.map(p => ({ ...p, technologies: p.tech_uses.map(t => t.technology_name) })) }
    case 'organisation_groups':
      if (!org) throw new Error('Join this organisation to view its groups.')
      return (org.groups || []).map(item => ({
        id: item.id, name: item.name, description: item.description || '', member_count: item.members.length,
        my_role: item.members.find(member => member.student_id === previewUser.id)?.role || null,
        head_id: item.members.find(member => member.role === 'group_head')?.student_id || null,
        head_name: (() => { const head = item.members.find(member => member.role === 'group_head'); return head ? head.first_name + ' ' + head.last_name : '' })()
      }))
    case 'create_organisation_group': {
      if (!org || !['owner', 'administrator'].includes(org.role)) throw new Error('Only organisation owners and administrators can create groups.')
      const head = org.members.find(member => member.student_id === args.head_id)
      if (!head) throw new Error('Choose a Group Head from this organisation.')
      if (args.group_name.trim().length < 2 || args.group_name.trim().length > 80) throw new Error('Use a group name between 2 and 80 characters.')
      const id = crypto.randomUUID()
      if (args.group_description != null && (args.group_description.trim().length < 2 || args.group_description.trim().length > 600)) throw new Error('Use a description between 2 and 600 characters.')
      org.groups = [...(org.groups || []), { id, name: args.group_name.trim(), description: args.group_description?.trim() || '', members: [{ ...head, role: 'group_head' }], shares: {} }]
      save(); return id
    }
    case 'set_organisation_group_description':
      if (!group || (!['owner', 'administrator'].includes(groupOrg.role) && !group.members.some(member => member.student_id === previewUser.id && member.role === 'group_head'))) throw new Error('Only organisation administrators and the Group Head can edit this description.')
      if (args.group_description == null || args.group_description.trim().length < 2 || args.group_description.trim().length > 600) throw new Error('Use a description between 2 and 600 characters.')
      group.description = args.group_description.trim(); save(); return
    case 'join_organisation_group':
      if (!groupOrg?.members.some(member => member.student_id === previewUser.id)) throw new Error('Join the organisation before joining this group.')
      if (!group.members.some(member => member.student_id === previewUser.id)) group.members.push(me)
      group.invitations = (group.invitations || []).filter(id => id !== previewUser.id)
      save(); return
    case 'my_group_invitations':
      if (!org) throw new Error('Join this organisation to view group invitations.')
      return (org.groups || []).filter(item => item.invitations?.includes(previewUser.id)).map(item => ({ group_id: item.id, group_name: item.name }))
    case 'organisation_group_invitations':
      if (!group || !['owner', 'administrator'].includes(groupOrg.role)) throw new Error('Only organisation owners and administrators can view group invitations.')
      return (group.invitations || []).map(id => groupOrg.members.find(member => member.student_id === id)).filter(Boolean)
    case 'invite_organisation_group_member':
      if (!group || !['owner', 'administrator'].includes(groupOrg.role)) throw new Error('Only organisation owners and administrators can invite group members.')
      if (!groupOrg.members.some(member => member.student_id === args.target)) throw new Error('Choose a member of this organisation.')
      if (group.members.some(member => member.student_id === args.target)) throw new Error('This student is already in the group.')
      if (group.invitations?.includes(args.target)) throw new Error('This student already has a group invitation.')
      group.invitations = [...(group.invitations || []), args.target]; save(); return
    case 'respond_group_invitation':
      if (!group?.invitations?.includes(previewUser.id)) throw new Error('Group invitation not found.')
      if (args.accept_invite && !group.members.some(member => member.student_id === previewUser.id)) group.members.push(me)
      group.invitations = group.invitations.filter(id => id !== previewUser.id); save(); return
    case 'cancel_group_invitation':
      if (!group || !['owner', 'administrator'].includes(groupOrg.role)) throw new Error('Only organisation owners and administrators can cancel group invitations.')
      group.invitations = (group.invitations || []).filter(id => id !== args.target); save(); return
    case 'leave_organisation_group':
      if (group?.members.find(member => member.student_id === previewUser.id)?.role === 'group_head') throw new Error('Ask an administrator to assign another Group Head first.')
      if (group) { group.members = group.members.filter(member => member.student_id !== previewUser.id); delete group.shares[previewUser.id]; save() }
      return
    case 'assign_group_head': {
      if (!group || !['owner', 'administrator'].includes(groupOrg.role)) throw new Error('Only organisation owners and administrators can assign Group Heads.')
      const head = groupOrg.members.find(member => member.student_id === args.target)
      if (!head) throw new Error('Choose a Group Head from this organisation.')
      group.members = group.members.map(member => member.role === 'group_head' ? { ...member, role: 'member' } : member)
      if (group.members.some(member => member.student_id === args.target)) group.members = group.members.map(member => member.student_id === args.target ? { ...member, role: 'group_head' } : member)
      else group.members.push({ ...head, role: 'group_head' })
      save(); return
    }
    case 'delete_organisation_group':
      if (!group || !['owner', 'administrator'].includes(groupOrg.role)) throw new Error('Only organisation owners and administrators can delete groups.')
      groupOrg.groups = groupOrg.groups.filter(item => item.id !== args.group_id)
      save(); return
    case 'organisation_group_directory':
      if (!group || !groupOrg.members.some(member => member.student_id === previewUser.id)) throw new Error('Join this organisation to view group members.')
      return group.members
    case 'set_group_shares':
      if (!group?.members.some(member => member.student_id === previewUser.id)) throw new Error('Join this group before sharing work.')
      if (args.certificate_ids.some(id => !previewCertificates.some(item => item.certificate_id === id)) || args.project_ids.some(id => !previewProjects.some(item => item.project_id === id))) throw new Error('You can share only items from your own collection.')
      group.shares[previewUser.id] = { certificate_ids: args.certificate_ids, project_ids: args.project_ids }
      save(); return
    case 'group_portfolio': {
      if (!group?.members.some(member => member.student_id === args.target)) throw new Error('This student is not in the group.')
      if (!groupOrg.members.some(member => member.student_id === previewUser.id)) throw new Error('Join this organisation to view group work.')
      const shared = group.shares[args.target] || { certificate_ids: [], project_ids: [] }
      return {
        certificates: previewCertificates.filter(item => shared.certificate_ids.includes(item.certificate_id)),
        projects: previewProjects.filter(item => shared.project_ids.includes(item.project_id))
      }
    }
    case 'rename_organisation':
      if (org?.role !== 'owner') throw new Error('Only the owner can rename this organisation.')
      if (args.org_name.trim().length < 2 || args.org_name.trim().length > 80) throw new Error('Use a name between 2 and 80 characters.')
      org.name = args.org_name.trim(); save(); return
    case 'invite_organisation_member': {
      if (!org || !['owner', 'administrator'].includes(org.role)) throw new Error('Only owners and administrators can invite members.')
      if (!['member', 'administrator'].includes(args.member_role) || (org.role === 'administrator' && args.member_role !== 'member')) throw new Error('You cannot assign this role.')
      const email = args.member_email.trim().toLowerCase()
      if ((email === previewUser.email && org.members.some(member => member.student_id === previewUser.id)) || org.members.some(member => member.email === email)) throw new Error('This student is already a member.')
      if (org.invitations?.some(invitation => invitation.email === email)) throw new Error('This student already has an invitation.')
      org.invitations = [...(org.invitations || []), { student_id: crypto.randomUUID(), email, role: args.member_role }]
      save(); return
    }
    case 'invite_organisation_member_by_id': {
      if (!org || !['owner', 'administrator'].includes(org.role)) throw new Error('Only owners and administrators can invite members.')
      if (!/^[0-9]{8}$/.test(args.member_code)) throw new Error('Enter an 8-digit Student ID.')
      const student = [me, ...demoMembers].find(member => member.student_code === args.member_code)
      if (!student) throw new Error('No student account was found for that Student ID.')
      return organisationRequest('invite_organisation_member', { ...args, member_email: student.email })
    }
    case 'organisation_invitations':
      if (!org || !['owner', 'administrator'].includes(org.role)) throw new Error('Only owners and administrators can view invitations.')
      return org.invitations || []
    case 'my_organisation_invitations': return orgs.flatMap(item => (item.invitations || []).filter(invitation => invitation.email === previewUser.email).map(invitation => ({ organisation_id: item.id, organisation_name: item.name, role: invitation.role })))
    case 'respond_organisation_invitation': {
      const invitation = org?.invitations?.find(item => item.email === previewUser.email)
      if (!invitation) throw new Error('Invitation not found.')
      if (args.accept_invite) org.members.push({ ...me, role: invitation.role })
      org.invitations = org.invitations.filter(item => item !== invitation)
      save(); return
    }
    case 'cancel_organisation_invitation':
      if (!org || !['owner', 'administrator'].includes(org.role)) throw new Error('Only owners and administrators can cancel invitations.')
      org.invitations = (org.invitations || []).filter(item => item.student_id !== args.target)
      save(); return
    case 'delete_organisation':
      if (org?.role !== 'owner') throw new Error('Only the owner can delete this organisation.')
      sessionStorage.setItem(key, JSON.stringify(orgs.filter(item => item.id !== args.org_id))); return
    case 'manage_organisation_member':
      if (!org) throw new Error('Membership not found.')
      if (args.new_role && (org.role !== 'owner' || !['member', 'administrator'].includes(args.new_role))) throw new Error('Only the owner can assign roles.')
      if (org.members.find(m => m.student_id === args.target)?.role === 'owner') throw new Error('The owner cannot be removed or demoted.')
      if (!args.new_role && args.target !== previewUser.id && org.role !== 'owner' && !(org.role === 'administrator' && org.members.find(m => m.student_id === args.target)?.role === 'member')) throw new Error('You cannot remove this member.')
      if (!args.new_role && org.groups?.some(group => group.members.some(member => member.student_id === args.target && member.role === 'group_head'))) throw new Error('Assign another Group Head before removing this member.')
      if (args.new_role) org.members = org.members.map(m => m.student_id === args.target ? { ...m, role: args.new_role } : m)
      else {
        org.members = org.members.filter(m => m.student_id !== args.target)
        org.groups?.forEach(group => { group.members = group.members.filter(member => member.student_id !== args.target); group.invitations = (group.invitations || []).filter(id => id !== args.target); delete group.shares[args.target] })
      }
      sessionStorage.setItem(key, JSON.stringify(orgs.filter(item => item.members.some(m => m.student_id === previewUser.id))))
      return
    case 'rotate_organisation_invite':
      org.invite_code = crypto.randomUUID().replaceAll('-', '')
      save(); return
    default: throw new Error('Unknown organisation action')
  }
}
