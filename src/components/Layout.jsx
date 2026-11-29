import { useState } from 'react'
import { Outlet, NavLink, Link, useLocation } from 'react-router-dom'
import { GraduationCap, House, Award, FolderOpen, UserRound, LogOut, ChevronRight, Building2, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { previewMode } from '../lib/preview'
import { useAuth } from '../contexts/AuthContext'

const navItems = [
  { name: 'Dashboard', path: '/', icon: House },
  { name: 'Certificates', path: '/certificates', icon: Award },
  { name: 'Projects', path: '/projects', icon: FolderOpen },
  { name: 'Organisations', path: '/organisations', icon: Building2 },
  { name: 'Profile', path: '/profile', icon: UserRound },
]

export default function Layout() {
  const { user, isPlatformAdmin } = useAuth()
  const { pathname } = useLocation()
  const [organisationTrail, setOrganisationTrail] = useState(null)
  const allNavItems = isPlatformAdmin
    ? [...navItems, { name: 'Admin Review', path: '/admin/verifications', icon: ShieldCheck }]
    : navItems
  const currentPage = allNavItems.find(item => item.path === pathname || (item.path === '/organisations' && pathname.startsWith('/organisations/')))?.name || 'Workspace'
  const breadcrumb = organisationTrail?.pathname === pathname
    ? organisationTrail.items
    : [{ name: currentPage, path: pathname === '/' ? null : allNavItems.find(item => item.name === currentPage)?.path }]
  const initials = previewMode ? 'PS' : (user?.user_metadata?.first_name?.[0] || user?.email?.[0] || 'S').toUpperCase()

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="sidebar">
        <Link to="/" className="brand"><GraduationCap size={29} strokeWidth={1.5} /><span>Student Vault<span className="brand-caption">Your academic portfolio</span></span></Link>
        <nav aria-label="Main navigation" className="main-nav">
          {allNavItems.map(({ name, path, icon: Icon }) => (
            <NavLink key={path} end={path === '/'} to={path} className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
              <Icon size={19} strokeWidth={1.6} /><span>{name}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <p className="sidebar-note">A little space for<br />big ambitions.</p>
          {previewMode ? <p className="preview-note">You’re exploring a sample vault.<br />Changes aren’t saved.</p> : <button className="nav-link logout" onClick={() => supabase.auth.signOut()}><LogOut size={18} />Sign out</button>}
        </div>
      </aside>
      <div className="workspace">
        <header className="workspace-topbar">
          <nav className="workspace-location" aria-label="Breadcrumb"><Link to="/">My workspace</Link>{breadcrumb.map(({ name, path, back }, index) => <span className="breadcrumb-step" key={index}><ChevronRight size={14} aria-hidden="true" />{index === breadcrumb.length - 1 ? <span aria-current="page">{name}</span> : back ? <button type="button" onClick={back}>{name}</button> : <Link to={path}>{name}</Link>}</span>)}</nav>
          <div className="topbar-actions">{previewMode && <span className="preview-badge">Preview</span>}<Link className="account-link" to="/profile" aria-label="Open your profile"><span className="avatar avatar-small">{initials}</span><span>{previewMode ? 'Preview Student' : 'My profile'}</span></Link></div>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}><Outlet context={setOrganisationTrail} /></main>
      </div>
    </div>
  )
}
