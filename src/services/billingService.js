import { supabase } from './supabase'
import { deductSaleStock } from './stockService'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isValidUUID = (v) => typeof v === 'string' && UUID_REGEX.test(v)

const LOCAL_INVOICES_KEY = 'ns_local_finalized_invoices'

export function getLocalInvoices() {
  try {
    const raw = localStorage.getItem(LOCAL_INVOICES_KEY)
    return raw ? JSON.parse(raw) : []
  } catch (e) {
    return []
  }
}

export function saveLocalInvoice(inv) {
  try {
    const list = getLocalInvoices()
    const idx = list.findIndex(i => i.id === inv.id || i.invoice_number === inv.invoice_number)
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...inv }
    } else {
      list.unshift(inv)
    }
    localStorage.setItem(LOCAL_INVOICES_KEY, JSON.stringify(list.slice(0, 500)))
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ns_local_invoice_created'))
    }
  } catch (e) {
    console.warn('Could not save local invoice backup:', e)
  }
}

export async function createFinalizedInvoice(invoiceData) {
  const {
    branchId, branchName, customerId, customerName, customerPhone, customerAddress,
    customerGstin, salespersonId, salespersonName, subtotal, discountAmount,
    taxableAmount, gstAmount, grandTotal, paymentMethod, paymentStatus, notes, items,
    customInvoiceNumber, billing_entity, billingEntity
  } = invoiceData

  // Fetch existing product IDs to prevent foreign key errors if custom/local products are billed
  let existingProductIds = new Set()
  try {
    const { data: dbProds } = await supabase.from('ns_products').select('id')
    if (dbProds && dbProds.length > 0) {
      dbProds.forEach(p => existingProductIds.add(p.id))
    }
  } catch (e) {
    // Ignore and proceed
  }

  // Ensure all item rows have required numerical fields (subtotal, total, gst_amount, etc.)
  const formattedItems = (items || []).map((it) => {
    const qty = Number(it.quantity) || 1
    const price = Number(it.unit_price) || 0
    const disc = Number(it.discount_amount) || 0
    const lineSubtotal = Math.round(((price * qty) - disc) * 100) / 100
    const gstPct = Number(it.gst_percentage) || 0
    const lineGst = Math.round(((lineSubtotal * gstPct) / 100) * 100) / 100
    const lineTotal = Math.round((lineSubtotal + lineGst) * 100) / 100

    const validProdId = (isValidUUID(it.product_id) && existingProductIds.has(it.product_id))
      ? it.product_id
      : null

    return {
      product_id: validProdId,
      product_name: it.product_name || 'Item',
      sku: it.sku || '',
      hsn_code: it.hsn_code || '0910',
      quantity: qty,
      unit_price: price,
      discount_amount: disc,
      gst_percentage: gstPct,
      subtotal: Number(it.subtotal != null ? it.subtotal : lineSubtotal),
      gst_amount: Number(it.gst_amount != null ? it.gst_amount : lineGst),
      total: Number(it.total != null ? it.total : lineTotal),
    }
  })
  
  // Validate UUID parameters
  const validBranchId = isValidUUID(branchId) ? branchId : null
  const validCustomerId = isValidUUID(customerId) ? customerId : null
  const validSalespersonId = isValidUUID(salespersonId) ? salespersonId : null

  // Map payment method and status to satisfy Postgres CHECK constraints:
  // ns_invoices_payment_method_check: CHECK (payment_method IN ('cash', 'card', 'upi', 'credit'))
  // ns_invoices_payment_status_check: CHECK (payment_status IN ('paid', 'pending', 'failed'))
  const dbPaymentMethod = (paymentMethod === 'pay_later' || paymentMethod === 'credit' || paymentMethod === 'cheque')
    ? 'credit'
    : (paymentMethod === 'neft' ? 'card' : (paymentMethod || 'cash'))

  const dbPaymentStatus = (paymentStatus === 'unpaid' || paymentStatus === 'pending' || paymentMethod === 'pay_later' || paymentMethod === 'credit')
    ? 'pending'
    : (paymentStatus === 'failed' ? 'failed' : 'paid')

  let enrichedNotes = notes || ''
  const activeEntity = billing_entity || billingEntity || null
  if (activeEntity && !enrichedNotes.includes('[BILLING_ENTITY:')) {
    enrichedNotes = `${enrichedNotes}\n[BILLING_ENTITY:${activeEntity}]`.trim()
  }
  if (paymentMethod === 'pay_later' && !enrichedNotes.includes('[PAYMENT_METHOD:pay_later]')) {
    enrichedNotes = `${enrichedNotes}\n[PAYMENT_METHOD:pay_later]`.trim()
  } else if (paymentMethod === 'cheque' && !enrichedNotes.includes('[PAYMENT_METHOD:cheque]')) {
    enrichedNotes = `${enrichedNotes}\n[PAYMENT_METHOD:cheque]`.trim()
  } else if (paymentMethod === 'neft' && !enrichedNotes.includes('[PAYMENT_METHOD:neft]')) {
    enrichedNotes = `${enrichedNotes}\n[PAYMENT_METHOD:neft]`.trim()
  }

  // Ensure branch is properly assigned (never default to 'Main Branch' for Coimbatore/Madurai staff)
  const effectiveBranchName = (branchName && branchName !== 'Main Branch')
    ? branchName
    : (validBranchId === 'c9568dd2-9810-4b09-9917-438f6413d315' ? 'Madurai' : 'Coimbatore')
  const effectiveBranchId = validBranchId || (effectiveBranchName === 'Madurai' ? 'c9568dd2-9810-4b09-9917-438f6413d315' : 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf')

  // Pass null to p_salesperson_id in the RPC to prevent ns_audit_logs_user_id_fkey
  // foreign key constraint violation (ns_users staff IDs are not in auth.users)
  const { data, error } = await supabase.rpc('ns_create_finalized_invoice', {
    p_branch_id: effectiveBranchId,
    p_branch_name: effectiveBranchName,
    p_customer_id: validCustomerId,
    p_customer_name: customerName || 'Walk-in Customer',
    p_customer_phone: customerPhone || null,
    p_customer_address: customerAddress || null,
    p_customer_gstin: customerGstin || null,
    p_salesperson_id: null,
    p_salesperson_name: salespersonName || 'Staff',
    p_subtotal: Number(subtotal) || 0,
    p_discount_amount: Number(discountAmount) || 0,
    p_taxable_amount: Number(taxableAmount || (Number(subtotal) - Number(discountAmount || 0))),
    p_gst_amount: Number(gstAmount) || 0,
    p_grand_total: Number(grandTotal) || 0,
    p_payment_method: dbPaymentMethod,
    p_payment_status: dbPaymentStatus,
    p_notes: enrichedNotes || null,
    p_items: formattedItems,
  })

  if (error) throw error

  // If custom branch invoice number was generated, update invoice_number in remote record
  let finalInvoiceNumber = data?.invoice_number
  if (data?.invoice_id && customInvoiceNumber) {
    try {
      await supabase
        .from('ns_invoices')
        .update({ invoice_number: customInvoiceNumber })
        .eq('id', data.invoice_id)
      finalInvoiceNumber = customInvoiceNumber
    } catch (e) {
      console.warn('Could not update custom invoice_number in remote database:', e)
    }
  }

  // Ensure salesperson_id is linked to the created invoice
  if (data?.invoice_id && validSalespersonId) {
    try {
      await supabase
        .from('ns_invoices')
        .update({ salesperson_id: validSalespersonId })
        .eq('id', data.invoice_id)
    } catch (e) {
      console.warn('Could not link salesperson_id to invoice:', e)
    }
  }

  if (data?.invoice_id) {
    saveLocalInvoice({
      id: data.invoice_id,
      invoice_number: finalInvoiceNumber || data.invoice_number,
      branch_id: effectiveBranchId,
      branch_name: data.branch_name || effectiveBranchName,
      customer_id: validCustomerId,
      customer_name: customerName || 'Walk-in Customer',
      customer_phone: customerPhone || null,
      customer_address: customerAddress || null,
      customer_gstin: customerGstin || null,
      salesperson_id: validSalespersonId || salespersonId,
      salesperson_name: salespersonName || 'Staff',
      subtotal: Number(subtotal) || 0,
      discount_amount: Number(discountAmount) || 0,
      taxable_amount: Number(taxableAmount || (Number(subtotal) - Number(discountAmount || 0))),
      gst_amount: Number(gstAmount) || 0,
      grand_total: Number(grandTotal) || 0,
      payment_method: paymentMethod || 'cash',
      payment_status: paymentStatus || 'paid',
      status: 'finalized',
      notes: enrichedNotes || notes || null,
      billing_entity: activeEntity,
      created_at: data.created_at || new Date().toISOString(),
      items: formattedItems,
    })

    // Sync local branch stock cache & notify UI (remote DB stock is already deducted atomically inside ns_create_finalized_invoice)
    if (validBranchId && formattedItems && formattedItems.length > 0) {
      try {
        deductSaleStock({
          branchId: validBranchId,
          items: formattedItems,
          invoiceNumber: finalInvoiceNumber || data.invoice_number,
          salespersonName: salespersonName || 'Staff',
          syncRemote: false,
        })
      } catch (err) {
        console.warn('Stock deduction notice:', err)
      }
    }
  }

  return {
    ...data,
    invoice_number: finalInvoiceNumber || data?.invoice_number,
  }
}

export async function cancelInvoice(invoiceId, reason) {
  let resultData = null
  const { data, error } = await supabase.rpc('ns_cancel_invoice', {
    p_invoice_id: invoiceId,
    p_reason: reason || '',
  })
  if (error) {
    // Fallback to direct update if RPC function is missing in schema
    if (error.message && (error.message.includes('ns_cancel_invoice') || error.message.includes('function') || error.code === 'PGRST202')) {
      const { data: updData, error: updErr } = await supabase
        .from('ns_invoices')
        .update({
          status: 'cancelled',
          cancelled_at: new Date().toISOString(),
          cancellation_reason: reason || '',
        })
        .eq('id', invoiceId)
        .select('id, invoice_number, status')
        .single()
      if (updErr) throw updErr
      resultData = updData
    } else {
      throw error
    }
  } else {
    resultData = data
  }

  try {
    const localList = getLocalInvoices()
    const idx = localList.findIndex(i => i.id === invoiceId)
    if (idx >= 0) {
      localList[idx] = { ...localList[idx], status: 'cancelled', cancellation_reason: reason || '' }
      localStorage.setItem(LOCAL_INVOICES_KEY, JSON.stringify(localList))
    }
  } catch (e) {}

  return {
    ...(resultData || {}),
    invoice_id: resultData?.invoice_id || resultData?.id || invoiceId,
    invoice_number: resultData?.invoice_number || null,
  }
}

/**
 * Helper to extract UPI / Cheque digital payment proof, cheque metadata,
 * and Pay Later partial settlement history from an invoice
 */
export function extractInvoicePaymentDetails(invoice) {
  if (!invoice) return {}
  let proofUrl = invoice.payment_proof_url || null
  let chequeNo = invoice.cheque_number || null
  let chequeBank = invoice.cheque_bank || null
  let chequeDate = invoice.cheque_date || null
  let proofType = null

  let paidAmount = Number(invoice.paid_amount) || 0
  let dueAmount = invoice.due_amount !== undefined ? Number(invoice.due_amount) : NaN
  let settlements = Array.isArray(invoice.settlement_history) ? [...invoice.settlement_history] : []
  let a4Verified = false
  let a4VerifiedAt = null
  let a4VerifiedBy = null
  let billingEntity = invoice.billing_entity || invoice.billingEntity || null

  if (invoice.notes && typeof invoice.notes === 'string') {
    const entityMatch = invoice.notes.match(/\[BILLING_ENTITY:([a-zA-Z0-9_-]+)\]/)
    if (entityMatch && entityMatch[1]) {
      billingEntity = entityMatch[1].trim()
    }
    const upiMatch = invoice.notes.match(/\[UPI_PROOF:([\s\S]+?)\]/)
    if (upiMatch && upiMatch[1]) {
      proofUrl = proofUrl || upiMatch[1].trim()
      proofType = 'upi'
    }

    const chequeProofMatch = invoice.notes.match(/\[CHEQUE_PROOF:([\s\S]+?)\]/)
    if (chequeProofMatch && chequeProofMatch[1]) {
      proofUrl = proofUrl || chequeProofMatch[1].trim()
      proofType = 'cheque'
    }

    const noMatch = invoice.notes.match(/\[CHEQUE_NO:([\s\S]+?)\]/)
    if (noMatch && noMatch[1]) {
      chequeNo = noMatch[1].trim()
    }

    const bankMatch = invoice.notes.match(/\[CHEQUE_BANK:([\s\S]+?)\]/)
    if (bankMatch && bankMatch[1]) {
      chequeBank = bankMatch[1].trim()
    }

    const dateMatch = invoice.notes.match(/\[CHEQUE_DATE:([\s\S]+?)\]/)
    if (dateMatch && dateMatch[1]) {
      chequeDate = dateMatch[1].trim()
    }

    const paidMatch = invoice.notes.match(/\[PAID_AMOUNT:([\s\S]+?)\]/)
    if (paidMatch && !isNaN(Number(paidMatch[1]))) {
      paidAmount = Math.round(Number(paidMatch[1]))
    }

    const dueMatch = invoice.notes.match(/\[DUE_AMOUNT:([\s\S]+?)\]/)
    if (dueMatch && !isNaN(Number(dueMatch[1]))) {
      dueAmount = Math.round(Number(dueMatch[1]))
    }

    const stlMatches = invoice.notes.matchAll(/\[SETTLEMENT:(\{[\s\S]+?\})\]/g)
    for (const m of stlMatches) {
      try {
        const item = JSON.parse(m[1])
        if (!settlements.some(s => s.receipt_number === item.receipt_number && s.date === item.date)) {
          settlements.push(item)
        }
      } catch (e) {}
    }

    const a4Match = invoice.notes.match(/\[A4_PRINT_VERIFIED:([\s\S]+?)\]/)
    if (a4Match && a4Match[1]) {
      try {
        const parsed = JSON.parse(a4Match[1])
        a4Verified = Boolean(parsed.verified)
        a4VerifiedAt = parsed.verified_at
        a4VerifiedBy = parsed.verified_by
      } catch (e) {
        a4Verified = a4Match[1].trim() === 'true'
      }
    }
  }

  // Fallback to local storage verification if not in remote notes yet
  if (!a4Verified && invoice.id) {
    try {
      const localFlag = localStorage.getItem(`ns_a4_verified_${invoice.id}`)
      if (localFlag === 'true') {
        a4Verified = true
      }
    } catch (e) {}
  }

  const grandTotal = Math.round(Number(invoice.grand_total) || 0)

  // Resolve true payment method from notes or DB ('credit' -> 'pay_later' or 'cheque')
  let effectiveMethod = invoice.payment_method || 'cash'
  if (invoice.notes && typeof invoice.notes === 'string') {
    const pmMatch = invoice.notes.match(/\[PAYMENT_METHOD:([\s\S]+?)\]/)
    if (pmMatch && pmMatch[1]) {
      effectiveMethod = pmMatch[1].trim()
    }
  }
  if (effectiveMethod === 'card') {
    effectiveMethod = 'neft'
  }
  if (effectiveMethod === 'credit') {
    if (chequeNo || chequeBank || proofType === 'cheque' || invoice.notes?.includes('[CHEQUE_')) {
      effectiveMethod = 'cheque'
    } else {
      effectiveMethod = 'pay_later'
    }
  }

  const isPayLater = effectiveMethod === 'pay_later' || effectiveMethod === 'credit'

  if (isPayLater) {
    if (isNaN(dueAmount)) {
      if (invoice.payment_status === 'paid') {
        paidAmount = grandTotal
        dueAmount = 0
      } else {
        dueAmount = Math.max(0, grandTotal - paidAmount)
      }
    }
  } else {
    paidAmount = grandTotal
    dueAmount = 0
  }

  let effectiveStatus = invoice.payment_status || 'paid'
  if (isPayLater) {
    if (dueAmount <= 0) {
      effectiveStatus = 'paid'
    } else if (paidAmount > 0) {
      effectiveStatus = 'partially_paid'
    } else {
      effectiveStatus = 'unpaid'
    }
  }

  if (!proofType && (effectiveMethod === 'cheque' || chequeNo || chequeBank)) {
    proofType = 'cheque'
  } else if (!proofType && effectiveMethod === 'upi') {
    proofType = 'upi'
  }

  return {
    payment_method: effectiveMethod,
    payment_proof_url: proofUrl,
    cheque_number: chequeNo,
    cheque_bank: chequeBank,
    cheque_date: chequeDate,
    proof_type: proofType,
    paid_amount: paidAmount,
    due_amount: dueAmount,
    effective_status: effectiveStatus,
    settlement_history: settlements,
    a4_verified: a4Verified,
    a4_verified_at: a4VerifiedAt,
    a4_verified_by: a4VerifiedBy,
    billing_entity: billingEntity,
  }
}

/**
 * Toggle or set Branch Admin A4 invoice verification status
 */
export async function setInvoiceA4Verified(invoiceId, isVerified, adminName = 'Branch Admin', existingNotes = '') {
  try {
    let notes = existingNotes || ''
    notes = notes.replace(/\[A4_PRINT_VERIFIED:[\s\S]*?\]/g, '').trim()
    if (isVerified) {
      const payload = JSON.stringify({
        verified: true,
        verified_at: new Date().toISOString(),
        verified_by: adminName
      })
      notes += `\n[A4_PRINT_VERIFIED:${payload}]`
    }

    try {
      localStorage.setItem(`ns_a4_verified_${invoiceId}`, isVerified ? 'true' : 'false')
    } catch (e) {}

    await supabase
      .from('ns_invoices')
      .update({ notes: notes.trim() })
      .eq('id', invoiceId)

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ns_invoice_a4_verified', { detail: { invoiceId, isVerified, notes: notes.trim() } }))
    }
    return { success: true, notes: notes.trim() }
  } catch (err) {
    console.warn('Could not update invoice A4 verification status in DB:', err)
    try {
      localStorage.setItem(`ns_a4_verified_${invoiceId}`, isVerified ? 'true' : 'false')
    } catch (e) {}
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ns_invoice_a4_verified', { detail: { invoiceId, isVerified } }))
    }
    return { success: false }
  }
}

