import { supabase } from './supabase'
import { getLocalInvoices } from './billingService'

/**
 * Fetch detailed sales data for salesperson and branch analysis
 */
export async function getSalesAnalysis(filters = {}) {
  // 1. Fetch branches list to ensure all branches (even with 0 sales) are represented
  let allBranches = filters.branchesList || []
  if (!allBranches.length) {
    try {
      const { data: bData } = await supabase
        .from('ns_branches')
        .select('id, name, code, is_active')
        .order('name', { ascending: true })
      if (bData) allBranches = bData
    } catch (e) {
      console.warn('Could not load branches for analysis:', e)
    }
  }

  // 2. Query invoices
  let query = supabase
    .from('ns_invoices')
    .select(`
      id,
      invoice_number,
      created_at,
      branch_id,
      branch_name,
      customer_id,
      customer_name,
      customer_phone,
      salesperson_id,
      salesperson_name,
      subtotal,
      discount_amount,
      taxable_amount,
      gst_amount,
      cgst_amount,
      sgst_amount,
      round_off,
      grand_total,
      payment_method,
      payment_status,
      status,
      ns_invoice_items (
        id,
        product_id,
        product_name,
        sku,
        hsn_code,
        quantity,
        unit_price,
        gst_percentage,
        subtotal,
        gst_amount,
        total
      )
    `)
    .eq('status', 'finalized')
    .order('created_at', { ascending: false })

  if (filters.branchId && filters.branchId !== 'all') {
    query = query.eq('branch_id', filters.branchId)
  }
  if (filters.salespersonId && filters.salespersonId !== 'all') {
    query = query.eq('salesperson_id', filters.salespersonId)
  }
  if (filters.paymentMethod && filters.paymentMethod !== 'all') {
    if (filters.paymentMethod === 'neft') {
      query = query.in('payment_method', ['neft', 'card', 'bank'])
    } else if (filters.paymentMethod === 'cheque') {
      query = query.in('payment_method', ['cheque', 'check'])
    } else if (filters.paymentMethod === 'credit') {
      query = query.in('payment_method', ['credit', 'pay_later'])
    } else {
      query = query.eq('payment_method', filters.paymentMethod)
    }
  }
  if (filters.startDate) {
    query = query.gte('created_at', filters.startDate)
  }
  if (filters.endDate) {
    query = query.lte('created_at', filters.endDate)
  }

  let invoices = []
  try {
    const { data, error } = await query
    if (!error && data) {
      invoices = data
    }
  } catch (err) {
    console.warn('Could not load remote invoices for analysis:', err)
  }

  // 3. Merge with local unsynced invoices
  const localList = getLocalInvoices()
  for (const loc of localList) {
    if (!invoices.some(i => i.id === loc.id || i.invoice_number === loc.invoice_number)) {
      if (filters.branchId && filters.branchId !== 'all' && loc.branch_id && loc.branch_id !== filters.branchId) continue
      if (filters.salespersonId && filters.salespersonId !== 'all' && loc.salesperson_id && loc.salesperson_id !== filters.salespersonId) continue
      
      const locPm = (loc.payment_method || '').toLowerCase()
      if (filters.paymentMethod && filters.paymentMethod !== 'all') {
        if (filters.paymentMethod === 'neft' && !['neft', 'card', 'bank'].includes(locPm)) continue
        if (filters.paymentMethod === 'cheque' && !['cheque', 'check'].includes(locPm)) continue
        if (filters.paymentMethod === 'credit' && !['credit', 'pay_later'].includes(locPm)) continue
        if (!['neft', 'cheque', 'credit'].includes(filters.paymentMethod) && locPm !== filters.paymentMethod) continue
      }
      if (filters.startDate && new Date(loc.created_at) < new Date(filters.startDate)) continue
      if (filters.endDate && new Date(loc.created_at) > new Date(filters.endDate)) continue
      invoices.push({
        ...loc,
        ns_invoice_items: loc.items || []
      })
    }
  }

  // 4. Compute aggregated analytics
  let totalRevenue = 0
  let totalDiscount = 0
  let totalTaxable = 0
  let totalGST = 0
  let totalBills = invoices?.length || 0

  let cashTotal = 0
  let upiTotal = 0
  let neftTotal = 0
  let chequeTotal = 0
  let creditTotal = 0

  const salespersonMap = {}
  const branchMap = {}
  const productMap = {}
  const hourlyMap = Array.from({ length: 24 }, (_, i) => ({
    hour: i,
    label: `${i % 12 === 0 ? 12 : i % 12} ${i >= 12 ? 'PM' : 'AM'}`,
    bills: 0,
    revenue: 0,
  }))

  // Pre-seed all branches from database so every branch is visible
  allBranches.forEach(b => {
    branchMap[b.id] = {
      id: b.id,
      name: b.name,
      code: b.code || '',
      billsCount: 0,
      totalSales: 0,
      totalDiscount: 0,
      cash: 0,
      upi: 0,
      neft: 0,
      cheque: 0,
      credit: 0,
      salespersons: new Set(),
      salespersonsCount: 0,
      avgTicket: 0,
      sharePct: 0,
    }
  })

  invoices?.forEach((inv) => {
    const total = Number(inv.grand_total) || 0
    const disc = Number(inv.discount_amount) || 0
    const taxable = Number(inv.taxable_amount) || 0
    const gst = Number(inv.gst_amount) || 0

    totalRevenue += total
    totalDiscount += disc
    totalTaxable += taxable
    totalGST += gst

    // Payment methods
    const pm = (inv.payment_method || '').toLowerCase()
    if (pm === 'cash') cashTotal += total
    else if (pm === 'upi') upiTotal += total
    else if (pm === 'neft' || pm === 'card' || pm === 'bank') neftTotal += total
    else if (pm === 'cheque' || pm === 'check') chequeTotal += total
    else if (pm === 'credit' || pm === 'pay_later') creditTotal += total
    else cashTotal += total

    // Salesperson aggregation
    const spKey = inv.salesperson_id || inv.salesperson_name || 'Counter Operator'
    const spName = inv.salesperson_name || 'Counter Operator'
    if (!salespersonMap[spKey]) {
      salespersonMap[spKey] = {
        id: inv.salesperson_id,
        name: spName,
        branch: inv.branch_name,
        branchId: inv.branch_id,
        billsCount: 0,
        totalSales: 0,
        totalDiscount: 0,
        cashCollected: 0,
        upiCollected: 0,
        neftCollected: 0,
        chequeCollected: 0,
        creditSales: 0,
      }
    }
    salespersonMap[spKey].billsCount += 1
    salespersonMap[spKey].totalSales += total
    salespersonMap[spKey].totalDiscount += disc
    if (pm === 'cash') salespersonMap[spKey].cashCollected += total
    else if (pm === 'upi') salespersonMap[spKey].upiCollected += total
    else if (pm === 'neft' || pm === 'card' || pm === 'bank') salespersonMap[spKey].neftCollected += total
    else if (pm === 'cheque' || pm === 'check') salespersonMap[spKey].chequeCollected += total
    else if (pm === 'credit' || pm === 'pay_later') salespersonMap[spKey].creditSales += total

    // Branch aggregation
    const matchedBranch = allBranches.find(b => b.id === inv.branch_id || b.name === inv.branch_name)
    const bKey = inv.branch_id || (matchedBranch?.id) || inv.branch_name || 'main'
    if (!branchMap[bKey]) {
      branchMap[bKey] = {
        id: inv.branch_id || bKey,
        name: inv.branch_name || matchedBranch?.name || 'Main Branch',
        code: matchedBranch?.code || '',
        billsCount: 0,
        totalSales: 0,
        totalDiscount: 0,
        cash: 0,
        upi: 0,
        neft: 0,
        cheque: 0,
        credit: 0,
        salespersons: new Set(),
        salespersonsCount: 0,
        avgTicket: 0,
        sharePct: 0,
      }
    }
    const bEntry = branchMap[bKey]
    bEntry.billsCount += 1
    bEntry.totalSales += total
    bEntry.totalDiscount += disc
    if (pm === 'cash') bEntry.cash += total
    else if (pm === 'upi') bEntry.upi += total
    else if (pm === 'neft' || pm === 'card' || pm === 'bank') bEntry.neft += total
    else if (pm === 'cheque' || pm === 'check') bEntry.cheque += total
    else if (pm === 'credit' || pm === 'pay_later') bEntry.credit += total

    if (inv.salesperson_name) {
      bEntry.salespersons.add(inv.salesperson_name)
    }

    // Hourly aggregation
    try {
      const date = new Date(inv.created_at)
      const hour = date.getHours()
      if (hourlyMap[hour]) {
        hourlyMap[hour].bills += 1
        hourlyMap[hour].revenue += total
      }
    } catch (e) {
      // ignore date parse error
    }

    // Products aggregation
    inv.ns_invoice_items?.forEach((item) => {
      const pName = item.product_name || 'Unknown Item'
      if (!productMap[pName]) {
        productMap[pName] = {
          name: pName,
          sku: item.sku || '-',
          quantity: 0,
          revenue: 0,
          billsCount: 0,
        }
      }
      productMap[pName].quantity += Number(item.quantity) || 0
      productMap[pName].revenue += Number(item.total) || 0
      productMap[pName].billsCount += 1
    })
  })

  const salespersons = Object.values(salespersonMap).sort((a, b) => b.totalSales - a.totalSales)
  
  // Format branches with calculated averages and contribution percentage
  const branches = Object.values(branchMap).map(b => {
    const spList = Array.from(b.salespersons || [])
    return {
      ...b,
      salespersonsList: spList,
      salespersonsCount: spList.length,
      avgTicket: b.billsCount > 0 ? Math.round(b.totalSales / b.billsCount) : 0,
      sharePct: totalRevenue > 0 ? Math.round((b.totalSales / totalRevenue) * 100) : 0,
    }
  }).sort((a, b) => b.totalSales - a.totalSales)

  const topProducts = Object.values(productMap).sort((a, b) => b.revenue - a.revenue)
  const avgBillValue = totalBills > 0 ? Math.round(totalRevenue / totalBills) : 0

  return {
    invoices: invoices || [],
    totalRevenue,
    totalDiscount,
    totalTaxable,
    totalGST,
    totalBills,
    avgBillValue,
    paymentBreakdown: {
      cash: cashTotal,
      upi: upiTotal,
      neft: neftTotal,
      cheque: chequeTotal,
      credit: creditTotal,
      card: neftTotal, // for backwards compatibility
    },
    salespersons,
    branches,
    topProducts,
    hourlyData: hourlyMap.filter((h) => h.bills > 0),
  }
}

