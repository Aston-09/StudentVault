import { PageHeader, Field, EmptyState, UploadField } from '../components/UI'
import { useState, useEffect, useRef } from 'react'
import { Plus, X, FolderKanban, Download, Trash2, Code2, ExternalLink, ImagePlus, ChevronDown, Pencil } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { validateUpload } from '../lib/uploadPolicy'
import { previewMode, previewProjects } from '../lib/preview'
import { useAuth } from '../contexts/AuthContext'

export default function Projects() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const [projects, setProjects] = useState([])
  const [showAddForm, setShowAddForm] = useState(searchParams.get('add') === 'true')
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [expandedProject, setExpandedProject] = useState(null)
  const [editingLink, setEditingLink] = useState(null)
  const [linkDraft, setLinkDraft] = useState('')
  const [linkSaving, setLinkSaving] = useState(false)
  const [linkError, setLinkError] = useState('')
  const fileInputRef = useRef()

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    project_url: '',
    start_date: '',
    end_date: '',
    file: null,
    cover: null,
    technologies: [{ tech: '', role: '' }]
  })

  useEffect(() => {
    fetchData()
  }, [user])

  async function fetchData() {
    if (previewMode) {
      setProjects(previewProjects)
      return
    }
    if (!user) return
    setLoading(true)
    
    // Fetch projects
    const { data: projs } = await supabase.from('project').select('*').order('start_date', { ascending: false })
    
    // For each project, fetch its technologies and roles
    const projectsWithTech = await Promise.all((projs || []).map(async (p) => {
      const { data: uses } = await supabase
        .from('uses')
        .select('role, technology_name')
        .eq('project_id', p.project_id)
        
      const { data: cover } = p.cover_path
        ? await supabase.storage.from('student-files').createSignedUrl(p.cover_path, 3600)
        : { data: null }
      return { ...p, tech_uses: uses || [], cover_url: cover?.signedUrl }
    }))

    setProjects(projectsWithTech)
    setLoading(false)
  }

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value })
  }

  const handleFileChange = (e) => {
    setFormData({ ...formData, file: e.target.files[0] })
  }

  const handleCoverChange = (e) => {
    setFormData({ ...formData, cover: e.target.files[0] })
  }

  const handleTechChange = (index, field, value) => {
    const newTechs = [...formData.technologies]
    newTechs[index][field] = value
    setFormData({ ...formData, technologies: newTechs })
  }

  const addTechField = () => {
    setFormData({ ...formData, technologies: [...formData.technologies, { tech: '', role: '' }] })
  }

  const removeTechField = (index) => {
    const newTechs = [...formData.technologies]
    newTechs.splice(index, 1)
    setFormData({ ...formData, technologies: newTechs })
  }

  const handleAddProject = async (e) => {
    e.preventDefault()
    if (previewMode) return
    if (!formData.file) return alert("Please select a file to upload")
    if (!formData.cover) return alert("Please select a cover photo")
    if (new Date(formData.end_date) < new Date(formData.start_date)) {
      return alert("End date cannot be before start date")
    }
    
    setUploading(true)

    let filePath
    let coverPath
    let createdProjectId
    try {
      const projectUrl = new URL(formData.project_url.trim())
      if (!['http:', 'https:'].includes(projectUrl.protocol)) throw new Error('Project link must start with http:// or https://')
      // 1. Upload file
      const { extension: fileExt, contentType } = validateUpload(formData.file, ['pdf', 'zip', 'jpg', 'jpeg', 'png'])
      const { extension: coverExt, contentType: coverType } = validateUpload(formData.cover, ['jpg', 'jpeg', 'png'])
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`
      filePath = `projects/${user.id}/${fileName}`
      coverPath = `projects/${user.id}/${crypto.randomUUID()}.${coverExt}`

      const { error: uploadError } = await supabase.storage
        .from('student-files')
        .upload(filePath, formData.file, { contentType })

      if (uploadError) throw uploadError

      const { error: coverError } = await supabase.storage
        .from('student-files')
        .upload(coverPath, formData.cover, { contentType: coverType })
      if (coverError) throw coverError

      // 2. Insert PROJECT record
      const { data: projectData, error: dbError } = await supabase.from('project').insert({
        student_id: user.id,
        title: formData.title,
        description: formData.description,
        project_url: projectUrl.href,
        start_date: formData.start_date,
        end_date: formData.end_date,
        file_path: filePath,
        cover_path: coverPath
      }).select().single()

      if (dbError) throw dbError
      createdProjectId = projectData.project_id

      // 3. Save technologies on this project
      for (const t of formData.technologies) {
        if (!t.tech || !t.role) continue;
        
        const techName = t.tech.trim()
        if (!techName) continue
        const { error: useError } = await supabase.from('uses').upsert({
          project_id: projectData.project_id,
          technology_name: techName,
          role: t.role.trim()
        }, { onConflict: 'project_id,technology_name' })
        if (useError) throw useError
      }

      // Reset & Refresh
      setFormData({ title: '', description: '', project_url: '', start_date: '', end_date: '', file: null, cover: null, technologies: [{ tech: '', role: '' }] })
      if (fileInputRef.current) fileInputRef.current.value = ''
      setShowAddForm(false)
      fetchData()
    } catch (error) {
      if (createdProjectId) {
        fetchData()
        alert(`Project saved, but its technologies could not be saved: ${error.message}`)
        return
      }
      if (filePath) await supabase.storage.from('student-files').remove([filePath, coverPath].filter(Boolean))
      alert("Error adding project: " + error.message)
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (proj) => {
    if (previewMode) return
    if (!window.confirm(`Are you sure you want to delete ${proj.title}?`)) return
    
    // Delete record (cascades to USES)
    await supabase.from('project').delete().eq('project_id', proj.project_id)
    
    // Delete file
    await supabase.storage.from('student-files').remove([proj.file_path, proj.cover_path].filter(Boolean))
    
    fetchData()
  }

  const handleDownload = async (filePath) => {
    if (previewMode) return
    const { data, error } = await supabase.storage.from('student-files').createSignedUrl(filePath, 60)
    if (error) alert("Error fetching file")
    else window.open(data.signedUrl, '_blank')
  }

  const safeProjectUrl = (value) => {
    try {
      const url = new URL(value)
      return ['http:', 'https:'].includes(url.protocol) ? url.href : null
    } catch { return null }
  }

  const saveProjectLink = async (event, proj) => {
    event.preventDefault()
    const projectUrl = safeProjectUrl(linkDraft.trim())
    if (!projectUrl) { setLinkError('Enter a full link starting with https:// or http://.'); return }
    setLinkSaving(true); setLinkError('')
    try {
      if (!previewMode) {
        const { error } = await supabase.from('project').update({ project_url: projectUrl }).eq('project_id', proj.project_id).eq('student_id', user.id)
        if (error) throw error
      }
      setProjects(current => current.map(item => item.project_id === proj.project_id ? { ...item, project_url: projectUrl } : item))
      setEditingLink(null)
    } catch (error) { setLinkError(error.message) } finally { setLinkSaving(false) }
  }

  // Derived Attribute Calculation
  const calculateDuration = (start, end) => {
    const d1 = new Date(start)
    const d2 = new Date(end)
    const months = (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth())
    if (months === 0) return "Less than a month"
    if (months === 1) return "1 month"
    return `${months} months`
  }

  return (
    <div className="page">
      <PageHeader title="Projects" description="The ideas you’ve brought to life, all in one place.">
        <button className="button button-primary" onClick={() => setShowAddForm(!showAddForm)} aria-expanded={showAddForm} aria-controls="project-form">{showAddForm ? <X size={18} /> : <Plus size={18} />}{showAddForm ? 'Close form' : 'Add project'}</button>
      </PageHeader>
      {showAddForm && <section className="panel form-panel" id="project-form">
        <div className="section-heading"><FolderKanban size={22} /><div><h2>New project</h2><p>Give your work a place in your portfolio.</p></div></div>
        <form onSubmit={handleAddProject}>
          <div className="form-grid">
            <div className="full-width"><Field label="Project title"><input required name="title" value={formData.title} onChange={handleInputChange} placeholder="e.g. Student Portfolio" /></Field></div>
            <div className="full-width"><Field label="Description"><textarea name="description" rows={3} value={formData.description} onChange={handleInputChange} placeholder="What did you create, and what did you learn?" /></Field></div>
            <div className="full-width"><Field label="Project destination"><input required type="url" name="project_url" value={formData.project_url} onChange={handleInputChange} placeholder="https://example.com/your-project" /></Field><span className="field-hint">Link to your live project, source code, photo gallery, video, or any page you want visitors to see.</span></div>
            <Field label="Start date"><input required type="date" name="start_date" value={formData.start_date} onChange={handleInputChange} /></Field>
            <Field label="End date"><input required type="date" name="end_date" min={formData.start_date} value={formData.end_date} onChange={handleInputChange} /></Field>
          </div>
          <section className="form-section">
            <div className="form-section-header"><h3>Technologies & roles</h3><button type="button" className="button button-text" onClick={addTechField}><Plus size={16} />Add another</button></div>
            {formData.technologies.map((t, index) => <div className="tech-row" key={index}>
              <Field label="Technology"><input required maxLength={80} placeholder="e.g. React" value={t.tech} onChange={e => handleTechChange(index, 'tech', e.target.value)} /></Field>
              <Field label="Your role"><input required placeholder="e.g. Frontend developer" value={t.role} onChange={e => handleTechChange(index, 'role', e.target.value)} /></Field>
              {formData.technologies.length > 1 && <button type="button" className="icon-button" onClick={() => removeTechField(index)} aria-label={`Remove technology ${index + 1}`}><X size={18} /></button>}
            </div>)}
          </section>
          <div className="upload-field"><span className="field-label">Cover photo</span><div className="upload-area"><ImagePlus size={24} strokeWidth={1.5} /><div><label className="upload-label">Choose a cover photo<input required type="file" accept=".jpg,.jpeg,.png" onChange={handleCoverChange} className="sr-only" /></label><p>{formData.cover ? formData.cover.name : 'JPG or PNG, up to 10 MB. This appears on your project card.'}</p></div></div></div>
          <UploadField inputRef={fileInputRef} onChange={handleFileChange} file={formData.file} accept=".pdf,.zip,.jpg,.jpeg,.png" description="PDF, ZIP, JPG, or PNG" />
          <div className="form-actions">{previewMode && <span className="field-hint">Saving is paused in frontend preview.</span>}<button type="button" className="button button-secondary" onClick={() => setShowAddForm(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={uploading || previewMode}>{uploading ? 'Saving…' : 'Save project'}</button></div>
        </form>
      </section>}
      {loading ? <p className="field-hint" role="status">Loading your projects…</p> : projects.length === 0 ? <EmptyState title="Make room for your next idea" description="Add a project and show what you’ve been working on." /> : <div className="record-grid project-grid">
        {projects.map((proj, index) => <article key={proj.project_id} className={`record-card project-card${expandedProject === proj.project_id ? ' is-expanded' : ''}`}>
          <div className="project-visual">{proj.cover_url ? <img src={proj.cover_url} alt={`Cover for ${proj.title}`} loading="lazy" /> : <div className="project-placeholder"><Code2 size={42} strokeWidth={1} /><span>{proj.tech_uses[0]?.technology_name || 'Project'}</span></div>}</div>
          <div className="project-content">
          <div className="project-overline"><span>Project {String(index + 1).padStart(2, '0')}</span><span>{new Date(proj.end_date).getFullYear()}</span></div>
          <div className="project-title-row"><h2>{proj.title}</h2><button className="icon-button" type="button" aria-expanded={expandedProject === proj.project_id} aria-controls={`project-description-${proj.project_id}`} aria-label={`${expandedProject === proj.project_id ? 'Collapse' : 'Expand'} ${proj.title} details`} onClick={() => setExpandedProject(expandedProject === proj.project_id ? null : proj.project_id)}><ChevronDown size={18} /></button></div>
          <p className="project-description" id={`project-description-${proj.project_id}`}>{proj.description || 'A project in your academic portfolio.'}</p>
          <div className="project-facts"><div><span>Timeline</span><strong>{new Date(proj.start_date).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })} — {new Date(proj.end_date).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</strong><small>{calculateDuration(proj.start_date, proj.end_date)}</small></div><div><span>Contribution</span><strong>{[...new Set(proj.tech_uses.map(use => use.role).filter(Boolean))].join(', ') || 'Project creator'}</strong><small>{proj.tech_uses.length} {proj.tech_uses.length === 1 ? 'technology' : 'technologies'}</small></div></div>
          <div className="tech-tags">{proj.tech_uses.map((use, idx) => <span className="tag" key={idx}>{use.technology_name}</span>)}</div>
          {editingLink === proj.project_id && <form className="project-link-editor" onSubmit={event => saveProjectLink(event, proj)}><Field label="Where should Visit project open?"><input autoFocus type="url" required value={linkDraft} onChange={event => setLinkDraft(event.target.value)} placeholder="https://github.com/you/project" /></Field>{linkError && <span className="field-hint" role="alert">{linkError}</span>}<div className="action-row"><button className="button button-primary" disabled={linkSaving}>{linkSaving ? 'Saving…' : 'Save link'}</button><button type="button" className="button button-text" onClick={() => setEditingLink(null)}>Cancel</button></div></form>}
          <div className="record-actions"><div className="project-links">{safeProjectUrl(proj.project_url) ? <><a href={safeProjectUrl(proj.project_url)} target="_blank" rel="noopener noreferrer" className="button button-primary"><ExternalLink size={17} />Visit project</a><button onClick={() => { setEditingLink(proj.project_id); setLinkDraft(proj.project_url || ''); setLinkError('') }} className="button button-text"><Pencil size={15} />Edit link</button></> : <button className="button button-secondary" onClick={() => { setEditingLink(proj.project_id); setLinkDraft(''); setLinkError('') }}><ExternalLink size={17} />Add project link</button>}{proj.file_path && <button onClick={() => handleDownload(proj.file_path)} className="button button-text" disabled={previewMode}><Download size={17} />View file</button>}</div><button onClick={() => handleDelete(proj)} className="icon-button danger" disabled={previewMode} aria-label={`Delete ${proj.title}`}><Trash2 size={17} /></button></div>
          </div>
        </article>)}
      </div>}
    </div>
  )
}
