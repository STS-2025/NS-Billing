import { supabase } from './supabase'

const CUSTOMER_BRANCH_MAP_KEY = 'ns_customer_branch_map'

function getLocalBranchMap() {
  try {
    const raw = localStorage.getItem(CUSTOMER_BRANCH_MAP_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch (e) {
    return {}
  }
}

function saveLocalBranchMap(map) {
  try {
    localStorage.setItem(CUSTOMER_BRANCH_MAP_KEY, JSON.stringify(map))
  } catch (e) {}
}

export async function getCustomers(companyId, search = '', branchId = '') {
  let query = supabase
    .from('ns_customers')
    .select('*')
    .order('name', { ascending: true })

  if (search) {
    query = query.or(`name.ilike.%${search}%,phone.ilike.%${search}%`)
  }

  const { data: rawCustomers, error } = await query
  if (error) throw error

  const customers = rawCustomers || []

  // Load branches to resolve branch names & codes
  let branches = []
  try {
    const { data: branchData } = await supabase.from('ns_branches').select('id, name, code')
    branches = branchData || []
  } catch (e) {}

  const branchById = {}
  branches.forEach(b => { branchById[b.id] = b })

  // Load branch associations from invoices
  const invoiceBranchMap = {}
  try {
    const { data: invRows } = await supabase
      .from('ns_invoices')
      .select('customer_id, customer_phone, branch_id, branch_name')
      .not('branch_id', 'is', null)
      .order('created_at', { ascending: false })

    if (invRows) {
      invRows.forEach(inv => {
        if (inv.customer_id && !invoiceBranchMap[inv.customer_id]) {
          invoiceBranchMap[inv.customer_id] = {
            branch_id: inv.branch_id,
            branch_name: inv.branch_name || branchById[inv.branch_id]?.name,
          }
        }
        if (inv.customer_phone && !invoiceBranchMap[inv.customer_phone]) {
          invoiceBranchMap[inv.customer_phone] = {
            branch_id: inv.branch_id,
            branch_name: inv.branch_name || branchById[inv.branch_id]?.name,
          }
        }
      })
    }
  } catch (e) {}

  const localMap = getLocalBranchMap()

  // Attach branch info to each customer
  const enriched = customers.map(c => {
    // 1. Check state_code (persisted in DB for permanent cross-device branch tracking)
    let resolvedBranchId = null
    let resolvedBranchName = null
    let resolvedBranchCode = null

    if (c.state_code === 'CBE') {
      resolvedBranchId = 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf'
      resolvedBranchName = 'Coimbatore'
      resolvedBranchCode = 'CBE'
    } else if (c.state_code === 'MDU') {
      resolvedBranchId = 'c9568dd2-9810-4b09-9917-438f6413d315'
      resolvedBranchName = 'Madurai'
      resolvedBranchCode = 'MDU'
    }

    // 2. Fallbacks: c.branch_id, localMap, or invoice history
    if (!resolvedBranchId) {
      resolvedBranchId = c.branch_id || localMap[c.id]?.branch_id || (c.phone && localMap[c.phone]?.branch_id) || invoiceBranchMap[c.id]?.branch_id || (c.phone && invoiceBranchMap[c.phone]?.branch_id) || null
      const bObj = resolvedBranchId ? branchById[resolvedBranchId] : null
      resolvedBranchName = bObj?.name || localMap[c.id]?.branch_name || (c.phone && localMap[c.phone]?.branch_name) || invoiceBranchMap[c.id]?.branch_name || (c.phone && invoiceBranchMap[c.phone]?.branch_name) || null
      resolvedBranchCode = bObj?.code || localMap[c.id]?.branch_code || (c.phone && localMap[c.phone]?.branch_code) || ''
    }

    return {
      ...c,
      branch_id: resolvedBranchId,
      branch_name: resolvedBranchName,
      branch_code: resolvedBranchCode,
    }
  })

  if (branchId) {
    const targetCode = branchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ? 'CBE' : (branchId === 'c9568dd2-9810-4b09-9917-438f6413d315' ? 'MDU' : '')
    return enriched.filter(c => {
      // Exclude customers explicitly belonging to a DIFFERENT branch
      if (c.branch_code && targetCode && c.branch_code !== targetCode) {
        return false
      }
      if (c.branch_id && c.branch_id !== branchId && targetCode && c.branch_code !== targetCode) {
        return false
      }
      return true
    })
  }

  return enriched
}

export async function getCustomer(id) {
  const { data, error } = await supabase
    .from('ns_customers')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  if (!data) return null

  const localMap = getLocalBranchMap()
  const branchInfo = localMap[data.id] || (data.phone ? localMap[data.phone] : null)
  return {
    ...data,
    branch_id: data.branch_id || branchInfo?.branch_id || null,
    branch_name: branchInfo?.branch_name || null,
    branch_code: branchInfo?.branch_code || null,
  }
}

export async function createCustomer(customer) {
  const branchId = customer.branch_id || null
  const branchName = customer.branch_name || (branchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ? 'Coimbatore' : (branchId === 'c9568dd2-9810-4b09-9917-438f6413d315' ? 'Madurai' : null))
  const branchCode = customer.branch_code || (branchName === 'Coimbatore' || branchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ? 'CBE' : (branchName === 'Madurai' || branchId === 'c9568dd2-9810-4b09-9917-438f6413d315' ? 'MDU' : null))

  // Persist branch code in state_code column so it persists in Supabase across all devices!
  const savedStateCode = branchCode || customer.state_code || '33'

  // Clean payload: only include valid columns for Supabase ns_customers table
  const insertPayload = {
    name: customer.name?.trim(),
    phone: customer.phone?.trim() || null,
    email: customer.email?.trim() || null,
    address: customer.address?.trim() || null,
    gst_number: customer.gst_number ? customer.gst_number.trim().toUpperCase() : null,
    state: customer.state || 'Tamil Nadu',
    state_code: savedStateCode,
  }

  // Remove undefined fields
  Object.keys(insertPayload).forEach(key => insertPayload[key] === undefined && delete insertPayload[key])

  let data
  try {
    const res = await supabase
      .from('ns_customers')
      .insert(insertPayload)
      .select()
      .single()
    if (res.error) throw res.error
    data = res.data
  } catch (err) {
    // If Supabase throws column schema cache error, strip unknown and retry
    if (err.message && (err.message.includes('column') || err.message.includes('schema cache'))) {
      const { ...cleaned } = insertPayload
      const res2 = await supabase
        .from('ns_customers')
        .insert(cleaned)
        .select()
        .single()
      if (res2.error) throw res2.error
      data = res2.data
    } else {
      throw err
    }
  }

  if (branchId && data?.id) {
    const localMap = getLocalBranchMap()
    localMap[data.id] = { branch_id: branchId, branch_name: branchName, branch_code: branchCode }
    if (data.phone) localMap[data.phone] = { branch_id: branchId, branch_name: branchName, branch_code: branchCode }
    saveLocalBranchMap(localMap)
  }

  return {
    ...data,
    branch_id: branchId || (savedStateCode === 'CBE' ? 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' : (savedStateCode === 'MDU' ? 'c9568dd2-9810-4b09-9917-438f6413d315' : null)),
    branch_name: branchName || (savedStateCode === 'CBE' ? 'Coimbatore' : (savedStateCode === 'MDU' ? 'Madurai' : null)),
    branch_code: branchCode || savedStateCode,
  }
}

export async function updateCustomer(id, updates) {
  const branchId = updates.branch_id || null
  const branchName = updates.branch_name || (branchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ? 'Coimbatore' : (branchId === 'c9568dd2-9810-4b09-9917-438f6413d315' ? 'Madurai' : null))
  const branchCode = updates.branch_code || (branchName === 'Coimbatore' || branchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' ? 'CBE' : (branchName === 'Madurai' || branchId === 'c9568dd2-9810-4b09-9917-438f6413d315' ? 'MDU' : null))

  const updatePayload = {}
  if (updates.name !== undefined) updatePayload.name = updates.name?.trim()
  if (updates.phone !== undefined) updatePayload.phone = updates.phone?.trim() || null
  if (updates.email !== undefined) updatePayload.email = updates.email?.trim() || null
  if (updates.address !== undefined) updatePayload.address = updates.address?.trim() || null
  if (updates.gst_number !== undefined) updatePayload.gst_number = updates.gst_number ? updates.gst_number.trim().toUpperCase() : null
  if (branchCode) updatePayload.state_code = branchCode

  let data
  try {
    const res = await supabase
      .from('ns_customers')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single()
    if (res.error) throw res.error
    data = res.data
  } catch (err) {
    if (err.message && (err.message.includes('column') || err.message.includes('schema cache'))) {
      const { ...cleaned } = updatePayload
      const res2 = await supabase
        .from('ns_customers')
        .update(cleaned)
        .eq('id', id)
        .select()
        .single()
      if (res2.error) throw res2.error
      data = res2.data
    } else {
      throw err
    }
  }

  if (branchId) {
    const localMap = getLocalBranchMap()
    localMap[id] = { branch_id: branchId, branch_name: branchName, branch_code: branchCode }
    if (data?.phone) localMap[data.phone] = { branch_id: branchId, branch_name: branchName, branch_code: branchCode }
    saveLocalBranchMap(localMap)
  }

  return {
    ...data,
    branch_id: branchId || (updatePayload.state_code === 'CBE' ? 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' : (updatePayload.state_code === 'MDU' ? 'c9568dd2-9810-4b09-9917-438f6413d315' : null)),
    branch_name: branchName || (updatePayload.state_code === 'CBE' ? 'Coimbatore' : (updatePayload.state_code === 'MDU' ? 'Madurai' : null)),
    branch_code: branchCode || updatePayload.state_code,
  }
}

export async function deleteCustomer(id) {
  const { error } = await supabase
    .from('ns_customers')
    .delete()
    .eq('id', id)
  if (error) throw error

  const localMap = getLocalBranchMap()
  delete localMap[id]
  saveLocalBranchMap(localMap)
}
