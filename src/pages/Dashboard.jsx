import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Award, FolderOpen, Plus } from 'lucide-react'
import OrganisationHub from '../components/OrganisationHub'
import { SceneryToggle } from '../components/Scenery'
import { useSceneryMotion } from '../lib/useSceneryMotion'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { previewMode, previewCertificates, previewProjects } from '../lib/preview'

export default function Dashboard() {
  const { user } = useAuth()
  const { paused, toggle } = useSceneryMotion()
  const [vault, setVault] = useState(previewMode ? {
    certificates: [...previewCertificates].reverse(), projects: [...previewProjects].reverse(),
    certCount: previewCertificates.length, projectCount: previewProjects.length,
  } : { certificates: [], projects: [], certCount: 0, projectCount: 0 })
  const [loading, setLoading] = useState(!previewMode)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (previewMode || !user) return
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(false)
      try {
        const [certs, projects] = await Promise.all([
          supabase.from('certificate').select('certificate_id,title,issuer,issue_date', { count: 'exact' }).order('issue_date', { ascending: false }).limit(3),
          supabase.from('project').select('project_id,title,start_date', { count: 'exact' }).order('start_date', { ascending: false }).limit(3),
        ])
        if (certs.error || projects.error) throw new Error('Unable to load your vault')
        if (!cancelled) setVault({ certificates: certs.data || [], projects: projects.data || [], certCount: certs.count || 0, projectCount: projects.count || 0 })
      } catch {
        if (!cancelled) setError(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [user, attempt])

  const collections = [
    { title: 'Certificates', path: '/certificates', icon: Award, count: vault.certCount, records: vault.certificates, action: 'Add certificate', description: 'The milestones you’ve earned.', empty: 'Your first achievement belongs here.' },
    { title: 'Projects', path: '/projects', icon: FolderOpen, count: vault.projectCount, records: vault.projects, action: 'Add project', description: 'The ideas you’ve made real.', empty: 'Give your next idea a home.' },
  ]

  return (
    <div className="page dashboard-page">
      <section className="dashboard-intro" data-paused={paused}>
        <div className="intro-copy"><h1>Your work,<br />coming together.</h1><p>Every project. Every achievement.<br />A collection that grows with you.</p></div>
        <img src="/artwork/campus-hd.webp" alt="" width={2172} height={724} decoding="async" />
      <div className="intro-motion"><SceneryToggle paused={paused} onToggle={toggle} /></div>
      </section>
      <div className="collection-heading"><h2>Your collections</h2><span>Room for everything you’re becoming.</span></div>
      {error ? <div className="feedback feedback-error" role="alert"><span>Your collections couldn’t be loaded.</span><button className="button button-secondary" onClick={() => setAttempt(value => value + 1)}>Try again</button></div> : <div className="collection-grid" aria-busy={loading}>
        {collections.map(({ title, path, icon: Icon, count, records, action, description, empty }) => <section className="collection" key={path}>
          <div className="collection-top"><Icon size={24} strokeWidth={1.4} /><span className="collection-count">{loading ? '…' : `${count} ${title.toLowerCase()}`}</span></div>
          <h3><Link to={path}>{title}</Link></h3><p className="collection-description">{description}</p>
          <div className="collection-records">
            {loading ? <div className="collection-skeleton" role="status" aria-label="Loading your collections"><span /><span /><span /></div> : records.length ? records.map(record => <Link to={path} key={record.certificate_id || record.project_id} className="collection-record"><span>{record.title}</span><span>{new Date(`${record.issue_date || record.start_date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span></Link>) : <p className="collection-empty">{empty}</p>}
          </div>
          <div className="collection-actions"><Link to={`${path}?add=true`} className="button button-secondary"><Plus size={16} />{action}</Link><Link to={path} className="button button-text" aria-label={`View all ${title.toLowerCase()}`}>View all</Link></div>
        </section>)}
      </div>}
      <OrganisationHub compact />
    </div>
  )
}
