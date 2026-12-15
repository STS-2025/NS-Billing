import { supabase } from './supabase'

const CUSTOM_SESSION_KEY = 'ns_custom_session'
const LOCAL_STAFF_KEY = 'ns_local_staff_credentials'
const ADMIN_CREDENTIALS_KEY = 'ns_admin_credentials'

export function getAdminPassword() {
  try {
    const saved = localStorage.getItem(ADMIN_CREDENTIALS_KEY)
    if (!saved || saved === 'admin123') {
      localStorage.setItem(ADMIN_CREDENTIALS_KEY, 'ns@2026')
      return 'ns@2026'
    }
    return saved
  } catch (e) {
    return 'ns@2026'
  }
}

export async function saveAdminPassword(newPassword) {
  const clean = (newPassword || '').trim()
  if (!clean || clean.length < 4) {
    throw new Error('Password must be at least 4 characters')
  }
  try {
    localStorage.setItem(ADMIN_CREDENTIALS_KEY, clean)
  } catch (e) {
    console.warn('Could not set local admin password', e)
  }

  try {
    await supabase.auth.updateUser({ password: clean })
  } catch (e) {
    // optional remote update
  }
  return true
}

// Built-in verified branch managers and staff accounts
export const DEFAULT_STAFF_ACCOUNTS = [
  {
    id: '41e4309a-00af-4324-a8a5-cad2dfe72b43',
    branch_id: 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf',
    branch_name: 'Coimbatore',
    branch_code: 'CBE',
    role: 'branch_admin',
    full_name: 'Coimbatore Manager',
    login_id: 'cbe_branch',
    password: 'ns@123',
    phone: '+91 94431 00000',
    is_active: true,
  },
  {
    id: 'ac9440ae-96e5-4148-baa2-6a691d390a97',
    branch_id: 'c9568dd2-9810-4b09-9917-438f6413d315',
    branch_name: 'Madurai',
    branch_code: 'MDU',
    role: 'branch_admin',
    full_name: 'Madurai Manager',
    login_id: 'mdu_branch',
    password: 'ns@123',
    phone: '8667521354',
    is_active: true,
  }
]

// Helper to get locally saved staff credentials with defaults merged
export function getLocalStaffList() {
  try {
    const raw = localStorage.getItem(LOCAL_STAFF_KEY)
    const list = raw ? JSON.parse(raw) : []
    // Ensure all default branch accounts are present if not already customized
    for (const def of DEFAULT_STAFF_ACCOUNTS) {
      const exists = list.some(
        s => s.id === def.id ||
             (s.login_id && s.login_id.toLowerCase() === def.login_id.toLowerCase())
      )
      if (!exists) {
        list.push(def)
      }
    }
    return list
  } catch (e) {
    return [...DEFAULT_STAFF_ACCOUNTS]
  }
}

export function saveLocalStaff(staffObj) {
  try {
    const list = getLocalStaffList()
    const idx = list.findIndex(
      s => (s.id && staffObj.id && s.id === staffObj.id) ||
           (s.login_id && staffObj.login_id && s.login_id.toLowerCase() === staffObj.login_id.toLowerCase()) ||
           (s.role === 'branch_admin' && staffObj.role === 'branch_admin' && s.branch_id === staffObj.branch_id)
    )
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...staffObj }
    } else {
      list.push(staffObj)
    }
    localStorage.setItem(LOCAL_STAFF_KEY, JSON.stringify(list))
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ns_local_staff_updated'))
    }
  } catch (e) {
    console.warn('Could not save local staff cache', e)
  }
}

export function removeLocalStaff(id) {
  try {
    const list = getLocalStaffList()
    const filtered = list.filter(s => s.id !== id && s.user_id !== id)
    localStorage.setItem(LOCAL_STAFF_KEY, JSON.stringify(filtered))
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ns_local_staff_updated'))
    }
  } catch (e) {
    console.warn('Could not remove local staff', e)
  }
}

