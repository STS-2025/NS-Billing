import { useAuth } from '../../context/AuthContext'
import { Navigate } from 'react-router-dom'
import { FullPageLoader } from './Spinner'

export function RoleRedirect() {
  const { user, profile, loading } = useAuth()

  if (loading) return <FullPageLoader message="Loading NS Sales Hub..." />
  if (!user || !profile) return <Navigate to="/login" replace />

  const dashboardMap = {
    company_admin: '/company',
    branch_admin: '/branch',
    billing_operator: '/billing/new',
  }

  return <Navigate to={dashboardMap[profile.role] || '/login'} replace />
}
