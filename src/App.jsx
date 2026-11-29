import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Register from './pages/Register'
import ResetPassword from './pages/ResetPassword'
import Certificates from './pages/Certificates'
import Projects from './pages/Projects'
import Profile from './pages/Profile'
import Organisations from './pages/Organisations'
import OrganisationRegister from './pages/OrganisationRegister'
import OrganisationProfile from './pages/OrganisationProfile'
import OrganisationVerificationRoute from './components/OrganisationVerificationRoute'
import DomainVerification from './pages/DomainVerification'
import IdentityVerification from './pages/IdentityVerification'
import VerificationStatus from './pages/VerificationStatus'
import AdminVerifications from './pages/AdminVerifications'
import { previewMode } from './lib/preview'

const ProtectedRoute = ({ children }) => {
  const { user, isPasswordRecovery } = useAuth()
  if (isPasswordRecovery) return <Navigate to="/reset-password" replace />
  if (!user) return <Navigate to="/login" />
  return children
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/login" element={previewMode ? <Navigate to="/" replace /> : <Login />} />
          <Route path="/forgot-password" element={previewMode ? <Navigate to="/" replace /> : <Navigate to="/login?mode=forgot" replace />} />
          <Route path="/reset-password" element={previewMode ? <Navigate to="/" replace /> : <ResetPassword />} />
          <Route path="/register" element={previewMode ? <Navigate to="/" replace /> : <Register />} />
          <Route path="/" element={previewMode ? <Layout /> : (
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          )}>
            <Route index element={<Dashboard />} />
            <Route path="certificates" element={<Certificates />} />
            <Route path="projects" element={<Projects />} />
            <Route path="profile" element={<Profile />} />
            <Route path="organisations" element={<Organisations />} />
            <Route path="organisations/register" element={<OrganisationRegister />} />
            <Route path="organisations/:orgId" element={<Organisations />} />
            <Route path="organisations/:orgId/manage" element={<Organisations />} />
            <Route path="organisations/:orgId/groups/:groupId" element={<Organisations />} />
            <Route path="organisations/:orgId/members/:memberId" element={<Organisations />} />
            <Route path="organisations/:orgId/profile" element={<OrganisationProfile />} />
            <Route path="organisations/:orgId" element={<OrganisationVerificationRoute />}>
              <Route path="verify-domain" element={<DomainVerification />} />
              <Route path="verify-identity" element={<IdentityVerification />} />
              <Route path="verification-status" element={<VerificationStatus />} />
            </Route>
            <Route path="admin/verifications" element={<AdminVerifications />} />
          </Route>
        </Routes>
      </Router>
    </AuthProvider>
  )
}

export default App