export async function signIn(loginIdentifier, password) {
  const cleanId = (loginIdentifier || '').trim().toLowerCase()
  const cleanPass = (password || '').trim()
  const prefixId = cleanId.includes('@') ? cleanId.split('@')[0] : cleanId
  const cleanPhone = cleanId.replace(/[^0-9]/g, '')

  // 1. Built-in NS Company Admin (Strict: info@nsasafoetida.com / ns@2026)
  const currentAdminPass = getAdminPassword()
  const isCompanyAdmin = cleanId === 'info@nsasafoetida.com' || cleanId === 'info'
  if (isCompanyAdmin && cleanPass === currentAdminPass) {
    const adminSession = {
      user: {
        id: 'ns-admin-root',
        email: 'info@nsasafoetida.com',
        user_metadata: { full_name: 'NS Asafoetida Admin', role: 'company_admin' }
      },
      profile: {
        id: 'ns-admin-root',
        user_id: 'ns-admin-root',
        role: 'company_admin',
        full_name: 'NS Muthiah & Sons Admin',
        email: 'info@nsasafoetida.com',
        phone: '+91 (452) 2323966',
        is_active: true,
        branch_id: null,
        company_id: '85765a1e-b0ba-4a3c-b939-4d400166d176',
        company: {
          id: '85765a1e-b0ba-4a3c-b939-4d400166d176',
          name: 'N.S. Muthiah & Sons - NS Asafoetida',
          brand_name: 'NS Asafoetida',
          invoice_prefix: 'NS'
        }
      }
    }
    localStorage.setItem(CUSTOM_SESSION_KEY, JSON.stringify(adminSession))
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ns_auth_changed'))
    }
    return adminSession
  }

  // 2. Check staff accounts (built-in defaults and saved branch/salesperson accounts)
  const staffList = getLocalStaffList()
  const matchedStaff = staffList.find(s => {
    const sLogin = (s.login_id || '').toLowerCase().trim()
    const sPhone = (s.phone || '').replace(/[^0-9]/g, '')
    const sName = (s.full_name || '').toLowerCase().trim()
    const matchesId = sLogin === cleanId ||
                      sLogin === prefixId ||
                      sName === cleanId ||
                      (s.branch_code && (s.branch_code.toLowerCase() === cleanId || s.branch_code.toLowerCase() === prefixId)) ||
                      (cleanPhone && cleanPhone.length >= 7 && (sPhone.endsWith(cleanPhone) || cleanPhone.endsWith(sPhone) || sPhone.includes(cleanPhone))) ||
                      (s.email && s.email.toLowerCase().trim() === cleanId)
    const matchesPass = s.password === cleanPass || (!s.password && cleanPass === '123456')
    return matchesId && matchesPass
  })

  if (matchedStaff) {
    if (!matchedStaff.is_active) {
      throw new Error('Your account has been deactivated. Please contact NS administration.')
    }

    const resolvedName = (matchedStaff.branch_name && matchedStaff.branch_name !== 'Branch' && matchedStaff.branch_name !== 'Branch branch')
      ? matchedStaff.branch_name
      : (matchedStaff.branch_id === 'c9568dd2-9810-4b09-9917-438f6413d315' || matchedStaff.full_name?.toLowerCase().includes('madurai') ? 'Madurai' : 'Coimbatore')
    const resolvedCode = (matchedStaff.branch_code && matchedStaff.branch_code !== 'Branch')
      ? matchedStaff.branch_code
      : (resolvedName === 'Madurai' ? 'MDU' : 'CBE')

    const session = {
      user: {
        id: matchedStaff.id,
        email: matchedStaff.login_id?.includes('@') ? matchedStaff.login_id : `${matchedStaff.login_id || matchedStaff.phone || matchedStaff.id}@nsasafoetida.com`,
        user_metadata: { full_name: matchedStaff.full_name, role: matchedStaff.role }
      },
      profile: {
        ...matchedStaff,
        user_id: matchedStaff.id,
        branch_name: resolvedName,
        branch_code: resolvedCode,
        company_id: '85765a1e-b0ba-4a3c-b939-4d400166d176',
        company: {
          id: '85765a1e-b0ba-4a3c-b939-4d400166d176',
          name: 'N.S. Muthiah & Sons - NS Asafoetida',
          brand_name: 'NS Asafoetida',
          invoice_prefix: 'NS'
        }
      }
    }
    localStorage.setItem(CUSTOM_SESSION_KEY, JSON.stringify(session))
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ns_auth_changed'))
    }
    return session
  }

  // 3. Query `ns_users` table in Supabase for remote staff accounts
  try {
    const { data: users, error } = await supabase
      .from('ns_users')
      .select(`
        *,
        ns_branches ( id, name, code )
      `)

    if (!error && users && users.length > 0) {
      const matched = users.find(u => {
        const userLogin = (u.login_id || '').toLowerCase().trim()
        const userPhone = (u.phone || '').replace(/[^0-9]/g, '')
        const userName = (u.full_name || '').toLowerCase().trim()
        const matchesId = userLogin === cleanId ||
                          userLogin === prefixId ||
                          userName === cleanId ||
                          (cleanPhone && cleanPhone.length >= 7 && (userPhone.endsWith(cleanPhone) || cleanPhone.endsWith(userPhone) || userPhone.includes(cleanPhone)))
        const matchesPass = u.password === cleanPass || (!u.password && cleanPass === '123456')
        return matchesId && matchesPass
      })

      if (matched) {
        if (!matched.is_active) {
          throw new Error('Your account has been deactivated. Please contact your manager.')
        }

        const session = {
          user: {
            id: matched.user_id || matched.id,
            email: matched.login_id || `${matched.phone || matched.id}@nsasafoetida.com`,
            user_metadata: { full_name: matched.full_name, role: matched.role }
          },
          profile: {
            ...matched,
            branch_name: matched.ns_branches?.name || (matched.branch_id === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ? 'Coimbatore' : 'Madurai'),
            branch_code: matched.ns_branches?.code || (matched.branch_id === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ? 'CBE' : 'MDU'),
            company_id: '85765a1e-b0ba-4a3c-b939-4d400166d176',
            company: {
              id: '85765a1e-b0ba-4a3c-b939-4d400166d176',
              name: 'N.S. Muthiah & Sons - NS Asafoetida',
              brand_name: 'NS Asafoetida',
              invoice_prefix: 'NS'
            }
          }
        }
        localStorage.setItem(CUSTOM_SESSION_KEY, JSON.stringify(session))
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('ns_auth_changed'))
        }
        return session
      }
    }
  } catch (err) {
    if (err.message && err.message.includes('deactivated')) throw err
  }

  // 4. Silent fallback to Supabase Auth only as a last resort if user explicitly entered an email
  if (cleanId.includes('@')) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: cleanId, password: cleanPass })
      if (!error && data?.user) {
        const profile = (await getUserProfile(data.user.id)) || {
          id: data.user.id,
          user_id: data.user.id,
          role: data.user.user_metadata?.role || 'billing_operator',
          full_name: data.user.user_metadata?.full_name || 'Staff User',
          is_active: true,
          company: { name: 'NS Asafoetida', brand_name: 'NS Asafoetida', invoice_prefix: 'NS' }
        }
        const session = { user: data.user, profile }
        localStorage.setItem(CUSTOM_SESSION_KEY, JSON.stringify(session))
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('ns_auth_changed'))
        }
        return session
      }
    } catch (e) {
      // ignore
    }
  }

  throw new Error('Invalid login ID or password. Please verify your credentials.')
}

