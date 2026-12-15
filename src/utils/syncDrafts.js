import { createFinalizedInvoice } from '../services/billingService'
import { getPendingDraftBills, markDraftSynced, markDraftError, deleteDraft } from './offlineDB'

export async function syncPendingDrafts() {
  const pending = await getPendingDraftBills()
  const results = []

  for (const draft of pending) {
    try {
      // Accurately resolve branch: Ensure Coimbatore salesperson bills stay in Coimbatore branch!
      const branchId = draft.branchId || draft.branch_id || (draft.branchName?.includes('Madurai') ? 'c9568dd2-9810-4b09-9917-438f6413d315' : 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf')
      const branchName = (draft.branchName && draft.branchName !== 'Main Branch')
        ? draft.branchName
        : (draft.branch_name && draft.branch_name !== 'Main Branch'
            ? draft.branch_name
            : (branchId === 'c9568dd2-9810-4b09-9917-438f6413d315' ? 'Madurai' : 'Coimbatore'))

      const result = await createFinalizedInvoice({
        ...draft,
        branchId,
        branchName,
        branch_id: branchId,
        branch_name: branchName,
        customInvoiceNumber: draft.customInvoiceNumber || draft.invoice_number || null,
        companyId: draft.companyId,
        customerId: draft.customerId || null,
        customerName: draft.customerName || 'Walk-in Customer',
        customerPhone: draft.customerPhone || null,
        customerAddress: draft.customerAddress || null,
        customerGstin: draft.customerGstin || draft.customer_gstin || null,
        salespersonId: draft.salespersonId || null,
        salespersonName: draft.salespersonName || '',
        subtotal: draft.subtotal,
        discountAmount: draft.discountAmount || 0,
        taxableAmount: draft.taxableAmount || (Number(draft.subtotal) - Number(draft.discountAmount || 0)),
        gstAmount: draft.gstAmount || 0,
        grandTotal: draft.grandTotal,
        paymentMethod: draft.paymentMethod || 'cash',
        paymentStatus: draft.paymentStatus || 'paid',
        notes: draft.notes || null,
        billing_entity: draft.billing_entity || draft.billingEntity || null,
        billingEntity: draft.billingEntity || draft.billing_entity || null,
        items: draft.items,
      })

      if (result?.invoice_id) {
        await markDraftSynced(draft.localId, result.invoice_number)
        results.push({ localId: draft.localId, success: true, invoiceNumber: result.invoice_number })
      }
    } catch (err) {
      await markDraftError(draft.localId, err.message)
      results.push({ localId: draft.localId, success: false, error: err.message })
    }
  }

  return results
}
