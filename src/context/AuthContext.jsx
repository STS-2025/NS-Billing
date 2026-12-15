import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from '../services/supabase'
import { getUserProfile, signIn as authSignIn, signOut as authSignOut } from '../services/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = useCallback(async (userId) => {
    try {
      const p = await getUserProfile(userId)
      setProfile(p)
      return p
    } catch (err) {
      console.error('Failed to load profile:', err)
      setProfile(null)
      return null
    }
  }, [])

  const setSession = useCallback((sess) => {
    if (sess?.user && sess?.profile) {
      setUser(sess.user)
      setProfile(sess.profile)
      localStorage.setItem('ns_custom_session', JSON.stringify(sess))
    } else {
      setUser(null)
      setProfile(null)
      localStorage.removeItem('ns_custom_session')
    }
  }, [])

  const login = useCallback(async (loginIdentifier, password) => {
    const sess = await authSignIn(loginIdentifier, password)
    setSession(sess)
    return sess
  }, [setSession])

  const logout = useCallback(async () => {
    await authSignOut()
    setSession(null)
  }, [setSession])

  const syncCustomSession = useCallback(() => {
    const customRaw = localStorage.getItem('ns_custom_session')
    if (customRaw) {
      try {
        const sess = JSON.parse(customRaw)
        if (sess?.user && sess?.profile) {
          setUser(sess.user)
          setProfile(sess.profile)
          setLoading(false)
          return true
        }
      } catch (e) {
        localStorage.removeItem('ns_custom_session')
      }
    }
    return false
  }, [])

  useEffect(() => {
    let mounted = true

    const init = async () => {
      // 1. Check custom session first
      if (syncCustomSession()) {
        return
      }

      // 2. Check Supabase auth session
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (mounted) {
          if (session?.user) {
            setUser(session.user)
            await loadProfile(session.user.id)
          }
          setLoading(false)
        }
      } catch (e) {
        if (mounted) setLoading(false)
      }
    }

    init()

    // Listen to custom internal events
    const handleAuthChanged = () => {
      if (!syncCustomSession()) {
        setUser(null)
        setProfile(null)
      }
    }

    window.addEventListener('ns_auth_changed', handleAuthChanged)
    window.addEventListener('storage', handleAuthChanged)

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return
      // If a custom session is active, do not overwrite it on auth state events
      if (localStorage.getItem('ns_custom_session')) return

      if (session?.user) {
        setUser(session.user)
        ;(async () => {
          await loadProfile(session.user.id)
        })()
      } else {
        setUser(null)
        setProfile(null)
      }
    })

    return () => {
      mounted = false
      window.removeEventListener('ns_auth_changed', handleAuthChanged)
      window.removeEventListener('storage', handleAuthChanged)
      subscription.unsubscribe()
    }
  }, [loadProfile, syncCustomSession])

  const refreshProfile = useCallback(async () => {
    if (user?.id) {
      return loadProfile(user.id)
    }
  }, [user, loadProfile])

  // Accurately resolve branch info to ensure 'Branch' fallback never occurs
  const resolvedBranch = (() => {
    const rawId = profile?.branch_id || ''
    const isCbeId = rawId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf'
    const isMduId = rawId === 'c9568dd2-9810-4b09-9917-438f6413d315'

    const textHint = `${profile?.branch_code || ''} ${profile?.branch_name || ''} ${profile?.full_name || ''} ${profile?.login_id || ''} ${profile?.email || ''}`.toLowerCase()

    const isCbe = isCbeId || textHint.includes('cbe') || textHint.includes('coimbatore')
    const isMdu = isMduId || textHint.includes('mdu') || textHint.includes('madurai')

    if (isCbe && !isMdu) {
      return { id: rawId || 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf', name: 'Coimbatore', code: 'CBE' }
    }
    if (isMdu && !isCbe) {
      return { id: rawId || 'c9568dd2-9810-4b09-9917-438f6413d315', name: 'Madurai', code: 'MDU' }
    }
    if (profile?.branch_name && profile.branch_name !== 'Branch' && profile.branch_name !== 'Branch branch') {
      return {
        id: rawId,
        name: profile.branch_name,
        code: profile.branch_code || (profile.branch_name.toLowerCase().includes('coimbatore') ? 'CBE' : (profile.branch_name.toLowerCase().includes('madurai') ? 'MDU' : ''))
      }
    }
    if (profile?.ns_branches?.name) {
      return { id: rawId || profile.ns_branches.id, name: profile.ns_branches.name, code: profile.ns_branches.code || '' }
    }
    if (profile?.role === 'branch_admin' || profile?.role === 'billing_operator') {
      return { id: rawId || 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf', name: 'Coimbatore', code: 'CBE' }
    }
    return { id: rawId, name: '', code: '' }
  })()

  const value = {
    user,
    profile,
    loading,
    setSession,
    login,
    signOut: logout,
    refreshProfile,
    isCompanyAdmin: profile?.role === 'company_admin',
    isBranchAdmin: profile?.role === 'branch_admin',
    isBillingOperator: profile?.role === 'billing_operator',
    branchId: resolvedBranch.id || profile?.branch_id,
    branchName: resolvedBranch.name || profile?.branch_name || '',
    branchCode: resolvedBranch.code || profile?.branch_code || '',
    companyId: profile?.company_id || profile?.company?.id || '85765a1e-b0ba-4a3c-b939-4d400166d176',
    companyName: profile?.company?.name || 'NS Asafoetida',
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