export async function signOut() {
  localStorage.removeItem(CUSTOM_SESSION_KEY)
  try {
    await supabase.auth.signOut()
  } catch (e) {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('ns_auth_changed'))
  }
}

export async function getCurrentSession() {
  const custom = localStorage.getItem(CUSTOM_SESSION_KEY)
  if (custom) {
    try {
      return JSON.parse(custom)
    } catch (e) {
      localStorage.removeItem(CUSTOM_SESSION_KEY)
    }
  }

  const { data: { session } } = await supabase.auth.getSession()
  return session
}

export async function getCurrentUser() {
  const custom = localStorage.getItem(CUSTOM_SESSION_KEY)
  if (custom) {
    try {
      return JSON.parse(custom).user
    } catch (e) {
      //
    }
  }

  const { data: { user } } = await supabase.auth.getUser()
  return user
}

export async function getUserProfile(userId) {
  const custom = localStorage.getItem(CUSTOM_SESSION_KEY)
  if (custom) {
    try {
      const sess = JSON.parse(custom)
      if (sess?.profile && (sess.user?.id === userId || sess.profile?.id === userId || sess.profile?.user_id === userId)) {
        // Fetch company info
        const { data: company } = await supabase.from('ns_company').select('*').limit(1).maybeSingle()
        let bName = sess.profile.branch_name
        let bCode = sess.profile.branch_code
        if (!bName || bName === 'Branch' || bName === 'Branch branch') {
          const isMdu = sess.profile.branch_id === 'c9568dd2-9810-4b09-9917-438f6413d315' || sess.profile.full_name?.toLowerCase().includes('madurai')
          bName = isMdu ? 'Madurai' : 'Coimbatore'
          bCode = isMdu ? 'MDU' : 'CBE'
          try {
            sess.profile.branch_name = bName
            sess.profile.branch_code = bCode
            localStorage.setItem(CUSTOM_SESSION_KEY, JSON.stringify(sess))
          } catch (err) {}
        }
        return {
          ...sess.profile,
          branch_name: bName,
          branch_code: bCode,
          company: company || { name: 'NS Asafoetida', invoice_prefix: 'NS' }
        }
      }
    } catch (e) {
      //
    }
  }

  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  let profile = null

  if (userId && UUID_REGEX.test(userId)) {
    try {
      const { data, error } = await supabase
        .from('ns_users')
        .select(`
          *,
          ns_branches ( id, name, code )
        `)
        .or(`user_id.eq.${userId},id.eq.${userId}`)
        .maybeSingle()

      if (!error && data) profile = data
    } catch (e) {
      console.warn('getUserProfile DB lookup error:', e)
    }
  } else if (userId) {
    // If not a UUID, check local staff list or search by login_id
    const local = getLocalStaffList().find(s => s.id === userId || s.login_id === userId)
    if (local) {
      profile = local
    } else {
      try {
        const { data } = await supabase
          .from('ns_users')
          .select(`
            *,
            ns_branches ( id, name, code )
          `)
          .eq('login_id', userId)
          .maybeSingle()
        if (data) profile = data
      } catch (e) {
        //
      }
    }
  }

  const { data: company } = await supabase
    .from('ns_company')
    .select('*')
    .limit(1)
    .maybeSingle()

  if (profile) {
    const rawBranchName = profile.ns_branches?.name || profile.branch_name || ''
    const rawBranchCode = profile.ns_branches?.code || profile.branch_code || ''
    const isMdu = profile.branch_id === 'c9568dd2-9810-4b09-9917-438f6413d315' ||
                  (profile.full_name || '').toLowerCase().includes('madurai') ||
                  (profile.login_id || '').toLowerCase().includes('mdu') ||
                  rawBranchCode === 'MDU'
    const cleanBranchName = (!rawBranchName || rawBranchName === 'Branch' || rawBranchName === 'Branch branch')
      ? (isMdu ? 'Madurai' : 'Coimbatore')
      : rawBranchName
    const cleanBranchCode = (!rawBranchCode || rawBranchCode === 'Branch')
      ? (cleanBranchName === 'Madurai' ? 'MDU' : 'CBE')
      : rawBranchCode

    return {
      ...profile,
      branch_name: cleanBranchName,
      branch_code: cleanBranchCode,
      company: company || { name: 'NS Asafoetida', invoice_prefix: 'NS' }
    }
  }

  return null
}

