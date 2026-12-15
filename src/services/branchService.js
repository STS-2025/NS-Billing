import { supabase } from './supabase'
import { getLocalInvoices } from './billingService'

export async function getBranches() {
  const { data, error } = await supabase
    .from('ns_branches')
    .select('*')
    .order('name', { ascending: true })
  if (error) throw error
  return data || []
}

export async function getBranch(id) {
  const { data, error } = await supabase
    .from('ns_branches')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function createBranch(branch) {
  const { data, error } = await supabase
    .from('ns_branches')
    .insert(branch)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateBranch(id, updates) {
  const { data, error } = await supabase
    .from('ns_branches')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteBranch(id) {
  const { error } = await supabase
    .from('ns_branches')
    .delete()
    .eq('id', id)
  if (error) throw error
}

export async function getBranchAnalytics(branchId = null, startDate = null, endDate = null) {
  let query = supabase
    .from('ns_invoices')
    .select(`
      id,
      invoice_number,
      customer_id,
      customer_name,
      branch_id,
      branch_name,
      grand_total,
      payment_status,
      taxable_amount,
      gst_amount,
      cgst_amount,
      sgst_amount,
      status,
      payment_method,
      notes,
      created_at,
      ns_invoice_items (
        product_id,
        product_name,
        quantity,
        total
      )
    `)
    .eq('status', 'finalized')
    .order('created_at', { ascending: false })

  if (branchId) {
    query = query.eq('branch_id', branchId)
  }
  if (startDate) {
    query = query.gte('created_at', startDate)
  }
  if (endDate) {
    query = query.lte('created_at', endDate)
  }

  let invoices = []
  try {
    const { data, error } = await query
    if (!error && data) {
      invoices = data
    }
  } catch (err) {
    console.warn('Could not load remote analytics invoices:', err)
  }

  // Merge with local invoices for seamless real-time viewing
  const localList = getLocalInvoices()
  for (const loc of localList) {
    if (!invoices.some(i => i.id === loc.id || i.invoice_number === loc.invoice_number)) {
      if (branchId && loc.branch_id !== branchId) continue
      if (startDate && new Date(loc.created_at) < new Date(startDate)) continue
      if (endDate && new Date(loc.created_at) > new Date(endDate)) continue
      invoices.push({
        ...loc,
        ns_invoice_items: (loc.items || []).map(it => ({
          product_id: it.product_id,
          product_name: it.product_name,
          quantity: it.quantity,
          total: it.total || it.subtotal || 0
        }))
      })
    }
  }

  // Calculate product-level breakdowns
  const productSalesMap = {}
  let totalRevenue = 0
  let totalBills = invoices?.length || 0

  invoices?.forEach(inv => {
    totalRevenue += Number(inv.grand_total) || 0
    inv.ns_invoice_items?.forEach(item => {
      const pName = item.product_name || 'Other Product'
      if (!productSalesMap[pName]) {
        productSalesMap[pName] = { name: pName, quantity: 0, revenue: 0 }
      }
      productSalesMap[pName].quantity += Number(item.quantity) || 0
      productSalesMap[pName].revenue += Number(item.total) || 0
    })
  })

  const topProducts = Object.values(productSalesMap).sort((a, b) => b.revenue - a.revenue)

  return {
    invoices: invoices || [],
    totalRevenue,
    totalBills,
    topProducts
  }
}

// ============================================================================
// BRANCH SETTINGS & CUSTOM INVOICE SEQUENCING
// ============================================================================

const BRANCH_SETTINGS_PREFIX = 'ns_branch_settings_'

export function getDefaultBranchSettings(branchId = 'main', fallback = {}) {
  const code = (fallback?.code || 'CBE').toUpperCase()
  const name = fallback?.name || (code === 'CBE' ? 'Coimbatore Branch' : (code === 'MDU' ? 'Madurai Branch' : 'Main Branch'))

  return {
    branch_id: branchId || 'main',
    name: name,
    code: code,
    // Legacy single series fallback
    invoice_prefix: code,
    next_invoice_number: 1001,
    invoice_padding: 4,
    // Per-Entity 3-Product Invoice Series Configuration
    invoice_series: {
      ns: {
        entity_name: 'N.S. MUTHIAH & SONS',
        label: 'NS Asafoetida',
        prefix: code ? `NS-${code}` : 'NS-CBE',
        next_number: 29,
        padding: 6,
        separator: '-'
      },
      vermicelli: {
        entity_name: 'R.Padmavathi & Co',
        label: 'Vermicelli (சேமியா)',
        prefix: '',
        next_number: 80,
        padding: 0,
        separator: ''
      },
      pasta: {
        entity_name: 'M.Ramachandran & Bror',
        label: 'Pasta (பாஸ்தா)',
        prefix: 'CBE',
        next_number: 1002,
        padding: 0,
        separator: ''
      }
    },
    phone: fallback?.phone || (code === 'CBE' ? '0422-2391234 / 9443212345' : '+91 (452) 2323966'),
    email: fallback?.email || `${code.toLowerCase()}@nsmuthiah.com`,
    address: fallback?.address || (code === 'CBE' ? '124, Raja Street, Coimbatore-641001' : '43-43A, Chitrakara Street, Madurai-625001'),
    gstin: fallback?.gstin || '33AAAAA0000A1Z5',
    state_name: 'Tamil Nadu',
    state_code: '33',
    jurisdiction: code === 'CBE' ? 'Coimbatore' : 'Madurai',
    bank_name: 'Tamilnad Mercantile Bank (TMB)',
    bank_account_no: '106539655222660',
    bank_branch: code === 'CBE' ? 'Raja Street, Coimbatore' : 'Main Branch, Madurai',
    bank_ifsc: 'TMBL0000001',
    declaration: 'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.',
    terms_conditions: '1. Goods once sold will not be taken back or exchanged.\n2. Interest @ 18% p.a. will be charged if payment is not made within due date.\n3. All disputes are subject to local jurisdiction.'
  }
}

export function getBranchSettings(branchId, fallback = {}) {
  const key = `${BRANCH_SETTINGS_PREFIX}${branchId || 'main'}`
  const defaults = getDefaultBranchSettings(branchId, fallback)
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const parsed = JSON.parse(raw)
      const mergedSeries = {
        ...defaults.invoice_series,
        ...(parsed.invoice_series || {})
      }
      return {
        ...defaults,
        ...parsed,
        invoice_series: mergedSeries
      }
    }
  } catch (e) {
    console.warn('Error reading branch settings from localStorage:', e)
  }
  return defaults
}

export async function saveBranchSettings(branchId, newSettings) {
  const key = `${BRANCH_SETTINGS_PREFIX}${branchId || 'main'}`
  const existing = getBranchSettings(branchId)
  const merged = { ...existing, ...newSettings, branch_id: branchId || 'main', updated_at: new Date().toISOString() }

  // Save to localStorage
  try {
    localStorage.setItem(key, JSON.stringify(merged))
  } catch (e) {
    console.error('Failed to save branch settings to localStorage:', e)
  }

  // Also broadcast event so open billing / invoices update immediately
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ns_branch_settings_updated', {
      detail: { branchId, settings: merged }
    }))
  }

  // Update Supabase ns_branches if branchId is a valid UUID
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (branchId && UUID_REGEX.test(branchId)) {
    try {
      await supabase
        .from('ns_branches')
        .update({
          name: merged.name,
          code: merged.code,
          address: merged.address,
          phone: merged.phone,
          updated_at: new Date().toISOString()
        })
        .eq('id', branchId)
    } catch (err) {
      console.warn('Could not sync branch settings to ns_branches table:', err)
    }
  }

  return merged
}