/**
 * Export analyzed sales to CSV
 */
export function exportSalesAnalysisCSV(data, fileNamePrefix = 'NS_Sales_Analysis') {
  if (!data?.invoices || data.invoices.length === 0) return

  const rows = [
    [
      'Invoice Number',
      'Date & Time',
      'Branch',
      'Salesperson',
      'Customer',
      'Customer Phone',
      'Payment Method',
      'Subtotal (Rs)',
      'Discount (Rs)',
      'Taxable (Rs)',
      'GST (Rs)',
      'Grand Total (Rs)',
    ],
  ]

  data.invoices.forEach((inv) => {
    let pm = (inv.payment_method || '').toUpperCase()
    if (pm === 'CARD') pm = 'NEFT'
    if (pm === 'PAY_LATER') pm = 'CREDIT'

    rows.push([
      `"${inv.invoice_number}"`,
      `"${new Date(inv.created_at).toLocaleString('en-IN')}"`,
      `"${inv.branch_name || ''}"`,
      `"${inv.salesperson_name || ''}"`,
      `"${inv.customer_name || 'Walk-in'}"`,
      `"${inv.customer_phone || ''}"`,
      `"${pm}"`,
      inv.subtotal || 0,
      inv.discount_amount || 0,
      inv.taxable_amount || 0,
      inv.gst_amount || 0,
      inv.grand_total || 0,
    ])
  })

  // Summary row
  rows.push([])
  rows.push([
    'TOTAL',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    data.totalDiscount,
    data.totalTaxable,
    data.totalGST,
    data.totalRevenue,
  ])

  const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n')
  const encodedUri = encodeURI(csvContent)
  const link = document.createElement('a')
  link.setAttribute('href', encodedUri)
  link.setAttribute(
    'download',
    `${fileNamePrefix}_${new Date().toISOString().slice(0, 10)}.csv`
  )
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