// ============================================================================
// NS ADMIN -> BRANCH LOGIN CREDENTIALS MANAGEMENT
// ============================================================================

export async function getBranchManagerAccount(branchId) {
  // 1. Check local cache / defaults first
  const localList = getLocalStaffList()
  const cached = localList.find(s => s.branch_id === branchId && s.role === 'branch_admin')
  if (cached) return cached

  // 2. Check Supabase
  try {
    const { data, error } = await supabase
      .from('ns_users')
      .select('*')
      .eq('branch_id', branchId)
      .eq('role', 'branch_admin')
      .maybeSingle()

    if (!error && data) return data
  } catch (e) {
    //
  }

  return null
}

export async function saveBranchManagerAccount({ branchId, fullName, loginId, password, phone, isActive = true }) {
  const cleanLogin = (loginId || '').trim().toLowerCase()
  const cleanPhone = (phone || '').trim()

  // Retrieve branch name and code
  let branchName = 'Branch'
  let branchCode = 'BR'
  try {
    const { data: b } = await supabase.from('ns_branches').select('name, code').eq('id', branchId).maybeSingle()
    if (b) {
      branchName = b.name
      branchCode = b.code
    }
  } catch (e) {
    // fallback
  }

  if (branchName === 'Branch') {
    if (branchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' || cleanLogin.includes('cbe')) {
      branchName = 'Coimbatore'
      branchCode = 'CBE'
    } else if (branchId === 'c9568dd2-9810-4b09-9917-438f6413d315' || cleanLogin.includes('mdu')) {
      branchName = 'Madurai'
      branchCode = 'MDU'
    }
  }

  const dbPayload = {
    branch_id: branchId,
    role: 'branch_admin',
    full_name: fullName.trim(),
    phone: cleanPhone,
    login_id: cleanLogin,
    password: password.trim(),
    is_active: isActive,
    updated_at: new Date().toISOString()
  }

  // 1. Try to find existing manager
  let existing = null
  try {
    const { data } = await supabase
      .from('ns_users')
      .select('id')
      .eq('branch_id', branchId)
      .eq('role', 'branch_admin')
      .maybeSingle()
    existing = data
  } catch (e) {
    //
  }

  let savedRecord = null

  if (existing?.id) {
    try {
      const { data, error } = await supabase
        .from('ns_users')
        .update(dbPayload)
        .eq('id', existing.id)
        .select()
        .single()
      if (!error && data) savedRecord = data
    } catch (e) {
      console.warn('Update branch manager DB error:', e)
    }
  } else {
    try {
      const { data, error } = await supabase
        .from('ns_users')
        .insert({
          ...dbPayload,
          created_at: new Date().toISOString()
        })
        .select()
        .single()
      if (!error && data) savedRecord = data
    } catch (e) {
      console.warn('Insert branch manager DB error:', e)
    }
  }

  const finalRecord = {
    ...(savedRecord || {}),
    id: savedRecord?.id || existing?.id || `branch-mgr-${branchId}`,
    ...dbPayload,
    branch_name: branchName,
    branch_code: branchCode,
  }

  saveLocalStaff(finalRecord)
  return finalRecord
}

