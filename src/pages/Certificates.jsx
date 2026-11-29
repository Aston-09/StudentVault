import CertificateBookshelf from '../components/CertificateBookshelf'
import { PageHeader, Field, UploadField } from '../components/UI'
import { useState, useEffect, useRef } from 'react'
import { Plus, X, Award } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { validateUpload } from '../lib/uploadPolicy'
import { previewCertificates, previewMode } from '../lib/preview'
import { useAuth } from '../contexts/AuthContext'

export default function Certificates() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const [certificates, setCertificates] = useState([])
  const [categories, setCategories] = useState([])
  const [showAddForm, setShowAddForm] = useState(searchParams.get('add') === 'true')
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef()
  const previewFiles = useRef([])

  useEffect(() => () => previewFiles.current.forEach(url => URL.revokeObjectURL(url)), [])

  const [formData, setFormData] = useState({
    title: '',
    issuer: '',
    description: '',
    issue_date: '',
    category_name: '',
    file: null
  })

  useEffect(() => {
    fetchData()
  }, [user])

  async function fetchData() {
    if (previewMode) {
      setCategories(previewCertificates.map(({ category_name }) => ({ category_name })))
      setCertificates(previewCertificates)
      return
    }
    if (!user) return
    setLoading(true)
    
    // Fetch categories
    const { data: cats } = await supabase.from('category').select('*')
    setCategories(cats || [])

    // Fetch certificates
    const { data: certs } = await supabase.from('certificate').select('*').order('issue_date', { ascending: false })
    setCertificates(certs || [])
    
    setLoading(false)
  }

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value })
  }

  const handleFileChange = (e) => {
    setFormData({ ...formData, file: e.target.files[0] })
  }

  const handleAddCertificate = async (e) => {
    e.preventDefault()
    if (!formData.file) return alert("Please select a file to upload")
    
    setUploading(true)

    try {
      const { extension: fileExt, contentType } = validateUpload(formData.file, ['pdf', 'jpg', 'jpeg', 'png'])
      if (previewMode) {
        const previewUrl = URL.createObjectURL(formData.file)
        previewFiles.current.push(previewUrl)
        setCertificates(current => [...current, { ...formData, file: undefined, certificate_id: crypto.randomUUID(), file_path: '', preview_url: previewUrl, preview_type: contentType }])
        setFormData({ title: '', issuer: '', description: '', issue_date: '', category_name: '', file: null })
        setShowAddForm(false)
        return
      }
      // 1. Ensure category exists
      const catExists = categories.find(c => c.category_name.toLowerCase() === formData.category_name.toLowerCase())
      if (!catExists) {
        await supabase.from('category').insert({
          student_id: user.id,
          category_name: formData.category_name
        })
      }

      // 2. Upload file
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`
      const filePath = `certificates/${user.id}/${fileName}`

      const { error: uploadError } = await supabase.storage
        .from('student-files')
        .upload(filePath, formData.file, { contentType })

      if (uploadError) throw uploadError

      // 3. Insert certificate record
      const { error: dbError } = await supabase.from('certificate').insert({
        student_id: user.id,
        title: formData.title,
        issuer: formData.issuer,
        description: formData.description,
        issue_date: formData.issue_date,
        category_name: formData.category_name,
        file_path: filePath
      })

      if (dbError) throw dbError

      // Reset & Refresh
      setFormData({ title: '', issuer: '', description: '', issue_date: '', category_name: '', file: null })
      setShowAddForm(false)
      fetchData()
    } catch (error) {
      alert("Error adding certificate: " + error.message)
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (cert) => {
    if (previewMode) return
    if (!window.confirm(`Are you sure you want to delete ${cert.title}?`)) return
    
    // Delete record
    const { error } = await supabase.from('certificate').delete().eq('certificate_id', cert.certificate_id)
    if (error) { alert(error.message); return false }
    
    // Delete file
    await supabase.storage.from('student-files').remove([cert.file_path])
    
    fetchData()
    return true
  }

  const handleDownload = async (filePath) => {
    if (previewMode) return
    const { data, error } = await supabase.storage.from('student-files').createSignedUrl(filePath, 60)
    if (error) alert("Error fetching file")
    else window.open(data.signedUrl, '_blank')
  }

  return (
    <div className="page certificate-page">
      <PageHeader title="Certificates" description="A home for your hard-earned achievements.">
        <button className="button button-primary" onClick={() => setShowAddForm(!showAddForm)} aria-expanded={showAddForm} aria-controls="certificate-form">{showAddForm ? <X size={18} /> : <Plus size={18} />}{showAddForm ? 'Close form' : 'Add certificate'}</button>
      </PageHeader>
      {showAddForm && <section className="panel form-panel" id="certificate-form">
        <div className="section-heading"><Award size={22} /><div><h2>New certificate</h2><p>A few details to keep your achievement organized.</p></div></div>
        <form onSubmit={handleAddCertificate}>
          <div className="form-grid">
            <Field label="Certificate title"><input required name="title" value={formData.title} onChange={handleInputChange} placeholder="e.g. AWS Cloud Practitioner" /></Field>
            <Field label="Issued by"><input required name="issuer" value={formData.issuer} onChange={handleInputChange} placeholder="e.g. Amazon Web Services" /></Field>
            <Field label="Issue date"><input required type="date" name="issue_date" value={formData.issue_date} onChange={handleInputChange} /></Field>
            <Field label="Category"><input required list="categories" name="category_name" value={formData.category_name} onChange={handleInputChange} placeholder="e.g. Cloud Computing" /><datalist id="categories">{categories.map(c => <option key={c.category_name} value={c.category_name} />)}</datalist></Field>
            <div className="full-width"><Field label="Description" hint="What did you learn or achieve?"><textarea name="description" maxLength={4000} rows={3} value={formData.description} onChange={handleInputChange} placeholder="Tell the story behind this certificate…" /></Field></div>
          </div>
          <UploadField inputRef={fileInputRef} onChange={handleFileChange} file={formData.file} accept=".pdf,.jpg,.jpeg,.png" description="PDF, JPG, or PNG" />
          <div className="form-actions">{previewMode && <span className="field-hint">Preview books stay local and reset when you leave this page.</span>}<button type="button" className="button button-secondary" onClick={() => setShowAddForm(false)}>Cancel</button><button type="submit" disabled={uploading} className="button button-primary">{uploading ? 'Uploading…' : 'Save certificate'}</button></div>
        </form>
      </section>}
      {loading ? <p className="field-hint" role="status">Loading your library…</p> : <CertificateBookshelf certificates={certificates} onDelete={handleDelete} onDownload={handleDownload} />}
    </div>
  )
}