export function getNextBranchInvoiceNumber(branchId, fallback = {}, entity = 'ns') {
  const settings = getBranchSettings(branchId, fallback)
  const normEntity = (entity || 'ns').toLowerCase()

  // 1. Per-Entity 3-Product Sequence
  if (settings.invoice_series && settings.invoice_series[normEntity]) {
    const s = settings.invoice_series[normEntity]
    const prefix = (s.prefix || '').trim()
    const nextNum = Number(s.next_number) || 1
    const padding = Number(s.padding) || 0
    const separator = s.separator != null ? s.separator : (prefix ? (normEntity === 'ns' ? '-' : '') : '')

    const formattedNum = padding > 0 ? String(nextNum).padStart(padding, '0') : String(nextNum)
    const invoiceNumber = prefix ? `${prefix}${separator}${formattedNum}` : formattedNum

    // Auto-increment and save
    s.next_number = nextNum + 1
    try {
      const key = `${BRANCH_SETTINGS_PREFIX}${branchId || 'main'}`
      localStorage.setItem(key, JSON.stringify(settings))
    } catch (e) {}

    return invoiceNumber
  }

  // 2. Fallback to generic series
  const prefix = (settings.invoice_prefix || 'INV').trim()
  const nextNum = Number(settings.next_invoice_number) || 1
  const padding = Number(settings.invoice_padding) || 4
  const formattedNum = String(nextNum).padStart(padding, '0')
  const invoiceNumber = `${prefix}-${formattedNum}`

  // Auto-increment and save
  settings.next_invoice_number = nextNum + 1
  try {
    const key = `${BRANCH_SETTINGS_PREFIX}${branchId || 'main'}`
    localStorage.setItem(key, JSON.stringify(settings))
  } catch (e) {}

  return invoiceNumber
}