// ============================================================================
// BRANCH MANAGER -> SALESPERSON CREDENTIALS MANAGEMENT
// ============================================================================

export async function getBranchSalespersons(branchId) {
  let list = []
  try {
    if (branchId) {
      const { data, error } = await supabase
        .from('ns_users')
        .select(`
          *,
          ns_branches ( id, name, code )
        `)
        .eq('branch_id', branchId)
        .eq('role', 'billing_operator')
        .order('created_at', { ascending: false })

      if (!error && data && data.length > 0) {
        list = [...data]
      }
    }
  } catch (e) {
    //
  }

  // Merge with local staff list
  const localList = getLocalStaffList()
  const localMatching = localList.filter(s => {
    if (s.role !== 'billing_operator') return false
    if (!branchId) return true
    return s.branch_id === branchId ||
           (branchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' && (s.branch_code === 'CBE' || s.branch_name === 'Coimbatore')) ||
           (branchId === 'c9568dd2-9810-4b09-9917-438f6413d315' && (s.branch_code === 'MDU' || s.branch_name === 'Madurai'))
  })

  for (const item of localMatching) {
    if (!list.some(s => s.id === item.id || (s.login_id && s.login_id.toLowerCase() === item.login_id?.toLowerCase()))) {
      list.push(item)
    }
  }

  return list
}

export async function createSalespersonAccount({ branchId, branchName, branchCode, fullName, loginId, password, phone, isActive = true }) {
  const cleanLogin = (loginId || '').trim().toLowerCase()
  const cleanPhone = (phone || '').trim()

  // Ensure branch info is strictly associated with the branch
  let resolvedBranchId = branchId
  let resolvedBranchName = branchName || ''
  let resolvedBranchCode = branchCode || ''

  if (
    resolvedBranchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ||
    (resolvedBranchName && resolvedBranchName.toLowerCase().includes('coimbatore')) ||
    (resolvedBranchCode && resolvedBranchCode.toUpperCase() === 'CBE') ||
    cleanLogin.includes('cbe')
  ) {
    resolvedBranchId = 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf'
    resolvedBranchName = 'Coimbatore'
    resolvedBranchCode = 'CBE'
  } else if (
    resolvedBranchId === 'c9568dd2-9810-4b09-9917-438f6413d315' ||
    (resolvedBranchName && resolvedBranchName.toLowerCase().includes('madurai')) ||
    (resolvedBranchCode && resolvedBranchCode.toUpperCase() === 'MDU') ||
    cleanLogin.includes('mdu')
  ) {
    resolvedBranchId = 'c9568dd2-9810-4b09-9917-438f6413d315'
    resolvedBranchName = 'Madurai'
    resolvedBranchCode = 'MDU'
  } else if (!resolvedBranchId) {
    // Default to Coimbatore if unassigned
    resolvedBranchId = 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf'
    resolvedBranchName = 'Coimbatore'
    resolvedBranchCode = 'CBE'
  }

  const dbPayload = {
    branch_id: resolvedBranchId,
    role: 'billing_operator',
    full_name: fullName.trim(),
    phone: cleanPhone,
    login_id: cleanLogin,
    password: password.trim(),
    is_active: isActive !== false,
  }

  let savedRecord = null
  try {
    const { data, error } = await supabase
      .from('ns_users')
      .insert(dbPayload)
      .select(`*, ns_branches ( id, name, code )`)
      .single()
    if (!error && data) savedRecord = data
  } catch (e) {
    console.warn('Insert salesperson DB error:', e)
  }

  const finalRecord = {
    ...(savedRecord || {}),
    id: savedRecord?.id || `sp-${Date.now()}-${Math.random().toString(36).substring(7)}`,
    ...dbPayload,
    branch_name: savedRecord?.ns_branches?.name || resolvedBranchName,
    branch_code: savedRecord?.ns_branches?.code || resolvedBranchCode,
    created_at: savedRecord?.created_at || new Date().toISOString(),
    updated_at: savedRecord?.updated_at || new Date().toISOString()
  }

  saveLocalStaff(finalRecord)
  return finalRecord
}

export async function updateSalespersonAccount(id, updates) {
  const { branch_name, branch_code, ...dbUpdates } = updates
  try {
    const { data, error } = await supabase
      .from('ns_users')
      .update({ ...dbUpdates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select(`*, ns_branches ( id, name, code )`)
      .single()
    if (!error && data) {
      const full = {
        ...data,
        branch_name: data.ns_branches?.name || branch_name || '',
        branch_code: data.ns_branches?.code || branch_code || '',
      }
      saveLocalStaff(full)
      return full
    }
  } catch (e) {
    //
  }

  const list = getLocalStaffList()
  const item = list.find(s => s.id === id)
  if (item) {
    const updated = { ...item, ...updates }
    saveLocalStaff(updated)
    return updated
  }
}

export async function deleteSalespersonAccount(id) {
  try {
    const { error } = await supabase
      .from('ns_users')
      .delete()
      .eq('id', id)
    if (error) {
      console.warn('Supabase delete user error:', error)
    }
  } catch (e) {
    console.warn('deleteSalespersonAccount error:', e)
  }
  removeLocalStaff(id)
  return true
}

// Generic creation export for backward compatibility
export async function createUserAccount(email, password, fullName, phone, companyId, role, branchId = null) {
  if (role === 'branch_admin') {
    return saveBranchManagerAccount({ branchId, fullName, loginId: email || phone, password, phone })
  }
  return createSalespersonAccount({ branchId, fullName, loginId: email || phone, password, phone })
}