export function getInvoicePaymentProof(invoice) {
  const details = extractInvoicePaymentDetails(invoice)
  return details.payment_proof_url || null
}

/**
 * Scenario 1: Calculate First-In First-Out (FIFO) distribution across customer bills
 */
export function calculateFifoSettlement(bills = [], totalAmount = 0) {
  // Sort oldest first by created_at
  const toDec = (n) => Math.round((Number(n) || 0) * 100) / 100
  const sorted = [...bills].sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
  let remainingMoney = Math.max(0, toDec(totalAmount))

  const allocatedBills = sorted.map(b => {
    const details = extractInvoicePaymentDetails(b)
    const grandTotal = toDec(b.grand_total)
    const prevPaid = toDec(details.paid_amount)
    const curDue = Math.max(0, toDec(details.due_amount !== undefined ? Number(details.due_amount) : (grandTotal - prevPaid)))

    if (curDue <= 0) {
      return {
        ...b,
        grandTotal,
        previousPaid: prevPaid,
        currentDue: 0,
        amountPaying: 0,
        newPaid: prevPaid,
        newDue: 0,
        newStatus: 'paid',
        settlementType: 'already_paid'
      }
    }

    if (remainingMoney <= 0) {
      return {
        ...b,
        grandTotal,
        previousPaid: prevPaid,
        currentDue: curDue,
        amountPaying: 0,
        newPaid: prevPaid,
        newDue: curDue,
        newStatus: prevPaid > 0 ? 'partially_paid' : 'unpaid',
        settlementType: 'no_allocation'
      }
    }

    const allocation = toDec(Math.min(remainingMoney, curDue))
    remainingMoney = toDec(remainingMoney - allocation)
    const newPaid = toDec(prevPaid + allocation)
    const newDue = toDec(Math.max(0, curDue - allocation))
    const newStatus = newDue === 0 ? 'paid' : 'partially_paid'

    return {
      ...b,
      grandTotal,
      previousPaid: prevPaid,
      currentDue: curDue,
      amountPaying: allocation,
      newPaid,
      newDue,
      newStatus,
      settlementType: newDue === 0 ? 'fully_settled' : 'partially_settled'
    }
  })

  return {
    allocatedBills,
    totalAllocated: toDec(toDec(totalAmount) - remainingMoney),
    totalSettled: toDec(toDec(totalAmount) - remainingMoney),
    excessAmount: remainingMoney
  }
}

