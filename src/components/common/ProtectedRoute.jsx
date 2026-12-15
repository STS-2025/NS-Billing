import { Navigate, useLocation, Outlet } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { FullPageLoader } from './Spinner'

export function ProtectedRoute({ children, allowedRoles = [] }) {
  const { user, profile, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <FullPageLoader message="Loading your workspace..." />
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (!profile) {
    return <FullPageLoader message="Loading profile..." />
  }

  if (!profile.is_active) {
    return <Navigate to="/login" state={{ error: 'Your account has been deactivated. Please contact your administrator.' }} replace />
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(profile.role)) {
    const dashboardMap = {
      super_admin: '/company',
      company_admin: '/company',
      branch_admin: '/branch',
      billing_operator: '/billing/new',
    }
    return <Navigate to={dashboardMap[profile.role] || '/login'} replace />
  }

  return children || <Outlet />
}
