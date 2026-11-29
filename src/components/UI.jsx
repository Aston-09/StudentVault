import { Upload, FolderOpen } from 'lucide-react'

export function PageHeader({ title, description, children }) {
  return <header className="page-header"><div><h1>{title}</h1><p>{description}</p></div>{children && <div className="header-actions">{children}</div>}</header>
}

export function Field({ label, hint, children }) {
  return <label className="field"><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>
}

export function EmptyState({ title, description }) {
  return <div className="empty-state"><FolderOpen size={36} strokeWidth={1.2} /><h2>{title}</h2><p>{description}</p></div>
}

export function UploadField({ inputRef, onChange, file, accept, description }) {
  return <div className="upload-field"><span className="field-label">Attachment</span><div className="upload-area"><Upload size={24} strokeWidth={1.5} /><div><label className="upload-label">Choose a file<input type="file" ref={inputRef} onChange={onChange} accept={accept} className="sr-only" /></label><p>{file ? file.name : description}</p></div></div><span className="field-hint">Maximum file size: 10 MB</span></div>
}