/**
 * Execute Pay Later Customer Invoices Settlement
 * Supports both Scenario 1 (FIFO across all bills) and Scenario 2 (Targeted single or specific bills)
 */
export async function settleCustomerPayLaterInvoices({
  customerId,
  customerName,
  settlements = [],
  totalCollected = 0,
  paymentMethod = 'cash',
  proofUrl = null,
  chequeNumber = '',
  chequeBank = '',
  chequeDate = '',
  notes = '',
  salespersonName = 'Staff',
  branchId = null,
}) {
  const effectiveSettlements = settlements.filter(s => Number(s.amountPaying) > 0)
  if (effectiveSettlements.length === 0) {
    throw new Error('No bill settlement amounts to allocate')
  }

  const receiptNumber = `REC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`
  const settledAt = new Date().toISOString()
  const localList = getLocalInvoices()

  for (const item of effectiveSettlements) {
    const invId = item.invoiceId || item.id
    let existing = localList.find(l => l.id === invId || l.invoice_number === item.invoice_number)

    if (!existing) {
      try {
        const { data } = await supabase.from('ns_invoices').select('*').eq('id', invId).maybeSingle()
        if (data) existing = data
      } catch (e) {}
    }

    const currentNotes = existing?.notes || ''
    let cleanNotes = currentNotes
      .replace(/\[PAID_AMOUNT:[\s\S]+?\]/g, '')
      .replace(/\[DUE_AMOUNT:[\s\S]+?\]/g, '')
      .trim()

    const settlementEntry = {
      receipt_number: receiptNumber,
      date: settledAt,
      amount_paid: item.amountPaying,
      previous_paid: item.previousPaid || 0,
      new_paid: item.newPaid,
      new_due: item.newDue,
      status: item.newStatus,
      payment_method: paymentMethod,
      payment_proof_url: proofUrl || null,
      cheque_number: chequeNumber || null,
      cheque_bank: chequeBank || null,
      cheque_date: chequeDate || null,
      salesperson_name: salespersonName,
      customer_id: customerId,
      customer_name: customerName,
      notes: notes || 'Pay Later settlement',
    }

    cleanNotes += `\n[PAID_AMOUNT:${item.newPaid}]`
    cleanNotes += `\n[DUE_AMOUNT:${item.newDue}]`
    cleanNotes += `\n[SETTLEMENT:${JSON.stringify(settlementEntry)}]`

    if (paymentMethod === 'upi' && proofUrl && !cleanNotes.includes('[UPI_PROOF:')) {
      cleanNotes += `\n[UPI_PROOF:${proofUrl}]`
    } else if (paymentMethod === 'cheque') {
      if (chequeNumber && !cleanNotes.includes('[CHEQUE_NO:')) cleanNotes += `\n[CHEQUE_NO:${chequeNumber}]`
      if (chequeBank && !cleanNotes.includes('[CHEQUE_BANK:')) cleanNotes += `\n[CHEQUE_BANK:${chequeBank}]`
      if (chequeDate && !cleanNotes.includes('[CHEQUE_DATE:')) cleanNotes += `\n[CHEQUE_DATE:${chequeDate}]`
      if (proofUrl && !cleanNotes.includes('[CHEQUE_PROOF:')) cleanNotes += `\n[CHEQUE_PROOF:${proofUrl}]`
    }

    // Update remote Supabase (map to 'paid' or 'pending' to satisfy Postgres CHECK constraint)
    try {
      await supabase
        .from('ns_invoices')
        .update({
          payment_status: item.newDue === 0 ? 'paid' : 'pending',
          notes: cleanNotes.trim()
        })
        .eq('id', invId)
    } catch (e) {
      console.warn('Could not update remote invoice settlement:', e)
    }

    // Update local storage cache
    saveLocalInvoice({
      ...(existing || {}),
      id: invId,
      invoice_number: item.invoice_number || existing?.invoice_number,
      customer_id: customerId || existing?.customer_id,
      customer_name: customerName || existing?.customer_name,
      payment_status: item.newStatus,
      paid_amount: item.newPaid,
      due_amount: item.newDue,
      notes: cleanNotes.trim(),
      payment_proof_url: proofUrl || existing?.payment_proof_url,
      cheque_number: chequeNumber || existing?.cheque_number,
      cheque_bank: chequeBank || existing?.cheque_bank,
      cheque_date: chequeDate || existing?.cheque_date,
    })
  }

  // Save settlement receipt in history
  const receiptRecord = {
    receipt_number: receiptNumber,
    date: settledAt,
    customer_id: customerId,
    customer_name: customerName,
    total_collected: totalCollected,
    payment_method: paymentMethod,
    proof_url: proofUrl,
    cheque_number: chequeNumber,
    cheque_bank: chequeBank,
    cheque_date: chequeDate,
    salesperson_name: salespersonName,
    notes,
    settled_bills: effectiveSettlements,
  }

  try {
    const raw = localStorage.getItem('ns_settlement_receipts')
    const list = raw ? JSON.parse(raw) : []
    list.unshift(receiptRecord)
    localStorage.setItem('ns_settlement_receipts', JSON.stringify(list.slice(0, 100)))
  } catch (e) {}

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ns_paylater_settled', { detail: receiptRecord }))
    window.dispatchEvent(new Event('ns_local_invoice_created'))
  }

  return receiptRecord
}


