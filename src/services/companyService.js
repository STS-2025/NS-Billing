import { supabase } from './supabase'
import { getLocalStaffList, updateSalespersonAccount, deleteSalespersonAccount } from './authService'

export async function getCompanySettings() {
  try {
    const { data, error } = await supabase
      .from('ns_company')
      .select('*')
      .limit(1)
      .maybeSingle()
    if (error) throw error
    return data
  } catch (err) {
    console.warn('Error reading ns_company from supabase:', err)
  }
  return null
}

export async function updateCompanySettings(updates) {
  try {
    const current = await getCompanySettings()
    if (current?.id) {
      const { data, error } = await supabase
        .from('ns_company')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', current.id)
        .select()
        .single()
      if (error) throw error
      return data
    } else {
      const { data, error } = await supabase
        .from('ns_company')
        .insert({ ...updates, updated_at: new Date().toISOString() })
        .select()
        .single()
      if (error) throw error
      return data
    }
  } catch (err) {
    console.warn('Could not save company settings to Supabase, persisting locally:', err)
    return updates
  }
}

export async function updateCompany(id, updates) {
  return updateCompanySettings(updates)
}

export async function getCompanyUsers() {
  const { data, error } = await supabase
    .from('ns_users')
    .select(`
      *,
      ns_branches ( id, name, code )
    `)
    .order('created_at', { ascending: false })
  if (error) throw error

  const users = data ? [...data] : []
  try {
    const localList = getLocalStaffList()
    for (const item of localList) {
      if (!users.some(u => u.id === item.id || (u.login_id && item.login_id && u.login_id.toLowerCase() === item.login_id.toLowerCase()) || (u.phone && item.phone && u.phone === item.phone))) {
        users.push({
          id: item.id,
          user_id: item.user_id || item.id,
          branch_id: item.branch_id,
          role: item.role,
          full_name: item.full_name,
          phone: item.phone,
          login_id: item.login_id,
          is_active: item.is_active !== false,
          created_at: item.created_at || new Date().toISOString(),
          ns_branches: {
            id: item.branch_id,
            name: item.branch_name || (item.branch_id === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ? 'Coimbatore' : 'Madurai'),
            code: item.branch_code || (item.branch_id === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ? 'CBE' : 'MDU')
          }
        })
      }
    }
  } catch (err) {
    console.warn('Could not merge local staff in getCompanyUsers:', err)
  }

  return users
}

export async function getSalespersonsWithStats() {
  let users = []
  try {
    const { data: dbUsers, error: userError } = await supabase
      .from('ns_users')
      .select(`
        id,
        user_id,
        branch_id,
        role,
        full_name,
        phone,
        is_active,
        created_at,
        ns_branches ( id, name, code )
      `)
      .eq('role', 'billing_operator')
      .order('created_at', { ascending: false })

    if (!userError && dbUsers) {
      users = [...dbUsers]
    }
  } catch (err) {
    console.warn('Could not load salesperson users from DB:', err)
  }

  // Merge with local staff list so branch-created salespersons are always visible to admin
  const localList = getLocalStaffList()
  const localSalespersons = localList.filter(s => s.role === 'billing_operator')
  for (const item of localSalespersons) {
    if (!users.some(u => u.id === item.id || (u.login_id && item.login_id && u.login_id.toLowerCase() === item.login_id.toLowerCase()) || (u.phone && item.phone && u.phone === item.phone))) {
      users.push({
        id: item.id,
        user_id: item.user_id || item.id,
        branch_id: item.branch_id,
        role: item.role,
        full_name: item.full_name,
        phone: item.phone,
        login_id: item.login_id,
        is_active: item.is_active !== false,
        created_at: item.created_at || new Date().toISOString(),
        ns_branches: {
          id: item.branch_id,
          name: item.branch_name || (item.branch_id === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ? 'Coimbatore' : 'Madurai'),
          code: item.branch_code || (item.branch_id === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ? 'CBE' : 'MDU')
        }
      })
    }
  }

  // Fetch count and total sales from ns_invoices
  let invoices = []
  try {
    const { data: invData } = await supabase
      .from('ns_invoices')
      .select('salesperson_id, salesperson_name, grand_total, status')
      .eq('status', 'finalized')
    if (invData) invoices = invData
  } catch (invError) {
    console.warn('Could not fetch invoice stats for salespersons:', invError)
  }

  const statsMap = {}
  invoices?.forEach((inv) => {
    const idKey = inv.salesperson_id
    const nameKey = inv.salesperson_name

    if (idKey) {
      if (!statsMap[idKey]) statsMap[idKey] = { billsCount: 0, totalSales: 0 }
      statsMap[idKey].billsCount += 1
      statsMap[idKey].totalSales += Number(inv.grand_total) || 0
    }
    if (nameKey) {
      if (!statsMap[nameKey]) statsMap[nameKey] = { billsCount: 0, totalSales: 0 }
      statsMap[nameKey].billsCount += 1
      statsMap[nameKey].totalSales += Number(inv.grand_total) || 0
    }
  })

  return (users || []).map((u) => {
    const s = statsMap[u.user_id] || statsMap[u.id] || statsMap[u.full_name] || { billsCount: 0, totalSales: 0 }
    return {
      ...u,
      branchName: u.ns_branches?.name || u.branch_name || 'Unassigned',
      branchCode: u.ns_branches?.code || u.branch_code || '',
      billsCount: s.billsCount,
      totalSales: s.totalSales,
    }
  })
}

export async function updateCompanyUser(id, updates) {
  const { data, error } = await supabase
    .from('ns_users')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function toggleCompanyUserActive(id, isActive) {
  await updateSalespersonAccount(id, { is_active: isActive })
  return true
}

export async function toggleUserActive(id, companyId, isActive) {
  return toggleCompanyUserActive(id, isActive)
}

export async function deleteSalesperson(id) {
  return deleteSalespersonAccount(id)
}
