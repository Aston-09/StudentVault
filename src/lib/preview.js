export const previewMode = import.meta.env.DEV && import.meta.env.VITE_PREVIEW_MODE === 'true'

export const previewUser = {
  id: '00000000-0000-0000-0000-000000000000',
  email: 'preview@example.com',
  created_at: '2026-01-01T00:00:00Z'
}

export const previewCertificate = {
  certificate_id: 'preview-certificate',
  title: 'Cloud Computing Fundamentals',
  issuer: 'Example Academy',
  description: 'An introduction to cloud architecture, secure storage, and deploying applications. This sample book shows how certificates and their stories live together in your library.',
  issue_date: '2026-06-15',
  category_name: 'Cloud Computing',
  file_path: ''
}

export const previewCertificates = [
  previewCertificate,
  {
    certificate_id: 'preview-certificate-design',
    title: 'UX Design Foundations',
    issuer: 'Example Academy',
    description: 'A sample certificate for exploring the library layout and details page.',
    issue_date: '2026-08-20',
    category_name: 'Design',
    file_path: ''
  },
  {
    certificate_id: 'preview-certificate-data',
    title: 'Data Analysis Essentials',
    issuer: 'Example Academy',
    description: 'A sample achievement covering data cleaning, charts, and practical analysis.',
    issue_date: '2026-10-04',
    category_name: 'Data Science',
    file_path: ''
  }
]

export const previewProject = {
  project_id: 'preview-project',
  title: 'Student Portfolio',
  description: 'A personal portfolio that brings projects, certificates, and academic milestones into one considered space. Built around clear navigation and a calm reading experience.',
  start_date: '2026-01-01',
  end_date: '2026-03-01',
  file_path: '',
  tech_uses: [{ technology_name: 'React', role: 'Frontend Developer' }, { technology_name: 'CSS', role: 'Interface Designer' }]
}

export const previewProjects = [
  previewProject,
  {
    project_id: 'preview-project-study',
    title: 'Study Planner',
    description: 'A weekly planning tool for courses, deadlines, and study goals. It makes upcoming work easy to scan and helps students keep momentum throughout a term.',
    start_date: '2026-04-01',
    end_date: '2026-06-01',
    file_path: '',
    tech_uses: [{ technology_name: 'JavaScript', role: 'Frontend Developer' }, { technology_name: 'CSS', role: 'Interface Designer' }]
  },
  {
    project_id: 'preview-project-data',
    title: 'Campus Data Explorer',
    description: 'A data exploration dashboard that turns campus activity into readable charts and useful comparisons. Designed to help students notice patterns without digging through raw tables.',
    start_date: '2026-07-01',
    end_date: '2026-09-01',
    file_path: '',
    tech_uses: [{ technology_name: 'Python', role: 'Data Analyst' }, { technology_name: 'Pandas', role: 'Data Analyst' }]
  }
]

export const previewProfile = {
  firstName: 'Preview',
  lastName: 'Student',
  email: 'preview@example.com',
  department: 'Computer Science'
}