export async function getInvoices(arg1 = {}, arg2 = {}) {
  // Support both getInvoices(filters) and getInvoices(companyId, filters)
  const filters = (arg1 && typeof arg1 === 'object') ? arg1 : (arg2 || {})

  let query = supabase
    .from('ns_invoices')
    .select('*')
    .order('created_at', { ascending: false })

  if (filters.branchId && isValidUUID(filters.branchId)) {
    query = query.eq('branch_id', filters.branchId)
  }
  if (filters.salespersonId && isValidUUID(filters.salespersonId)) {
    if (filters.salespersonName) {
      query = query.or(`salesperson_id.eq.${filters.salespersonId},salesperson_name.ilike.%${filters.salespersonName}%`)
    } else {
      query = query.eq('salesperson_id', filters.salespersonId)
    }
  } else if (filters.salespersonName) {
    query = query.ilike('salesperson_name', `%${filters.salespersonName}%`)
  }
  if (filters.paymentMethod) {
    if (filters.paymentMethod === 'pay_later' || filters.paymentMethod === 'credit') {
      query = query.or('payment_method.eq.pay_later,payment_method.eq.credit')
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
  if (filters.status) {
    query = query.eq('status', filters.status)
  }
  if (filters.search) {
    const q = filters.search.trim()
    query = query.or(`invoice_number.ilike.%${q}%,customer_name.ilike.%${q}%,customer_phone.ilike.%${q}%`)
  }

  let dbInvoices = []
  let querySuccess = false
  try {
    const { data, error } = await query
    if (!error && data) {
      dbInvoices = data
      querySuccess = true
    }
  } catch (err) {
    console.warn('Could not load remote invoices, using local cache:', err)
  }

  // Merge with local invoices (and clean up any local cache entries that were deleted on server)
  const localList = getLocalInvoices()
  if (querySuccess && typeof window !== 'undefined' && navigator.onLine) {
    try {
      const dbIds = new Set(dbInvoices.map(m => m.id))
      const dbNumbers = new Set(dbInvoices.map(m => m.invoice_number))
      const unsyncedOnly = localList.filter(l => l.is_offline && !dbIds.has(l.id) && !dbNumbers.has(l.invoice_number))
      if (unsyncedOnly.length !== localList.length) {
        localStorage.setItem(LOCAL_INVOICES_KEY, JSON.stringify(unsyncedOnly))
      }
    } catch (e) {}
  }

  const merged = [...dbInvoices]

  for (const localInv of localList) {
    if (!merged.some(m => m.id === localInv.id || m.invoice_number === localInv.invoice_number)) {
      // Check filters
      if (filters.branchId && localInv.branch_id && localInv.branch_id !== filters.branchId) continue
      if (filters.salespersonName && localInv.salesperson_name && !localInv.salesperson_name.toLowerCase().includes(filters.salespersonName.toLowerCase())) continue
      if (filters.paymentMethod) {
        const pm = (localInv.payment_method || '').toLowerCase()
        const target = filters.paymentMethod.toLowerCase()
        if (target === 'pay_later' || target === 'credit') {
          if (pm !== 'pay_later' && pm !== 'credit') continue
        } else if (pm !== target) {
          continue
        }
      }
      if (filters.status && localInv.status !== filters.status) continue
      if (filters.startDate && new Date(localInv.created_at) < new Date(filters.startDate)) continue
      if (filters.endDate && new Date(localInv.created_at) > new Date(filters.endDate)) continue
      if (filters.search) {
        const q = filters.search.toLowerCase()
        const matches = (localInv.invoice_number && localInv.invoice_number.toLowerCase().includes(q)) ||
                        (localInv.customer_name && localInv.customer_name.toLowerCase().includes(q)) ||
                        (localInv.customer_phone && localInv.customer_phone.includes(q))
        if (!matches) continue
      }
      merged.push(localInv)
    }
  }

  merged.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  // Attach extracted payment proof & cheque metadata to all invoice objects
  return merged.map(inv => {
    const details = extractInvoicePaymentDetails(inv)
    let bName = inv.branch_name
    let bId = inv.branch_id
    if (!bName || bName === 'Main Branch') {
      if (bId === 'c9568dd2-9810-4b09-9917-438f6413d315' || inv.invoice_number?.includes('MDU')) {
        bName = 'Madurai'
        bId = 'c9568dd2-9810-4b09-9917-438f6413d315'
      } else {
        bName = 'Coimbatore'
        bId = bId || 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf'
      }
    }
    return {
      ...inv,
      branch_name: bName,
      branch_id: bId,
      ...details
    }
  })
}

export async function getInvoiceWithItems(invoiceId) {
  let invoice = null
  let items = []

  try {
    const { data: invData, error: invError } = await supabase
      .from('ns_invoices')
      .select('*')
      .eq('id', invoiceId)
      .maybeSingle()

    if (!invError && invData) {
      invoice = invData
      const { data: itemsData, error: itemsError } = await supabase
        .from('ns_invoice_items')
        .select('*')
        .eq('invoice_id', invoiceId)
        .order('created_at', { ascending: true })

      if (!itemsError && itemsData) {
        items = itemsData
      }
    }
  } catch (err) {
    //
  }

  if (invoice) {
    const details = extractInvoicePaymentDetails(invoice)
    return {
      ...invoice,
      ...details,
      items: items || []
    }
  }

  // Fallback to local storage
  const localList = getLocalInvoices()
  const localMatch = localList.find(i => i.id === invoiceId || i.invoice_number === invoiceId)
  if (localMatch) {
    const details = extractInvoicePaymentDetails(localMatch)
    return {
      ...localMatch,
      ...details
    }
  }
  return null
}

export async function getDashboardStats(companyId, salespersonId, salespersonName) {
  const today = new Date()
  const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString()
  const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).toISOString()

  let dbInvoices = []
  try {
    let query = supabase
      .from('ns_invoices')
      .select('id, invoice_number, grand_total, status, created_at, salesperson_id, salesperson_name')
      .eq('status', 'finalized')

    if (salespersonId && isValidUUID(salespersonId)) {
      if (salespersonName) {
        query = query.or(`salesperson_id.eq.${salespersonId},salesperson_name.ilike.%${salespersonName}%`)
      } else {
        query = query.eq('salesperson_id', salespersonId)
      }
    } else if (salespersonName) {
      query = query.ilike('salesperson_name', `%${salespersonName}%`)
    }

    const { data, error } = await query
    if (!error && data) {
      dbInvoices = data
    }
  } catch (e) {
    //
  }

  // Merge with local invoices
  const localList = getLocalInvoices()
  const allInvoices = [...dbInvoices]

  for (const loc of localList) {
    if (!allInvoices.some(i => i.id === loc.id || i.invoice_number === loc.invoice_number)) {
      if (salespersonName && loc.salesperson_name && !loc.salesperson_name.toLowerCase().includes(salespersonName.toLowerCase())) {
        continue
      }
      allInvoices.push(loc)
    }
  }

  const todayStr = new Date().toISOString().slice(0, 10)
  const todayInvoices = allInvoices.filter((inv) => {
    if (!inv.created_at) return false
    const dStr = typeof inv.created_at === 'string' ? inv.created_at.slice(0, 10) : ''
    const localD = new Date(inv.created_at)
    const localStr = !isNaN(localD.getTime()) ? `${localD.getFullYear()}-${String(localD.getMonth() + 1).padStart(2, '0')}-${String(localD.getDate()).padStart(2, '0')}` : ''
    return dStr === todayStr || localStr === todayStr
  })

  const todayCount = todayInvoices.length
  const todaySales = todayInvoices.reduce((sum, inv) => sum + Number(inv.grand_total || 0), 0)
  const totalCount = allInvoices.length
  const totalSales = allInvoices.reduce((sum, inv) => sum + Number(inv.grand_total || 0), 0)

  return { todayCount, todaySales, totalCount, totalSales }
}

/**
 * Completely clear all invoices, line items, and sale stock movements
 * for a clean slate.
 */
export async function clearAllInvoices() {
  try {
    await supabase.from('ns_invoice_items').delete().neq('id', '00000000-0000-0000-0000-000000000000')
    await supabase.from('ns_invoices').delete().neq('id', '00000000-0000-0000-0000-000000000000')
    await supabase.from('ns_stock_movements').delete().eq('movement_type', 'sale')
  } catch (err) {
    console.warn('Error clearing remote invoices:', err)
  }

  // Clear browser local storage
  try {
    localStorage.removeItem(LOCAL_INVOICES_KEY)
  } catch (e) {}

  // Clear offline IndexedDB draft bills
  try {
    const { getDB } = await import('../utils/offlineDB')
    const db = await getDB()
    const all = await db.getAll('draft_bills')
    for (const d of all) {
      await db.delete('draft_bills', d.localId)
    }
  } catch (e) {}

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('ns_local_invoice_created'))
  }
  return true
}
