import { supabase } from './supabase'
import { previewMode, previewUser, previewCertificates, previewProjects } from './preview'

const key = 'studentvault:organisations-preview'
function readPreview() {
  try { return JSON.parse(sessionStorage.getItem(key)) || [] } catch { return [] }
}
const demoMembers = [
  { student_id: 'demo-ava', first_name: 'Ava', last_name: 'Shah', department: 'Design', role: 'owner' },
  { student_id: 'demo-arjun', first_name: 'Arjun', last_name: 'Rao', department: 'Computer Science', role: 'member' },
]
export async function organisationRequest(name, args = {}) {
  if (!previewMode) {
    const { data, error } = await supabase.rpc(name, args)
    if (error) throw new Error(error.code === 'PGRST202' ? 'Organisations need the database migration. See the setup instructions in README.' : error.message)
    return data
  }
  const orgs = readPreview()
  const org = orgs.find(item => item.id === args.org_id)
  const me = { student_id: previewUser.id, first_name: 'Preview', last_name: 'Student', department: 'Computer Science', role: 'member' }
  const save = () => sessionStorage.setItem(key, JSON.stringify(orgs))
  switch (name) {
    case 'my_organisations': return orgs.map(item => ({ ...item, member_count: item.members.length }))
    case 'create_organisation': {
      const id = crypto.randomUUID()
      orgs.push({ id, name: args.org_name.trim(), role: 'owner', invite_code: crypto.randomUUID().replaceAll('-', ''), members: [{ ...me, role: 'owner' }] })
      sessionStorage.setItem(key, JSON.stringify(orgs)); return id
    }
    case 'join_organisation': {
      if (args.code.trim().toLowerCase() !== 'studentvault-demo') throw new Error('Try studentvault-demo to join the sample organisation.')
      let demo = orgs.find(item => item.id === 'demo-campus')
      if (!demo) { demo = { id: 'demo-campus', name: 'Campus Collective', role: 'member', members: [...demoMembers, me] }; orgs.push(demo) }
      sessionStorage.setItem(key, JSON.stringify(orgs)); return demo.id
    }
    case 'organisation_directory': return org?.members || []
    case 'member_portfolio': return { certificates: previewCertificates, projects: previewProjects.map(p => ({ ...p, technologies: p.tech_uses.map(t => t.technology_name) })) }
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
      if (args.new_role) org.members = org.members.map(m => m.student_id === args.target ? { ...m, role: args.new_role } : m)
      else org.members = org.members.filter(m => m.student_id !== args.target)
      sessionStorage.setItem(key, JSON.stringify(orgs.filter(item => item.members.some(m => m.student_id === previewUser.id))))
      return
    case 'rotate_organisation_invite':
      org.invite_code = crypto.randomUUID().replaceAll('-', '')
      sessionStorage.setItem(key, JSON.stringify(orgs)); return
    default: throw new Error('Unknown organisation action')
  }
}
