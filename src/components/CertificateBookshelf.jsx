import { Award, ArrowLeft, Download, Trash2, BookOpen, GraduationCap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { previewMode } from '../lib/preview'

const colors = ['#305953', '#555675', '#785b49', '#3e626e', '#63506a', '#576342']
const dateLabel = value => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })

export default function CertificateBookshelf({ certificates, onDelete, onDownload }) {
  const [selected, setSelected] = useState(null)
  const lastBook = useRef(null)

  useEffect(() => {
    if (!selected && lastBook.current) (document.getElementById(lastBook.current) || document.getElementById('library-title'))?.focus()
  }, [selected])

  function closeBook() {
    setSelected(null)
  }

  if (selected) return <CertificateReader key={selected.certificate_id} certificate={selected} onClose={closeBook} onDelete={onDelete} onDownload={onDownload} />

  return <section className="certificate-library" aria-label="Certificate bookshelf">
    <div className="library-heading"><h2 id="library-title" tabIndex={-1}>{certificates.length} {certificates.length === 1 ? 'achievement' : 'achievements'}</h2><p>Open a book. Revisit a milestone.</p></div>
    <div className="bookshelf">
      {certificates.map((certificate, index) => <div key={certificate.certificate_id} className="book-slot" style={{ '--book-color': colors[index % colors.length] }}><button id={`certificate-book-${certificate.certificate_id}`} className="shelf-book" onClick={e => { lastBook.current = e.currentTarget.id; setSelected(certificate) }} aria-label={`Open certificate: ${certificate.title}`}>
        <span className="book-cover"><Award size={25} strokeWidth={1.2} /><strong>{certificate.title}</strong><span>{certificate.issuer}</span><small>{new Date(`${certificate.issue_date}T12:00:00`).getFullYear()}</small></span>
      </button><span className="book-category">{certificate.category_name}</span></div>)}
      {certificates.length === 0 && <div className="empty-shelf"><BookOpen size={32} strokeWidth={1.3} /><h3>A shelf for your achievements</h3><p>Add your first certificate. Every achievement becomes a book.</p></div>}
    </div>
  </section>
}

function CertificateReader({ certificate, onClose, onDelete, onDownload }) {
  const cleanPath = (certificate.file_path || '').trim().replace(/^\/+/, '').replace(/^student-files\//, '')
  const [file, setFile] = useState({
    url: certificate.preview_url || '',
    error: !previewMode && !cleanPath ? 'No certificate file is attached to this entry.' : '',
    loading: !previewMode && Boolean(cleanPath),
  })
  const [page, setPage] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const heading = useRef(null)

  useEffect(() => {
    heading.current?.focus()
    if (previewMode || !cleanPath) return
    let cancelled = false
    async function load() {
      try {
        const { data, error } = await supabase.storage.from('student-files').createSignedUrl(cleanPath, 900)
        if (error) throw error
        if (!cancelled) setFile({ url: data.signedUrl, error: '', loading: false })
      } catch (err) {
        console.error('Certificate load error:', err)
        if (!cancelled) {
          const detail = err?.message ? ` (${err.message})` : ''
          setFile({
            url: '',
            error: `The certificate could not be loaded${detail}. Close this book and try again.`,
            loading: false,
          })
        }
      }
    }
    load()
    return () => { cancelled = true }
  }, [cleanPath, attempt])

  const retryLoad = () => {
    setFile({ url: '', error: '', loading: true })
    setAttempt(a => a + 1)
  }

  const isPdf = certificate.preview_type === 'application/pdf' || /\.pdf$/i.test(cleanPath)

  return <section className="certificate-reader" onKeyDown={e => { if (e.key === 'Escape') onClose() }} aria-label="Open certificate book">
    <div className="reader-toolbar"><button className="button button-secondary" onClick={onClose}><ArrowLeft size={17} />Back to bookshelf</button><div className="action-row"><button className="button button-text" disabled={previewMode} onClick={() => onDownload(cleanPath)}><Download size={17} />Download</button><button className="icon-button danger" disabled={previewMode} aria-label="Delete certificate" onClick={async () => { if (await onDelete(certificate)) onClose() }}><Trash2 size={17} /></button></div></div>
    <h2 ref={heading} tabIndex={-1} className="reader-title">{certificate.title}</h2>
    <div className="book-page-controls" aria-label="Book pages"><button className="button button-secondary" aria-pressed={page === 0} onClick={() => setPage(0)}>1 · Certificate</button><button className="button button-secondary" aria-pressed={page === 1} onClick={() => setPage(1)}>2 · Details</button></div>
    <div className="open-book" data-page={page}>
      <section className="certificate-paper certificate-document" aria-label="Page 1: certificate">
        <div className="paper-heading"><span>The certificate</span><span>01</span></div>
        {file.loading ? <p className="document-status" role="status">Opening your certificate…</p> : file.error ? <div className="document-status" role="alert"><p>{file.error}</p>{cleanPath && <button type="button" className="button button-secondary" style={{ marginTop: '12px' }} onClick={retryLoad}>Try again</button>}</div> : file.url ? <div className="certificate-file">{isPdf ? <iframe title={`Certificate document: ${certificate.title}`} src={file.url} /> : <img src={file.url} alt={`Certificate for ${certificate.title}`} onError={() => setFile({ url: '', loading: false, error: 'This image could not be displayed. Try uploading a valid PNG or JPG file.' })} />}</div> : <div className="sample-certificate"><GraduationCap size={43} strokeWidth={1.2} /><p>Certificate of completion</p><h3>Preview Student</h3><span>has completed</span><strong>{certificate.title}</strong><span>{certificate.issuer}</span><Award size={35} strokeWidth={1.2} /><small>Sample certificate · frontend preview</small></div>}
      </section>
      <section className="certificate-paper certificate-details" aria-label="Page 2: details">
        <div className="paper-heading"><span>The story behind it</span><span>02</span></div>
        <Award size={27} strokeWidth={1.3} className="details-award" /><h3>{certificate.title}</h3>
        <dl className="certificate-facts"><div><dt>Issued by</dt><dd>{certificate.issuer}</dd></div><div><dt>Date earned</dt><dd>{dateLabel(certificate.issue_date)}</dd></div><div><dt>Category</dt><dd>{certificate.category_name}</dd></div></dl>
        <div className="certificate-description"><h4>Description</h4><p>{certificate.description || 'No description added yet.'}</p></div>
        <span className="paper-signature">Part of your learning journey.</span>
      </section>
    </div>
  </section>
}
