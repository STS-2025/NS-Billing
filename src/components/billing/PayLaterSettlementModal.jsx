import { useState, useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  Clock, CheckCircle2, ChevronRight, Camera, Upload, Trash2, Eye,
  Printer, User, Check, DollarSign, Wallet, FileText, Layers, X,
  Zap, Target, Lock, CheckSquare, Sparkles, Loader2, Banknote, QrCode, FileCheck2, CreditCard
} from 'lucide-react'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import { formatCurrency, formatDateTime } from '../../utils/format'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import {
  settleCustomerPayLaterInvoices,
  extractInvoicePaymentDetails,
  getInvoiceWithItems
} from '../../services/billingService'
import {
  printThermalInvoice,
  printNormalInvoice
} from '../../utils/invoicePDF'

function processImageFile(file) {
  return (async () => {
    if (!file || !file.type.startsWith('image/')) {
      throw new Error('Please select an image')
    }

    const MAX = 900
    let image
    let releaseImage = () => {}

    if (typeof createImageBitmap === 'function') {
      try {
        image = await createImageBitmap(file, {
          resizeWidth: MAX,
          resizeQuality: 'high',
        })
        releaseImage = () => image.close()
      } catch {
        // Fall back to the image element for browsers that cannot decode this format as a bitmap.
      }
    }

    if (!image) {
      image = await new Promise((resolve, reject) => {
        const blobUrl = URL.createObjectURL(file)
        const img = new Image()
        img.onload = () => {
          URL.revokeObjectURL(blobUrl)
          resolve(img)
        }
        img.onerror = (error) => {
          URL.revokeObjectURL(blobUrl)
          reject(error)
        }
        img.src = blobUrl
      })
      releaseImage = () => {
        image.onload = null
        image.onerror = null
        image.src = ''
      }
    }

    const canvas = document.createElement('canvas')
    try {
      const scale = Math.min(1, MAX / Math.max(image.width, image.height))
      const width = Math.max(1, Math.round(image.width * scale))
      const height = Math.max(1, Math.round(image.height * scale))
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Could not create image canvas')
      ctx.drawImage(image, 0, 0, width, height)
      return canvas.toDataURL('image/jpeg', 0.8)
    } finally {
      releaseImage()
      canvas.width = 0
      canvas.height = 0
    }
  })()
}

export function PayLaterSettlementModal({
  isOpen,
  onClose,
  customers = [],
  invoices = [],
  initialCustomer = null,
  initialBill = null,
  salespersonName = 'Staff',
  company: propCompany = null,
  lang: propLang = null,
  onSettled,
  toast,
}) {
  const { profile, company: authCompany } = useAuth()
  const { lang: contextLang } = useLanguage()
  const activeLang = propLang || contextLang || 'en'
  const isTa = activeLang === 'ta'

  const effectiveCompany = propCompany || authCompany || profile?.company
  const effectiveSalesperson = salespersonName || profile?.full_name || 'Staff'

  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [selectedBillAllocations, setSelectedBillAllocations] = useState({}) // { [billId]: amount }

  // Payment Details
  const [paymentMethod, setPaymentMethod] = useState('cash') // 'cash' | 'upi' | 'cheque' | 'card'
  const [proofImage, setProofImage] = useState(null)
  const [chequeNo, setChequeNo] = useState('')
  const [chequeBank, setChequeBank] = useState('')
  const [chequeDate, setChequeDate] = useState(new Date().toISOString().slice(0, 10))
  const [saving, setSaving] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)

  // Completed Receipt View & Print State
  const [completedReceipt, setCompletedReceipt] = useState(null)
  const [previewImage, setPreviewImage] = useState(null)
  const [printingBillKey, setPrintingBillKey] = useState(null)

  const upiFileInputRef = useRef(null)
  const chequeFileInputRef = useRef(null)

  // Initialize customer and bills on open
  useEffect(() => {
    if (!isOpen) {
      setCompletedReceipt(null)
      setPrintingBillKey(null)
      return
    }
    const toDecimal = (val) => Math.round((Number(val) || 0) * 100) / 100

    if (initialBill) {
      setSelectedCustomerId(initialBill.customer_id || initialBill.customer_name || '')
      const details = extractInvoicePaymentDetails(initialBill)
      const grandTotal = toDecimal(initialBill.grand_total)
      const curDue = Math.max(0, toDecimal(details.due_amount !== undefined ? details.due_amount : (grandTotal - (details.paid_amount || 0))))
      setSelectedBillAllocations({ [initialBill.id]: String(curDue) })
    } else if (initialCustomer) {
      setSelectedCustomerId(initialCustomer.id || initialCustomer.name || '')
      setSelectedBillAllocations({})
    } else {
      setSelectedCustomerId('')
      setSelectedBillAllocations({})
    }
  }, [isOpen, initialCustomer, initialBill])

  // Filter bills for selected customer that have pending due
  const customerBills = useMemo(() => {
    if (!selectedCustomerId) return []
    const toDecimal = (val) => Math.round((Number(val) || 0) * 100) / 100
    const list = invoices.filter(b => {
      const isMatch = (b.customer_id && b.customer_id === selectedCustomerId) ||
        (b.customer_name && b.customer_name.toLowerCase() === selectedCustomerId.toLowerCase())
      if (!isMatch) return false
      const isPayLater = b.payment_method === 'pay_later' || b.payment_method === 'credit'
      if (!isPayLater) return false
      const details = extractInvoicePaymentDetails(b)
      const curDue = toDecimal(details.due_amount !== undefined ? details.due_amount : (Number(b.grand_total || 0) - (details.paid_amount || 0)))
      return curDue > 0
    })

    return list.sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
  }, [invoices, selectedCustomerId])

  const totalOutstandingDue = useMemo(() => {
    const toDecimal = (val) => Math.round((Number(val) || 0) * 100) / 100
    return toDecimal(customerBills.reduce((sum, b) => {
      const details = extractInvoicePaymentDetails(b)
      const curDue = Math.max(0, toDecimal(details.due_amount !== undefined ? details.due_amount : (Number(b.grand_total || 0) - (details.paid_amount || 0))))
      return sum + curDue
    }, 0))
  }, [customerBills])

  // Selective calculation preview
  const selectiveSettlement = useMemo(() => {
    const toDecimal = (val) => Math.round((Number(val) || 0) * 100) / 100
    return customerBills.map(bill => {
      const details = extractInvoicePaymentDetails(bill)
      const grandTotal = toDecimal(bill.grand_total)
      const currentPaid = toDecimal(details.paid_amount)
      const currentDue = Math.max(0, toDecimal(details.due_amount !== undefined ? details.due_amount : (grandTotal - currentPaid)))
      const isSelected = selectedBillAllocations[bill.id] !== undefined
      const allocatedStr = selectedBillAllocations[bill.id] || '0'
      const amountPaying = isSelected ? Math.min(currentDue, Math.max(0, toDecimal(allocatedStr))) : 0
      const newPaid = toDecimal(currentPaid + amountPaying)
      const newDue = Math.max(0, toDecimal(grandTotal - newPaid))
      const newStatus = newDue === 0 ? 'paid' : (newPaid > 0 ? 'partially_paid' : 'unpaid')

      return {
        ...bill,
        grandTotal,
        previousPaid: currentPaid,
        currentDue,
        isSelected,
        amountPaying,
        newPaid,
        newDue,
        newStatus,
      }
    })
  }, [customerBills, selectedBillAllocations])

  const effectiveAllocatedTotal = useMemo(() => {
    const toDecimal = (val) => Math.round((Number(val) || 0) * 100) / 100
    return toDecimal(selectiveSettlement.reduce((sum, item) => sum + (item.isSelected ? item.amountPaying : 0), 0))
  }, [selectiveSettlement])

  const handleToggleSelectBill = (bill) => {
    const toDecimal = (val) => Math.round((Number(val) || 0) * 100) / 100
    setSelectedBillAllocations(prev => {
      const copy = { ...prev }
      if (copy[bill.id] !== undefined) {
        delete copy[bill.id]
      } else {
        const details = extractInvoicePaymentDetails(bill)
        const grandTotal = toDecimal(bill.grand_total)
        const curDue = Math.max(0, toDecimal(details.due_amount !== undefined ? details.due_amount : (grandTotal - (details.paid_amount || 0))))
        copy[bill.id] = String(curDue)
      }
      return copy
    })
  }

  const handleSelectAllBills = () => {
    const toDecimal = (val) => Math.round((Number(val) || 0) * 100) / 100
    const all = {}
    customerBills.forEach(b => {
      const details = extractInvoicePaymentDetails(b)
      const grandTotal = toDecimal(b.grand_total)
      const curDue = Math.max(0, toDecimal(details.due_amount !== undefined ? details.due_amount : (grandTotal - (details.paid_amount || 0))))
      all[b.id] = String(curDue)
    })
    setSelectedBillAllocations(all)
  }

  const handleBillAmountChange = (billId, maxDue, val) => {
    if (val !== '' && !/^\d*\.?\d*$/.test(val)) return
    const num = Number(val) || 0
    if (num > maxDue) {
      val = String(maxDue)
    }
    setSelectedBillAllocations(prev => ({
      ...prev,
      [billId]: val
    }))
  }

  const handleImageFileSelect = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const dataUrl = await processImageFile(file)
      setProofImage(dataUrl)
      if (toast) toast.success(isTa ? 'ரசீது படம் இணைக்கப்பட்டது' : 'Proof attached successfully')
    } catch (err) {
      if (toast) toast.error(isTa ? 'படத்தை ஏற்றுவதில் பிழை ஏற்பட்டது' : 'Failed to attach image')
    }
  }

  const handleSubmitSettlement = async (e) => {
    e.preventDefault()
    if (effectiveAllocatedTotal <= 0) {
      if (toast) toast.error(isTa ? 'செலுத்த வேண்டிய தொகையை உள்ளிடவும்' : 'Please enter payment amount')
      return
    }

    if (paymentMethod === 'cheque' && !chequeNo.trim()) {
      if (toast) toast.error(isTa ? 'காசோலை எண்ணை உள்ளிடவும்' : 'Please enter cheque number')
      return
    }

    const custObj = customers.find(c => c.id === selectedCustomerId || c.name === selectedCustomerId)
    const customerDisplayName = custObj?.name || selectedCustomerId || 'Customer'

    const targets = selectiveSettlement
      .filter(s => s.isSelected && s.amountPaying > 0)
      .map(s => ({
        invoiceId: s.id,
        invoice_number: s.invoice_number,
        grandTotal: s.grandTotal,
        previousPaid: s.previousPaid,
        amountPaying: s.amountPaying,
        newPaid: s.newPaid,
        newDue: s.newDue,
        newStatus: s.newStatus,
      }))

    if (targets.length === 0) {
      if (toast) toast.error(isTa ? 'பில்களுக்கு தொகை ஒதுக்கப்படவில்லை' : 'No amounts allocated to bills')
      return
    }

    setSaving(true)
    try {
      const receipt = await settleCustomerPayLaterInvoices({
        customerId: selectedCustomerId,
        customerName: customerDisplayName,
        settlements: targets,
        totalCollected: effectiveAllocatedTotal,
        paymentMethod,
        proofUrl: proofImage,
        chequeNumber: chequeNo.trim(),
        chequeBank: chequeBank.trim(),
        chequeDate,
        salespersonName: effectiveSalesperson,
      })

      if (toast) {
        toast.success(
          isTa
            ? `நிலுவை வெற்றிகரமாக வசூலிக்கப்பட்டது! ரசீது: ${receipt.receipt_number}`
            : `Dues settled successfully! Receipt: ${receipt.receipt_number}`
        )
      }

      setCompletedReceipt(receipt)
      if (onSettled) onSettled(receipt)
    } catch (err) {
      console.error('Failed to settle pay later invoices:', err)
      if (toast) toast.error(isTa ? 'நிலுவை வசூலிப்பதில் பிழை ஏற்பட்டது' : 'Failed to settle dues')
    } finally {
      setSaving(false)
    }
  }

  // Print CLOSED Bill directly (Thermal or Normal) - ONLY if newDue === 0
  const handlePrintClosedBill = async (item, printType = 'thermal') => {
    if (item.newDue > 0) {
      if (toast) toast.error(isTa ? 'இந்த பில் முழுமையாக அடைக்கப்படவில்லை' : 'This bill is not closed yet')
      return
    }

    const key = `${item.invoiceId || item.invoice_number}-${printType}`
    setPrintingBillKey(key)

    try {
      let full = null
      try {
        if (item.invoiceId) {
          full = await getInvoiceWithItems(item.invoiceId)
        }
      } catch (err) {
        console.warn('Could not fetch full invoice with items:', err)
      }

      const inv = full || invoices.find(b => b.id === item.invoiceId || b.invoice_number === item.invoice_number) || item

      const settledInvoice = {
        ...inv,
        invoice_number: item.invoice_number || inv.invoice_number,
        customer_name: completedReceipt?.customer_name || inv.customer_name,
        customer_phone: inv.customer_phone || '',
        customer_address: inv.customer_address || '',
        payment_status: 'paid',
        payment_method: 'pay_later',
        due_amount: 0,
        paid_amount: Number(item.grandTotal) || Number(inv.grand_total) || 0,
        grand_total: Number(item.grandTotal) || Number(inv.grand_total) || 0,
        salesperson_name: inv.salesperson_name || completedReceipt?.salesperson_name || effectiveSalesperson,
        notes: (inv.notes || '') + `\n[SETTLED_IN_FULL:REC-${completedReceipt?.receipt_number || ''}]`
      }

      if (printType === 'thermal') {
        await printThermalInvoice(settledInvoice, effectiveCompany, effectiveSalesperson)
      } else {
        printNormalInvoice(settledInvoice, effectiveCompany, effectiveSalesperson)
      }

      if (toast) {
        toast.success(
          isTa
            ? `அடைக்கப்பட்ட பில் #${item.invoice_number} அச்சிடப்படுகிறது!`
            : `Printing closed invoice #${item.invoice_number}!`
        )
      }
    } catch (e) {
      console.error('Print closed bill failed:', e)
      if (toast) toast.error(isTa ? 'பில் அச்சிடுவதில் பிழை ஏற்பட்டது' : 'Failed to print bill')
    } finally {
      setPrintingBillKey(null)
    }
  }

  // Print Collection Voucher (Direct In-Page Print - never opens a new tab or window)
  const handlePrintSettlementVoucher = () => {
    if (!completedReceipt) return
    const compName = effectiveCompany?.name || 'NS PERGGAIYAM STORES'
    const compPhone = effectiveCompany?.phone || ''

    const voucherHtml = `
      <style id="settlement-voucher-print-css">
        @page { size: 80mm auto; margin: 4mm; }
        @media print {
          body > *:not(#settlement-voucher-print-area) { display: none !important; }
          #settlement-voucher-print-area {
            display: block !important;
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 80mm !important;
            margin: 0 auto !important;
            padding: 4mm !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
        body { font-family: monospace, sans-serif; font-size: 12px; margin: 0; padding: 4px; color: #000; }
        .center { text-align: center; }
        .bold { font-weight: bold; }
        .title { font-size: 15px; font-weight: 900; margin-bottom: 2px; text-transform: uppercase; }
        .line { border-top: 1px dashed #000; margin: 6px 0; }
        .row { display: flex; justify-content: space-between; margin: 3px 0; }
        .highlight { font-size: 14px; font-weight: 900; }
      </style>
      <div style="width: 76mm; margin: 0 auto;">
        <div class="center">
          <div class="title">${compName}</div>
          ${compPhone ? `<div>Ph: ${compPhone}</div>` : ''}
          <div class="bold" style="margin-top: 4px;">=== CREDIT SETTLEMENT ===</div>
        </div>
        <div class="line"></div>
        <div class="row"><span>Receipt:</span><span class="bold">${completedReceipt.receipt_number}</span></div>
        <div class="row"><span>Date:</span><span>${formatDateTime(completedReceipt.date)}</span></div>
        <div class="row"><span>Customer:</span><span class="bold">${completedReceipt.customer_name}</span></div>
        <div class="row"><span>Mode:</span><span class="bold" style="text-transform: uppercase;">${completedReceipt.payment_method}</span></div>
        <div class="line"></div>
        ${completedReceipt.settled_bills.map(b => `
          <div class="row">
            <span>${b.invoice_number}</span>
            <span class="bold">+₹${Number(b.amountPaying || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</span>
          </div>
          <div class="row" style="font-size: 10px; color: #555;">
            <span>Total: ₹${Number(b.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</span>
            <span>${b.newDue === 0 ? '[CLOSED]' : `[Bal: ₹${Number(b.newDue || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}]`}</span>
          </div>
        `).join('')}
        <div class="line"></div>
        <div class="row highlight">
          <span>TOTAL PAID:</span>
          <span>₹${Number(completedReceipt.total_collected || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</span>
        </div>
        <div class="line"></div>
        <div class="center" style="font-size: 10px; margin-top: 6px;">Thank you!</div>
      </div>
    `

    const printContainerId = 'settlement-voucher-print-area'
    let pContainer = document.getElementById(printContainerId)
    if (pContainer) pContainer.remove()

    pContainer = document.createElement('div')
    pContainer.id = printContainerId
    pContainer.innerHTML = voucherHtml
    document.body.appendChild(pContainer)

    const cleanup = () => {
      try {
        if (pContainer && pContainer.parentNode) pContainer.parentNode.removeChild(pContainer)
      } catch (e) {}
    }

    window.addEventListener('afterprint', cleanup, { once: true })
    setTimeout(() => {
      try {
        window.print()
      } catch (e) {
        cleanup()
      }
      setTimeout(cleanup, 2000)
    }, 150)
  }

  if (!isOpen) return null

  // ==========================================
  // SUPER SIMPLE COMPLETED SCREEN
  // ==========================================
  if (completedReceipt) {
    return (
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={isTa ? 'நிலுவை வசூல் முடிந்தது' : 'Settlement Completed'}
        size="md"
      >
        <div className="space-y-4">
          {/* Success Banner */}
          <div className="p-4 bg-emerald-50 border-2 border-emerald-400 rounded-2xl text-center space-y-1">
            <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <Check className="w-6 h-6 stroke-[3]" />
            </div>
            <h3 className="text-base font-black text-gray-900">
              {isTa ? 'பணம் வெற்றிகரமாக பெறப்பட்டது!' : 'Payment Received Successfully!'}
            </h3>
            <p className="text-xl font-black text-emerald-700 font-mono">
              ₹{Number(completedReceipt.total_collected || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
            </p>
            <p className="text-[11px] text-gray-500 font-mono">
              {completedReceipt.customer_name} • {completedReceipt.receipt_number}
            </p>
          </div>

          {/* Settled Bills Breakdown - Simple Cards */}
          <div className="space-y-2">
            <label className="text-xs font-black text-gray-700 uppercase tracking-wider block">
              {isTa ? 'அடைக்கப்பட்ட பில்கள் (Bills Status):' : 'Bills Settlement Breakdown:'}
            </label>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {completedReceipt.settled_bills.map((item, idx) => {
                const isClosed = item.newDue === 0
                const isPrintingThermal = printingBillKey === `${item.invoiceId || item.invoice_number}-thermal`

                return (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border-2 flex items-center justify-between gap-2 ${
                      isClosed ? 'bg-emerald-50/50 border-emerald-300' : 'bg-amber-50/50 border-amber-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-xs text-[#D31018]">{item.invoice_number}</span>
                        {isClosed ? (
                          <span className="text-[10px] font-black px-2 py-0.2 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>{isTa ? 'முடிந்தது (Closed)' : 'CLOSED'}</span>
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                            {isTa ? `மீதி: ₹${Number(item.newDue || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}` : `Bal: ₹${Number(item.newDue || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-gray-500 mt-0.5">
                        {isTa ? 'பெற்ற தொகை:' : 'Paid:'} <b>+₹{Number(item.amountPaying || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</b> {isTa ? `(பில் மொத்தம்: ₹${Number(item.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })})` : `(Total: ₹${Number(item.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })})`}
                      </p>
                    </div>

                    {/* ONLY Closed bills get Print Button */}
                    <div>
                      {isClosed ? (
                        <button
                          type="button"
                          onClick={() => handlePrintClosedBill(item, 'thermal')}
                          disabled={isPrintingThermal}
                          className="py-1.5 px-3 bg-[#D31018] hover:bg-red-700 active:scale-[0.98] text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs cursor-pointer transition-all disabled:opacity-50"
                        >
                          {isPrintingThermal ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Printer className="w-3.5 h-3.5 text-amber-300" />
                          )}
                          <span>{isTa ? 'பில் பிரிண்ட்' : 'Print Bill'}</span>
                        </button>
                      ) : (
                        <span className="text-[10px] text-amber-800 bg-amber-100/80 px-2 py-1 rounded-lg font-bold flex items-center gap-1">
                          <Lock className="w-3 h-3 text-amber-700" />
                          <span>{isTa ? 'பிரிண்ட் லாக்' : 'Print Locked'}</span>
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={handlePrintSettlementVoucher}
              className="flex-1 py-2.5 px-3 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-gray-600" />
              <span>{isTa ? 'வசூல் ரசீது' : 'Settlement Receipt'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-3 bg-[#0B3B82] hover:bg-[#072B63] text-white rounded-xl text-xs font-black cursor-pointer shadow-xs"
            >
              {isTa ? 'முடிந்தது' : 'Done'}
            </button>
          </div>
        </div>
      </Modal>
    )
  }

  // ==========================================
  // SUPER SIMPLE USER-FRIENDLY SETTLEMENT FORM
  // ==========================================
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isTa ? 'கடன் (Credit) நிலுவை வசூல்' : 'Credit Settlement'}
      size="md"
    >
      <form onSubmit={handleSubmitSettlement} className="space-y-3.5">
        {/* 1. Customer Selection Bar & Total Due */}
        <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-2xl flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <label className="block text-[10px] font-black text-[#0B3B82] uppercase mb-0.5">
              {isTa ? 'வாடிக்கையாளர்' : 'Customer'}
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => {
                setSelectedCustomerId(e.target.value)
                setBulkAmount('')
                setSelectedBillAllocations({})
              }}
              className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl border border-blue-300 bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B82] cursor-pointer"
              required
            >
              <option value="">{isTa ? '-- வாடிக்கையாளரைத் தேர்வு செய்க --' : '-- Choose Customer --'}</option>
              {customers.map((c) => (
                <option key={c.id || c.name} value={c.id || c.name}>
                  {c.name} {c.phone ? `(${c.phone})` : ''}
                </option>
              ))}
            </select>
          </div>

          {selectedCustomerId && (
            <div className="bg-white border-2 border-red-200 px-3 py-1.5 rounded-xl text-right shrink-0 shadow-2xs">
              <span className="text-[9px] uppercase font-bold text-gray-500 block">
                {isTa ? 'மொத்த நிலுவை' : 'Total Due'}
              </span>
              <span className="text-base font-black text-[#D31018] font-mono">
                {formatCurrency(totalOutstandingDue, 0)}
              </span>
            </div>
          )}
        </div>

        {selectedCustomerId && customerBills.length === 0 ? (
          <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-1">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <h4 className="text-sm font-black text-gray-900">
              {isTa ? 'கடன் பில்கள் ஏதுமில்லை!' : 'No unpaid Credit bills!'}
            </h4>
            <p className="text-xs text-gray-500">
              {isTa ? 'அனைத்துப் பழைய பில்களும் முழுமையாக அடைக்கப்பட்டுவிட்டன.' : 'All pending bills have been settled.'}
            </p>
          </div>
        ) : selectedCustomerId ? (
          <>
            {/* Specific Bill Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-600 font-bold">
                  {isTa ? 'வசூலிக்க வேண்டிய பில்களைத் தேர்வு செய்க:' : 'Select bills to settle:'}
                </span>
                <button
                  type="button"
                  onClick={handleSelectAllBills}
                  className="text-[11px] font-black text-[#0B3B82] hover:underline cursor-pointer"
                >
                  {isTa ? 'அனைத்து பில்களும் தேர்வு (Select All)' : 'Select All'}
                </button>
              </div>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {selectiveSettlement.map(b => (
                  <div
                    key={b.id}
                    onClick={() => handleToggleSelectBill(b)}
                    className={`p-2.5 rounded-xl border-2 flex items-center justify-between text-xs cursor-pointer transition-all ${
                      b.isSelected
                        ? 'bg-blue-50/60 border-[#0B3B82]'
                        : 'bg-white border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={b.isSelected || false}
                        onChange={() => {}}
                        className="w-4 h-4 rounded text-[#0B3B82] cursor-pointer"
                      />
                      <div>
                        <p className="font-mono font-bold text-gray-900">{b.invoice_number}</p>
                        <p className="text-[10px] text-gray-500">{isTa ? 'நிலுவை:' : 'Due:'} ₹{b.currentDue}</p>
                      </div>
                    </div>

                    {b.isSelected && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5"
                      >
                        <span className="text-[10px] text-gray-500 font-bold">₹</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={selectedBillAllocations[b.id] !== undefined ? selectedBillAllocations[b.id] : ''}
                          onChange={(e) => handleBillAmountChange(b.id, b.currentDue, e.target.value)}
                          placeholder="0.00"
                          className="w-24 px-2 py-1 text-xs font-black rounded-lg border border-[#0B3B82] bg-white text-right"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Payment Method (Simple 4 Buttons) */}
            <div className="space-y-2 pt-1 border-t border-gray-100">
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'cash', icon: Banknote, label: isTa ? 'ரொக்கம்' : 'Cash' },
                  { id: 'upi', icon: QrCode, label: isTa ? 'UPI' : 'UPI' },
                  { id: 'cheque', icon: FileCheck2, label: isTa ? 'காசோலை' : 'Cheque' },
                  { id: 'card', icon: CreditCard, label: isTa ? 'கார்டு' : 'Card' },
                ].map(m => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`py-2 px-1 rounded-xl text-xs font-black border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      paymentMethod === m.id
                        ? 'border-[#0B3B82] bg-[#0B3B82] text-white shadow-2xs'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    <m.icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>

              {/* Hidden file inputs */}
              <input
                ref={upiFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageFileSelect}
                className="hidden"
              />
              <input
                ref={chequeFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageFileSelect}
                className="hidden"
              />

              {/* UPI Proof Upload */}
              {paymentMethod === 'upi' && (
                <div className="p-2.5 bg-amber-50/80 border border-amber-300 rounded-xl flex items-center justify-between">
                  {proofImage ? (
                    <div className="flex items-center gap-2">
                      <img
                        src={proofImage}
                        alt="Proof"
                        className="w-9 h-9 object-cover rounded-lg border border-amber-300 cursor-pointer"
                        onClick={() => setPreviewImage(proofImage)}
                      />
                      <span className="text-xs font-black text-emerald-800 flex items-center gap-1">
                        <Check className="w-3.5 h-3.5 stroke-[3] text-emerald-600" />
                        <span>{isTa ? 'UPI படம் இணைக்கப்பட்டது' : 'UPI Proof Attached'}</span>
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-amber-950 font-bold">
                      {isTa ? 'வாடிக்கையாளர் UPI ரசீது படம்:' : 'Customer UPI Proof:'}
                    </span>
                  )}

                  <div>
                    {proofImage ? (
                      <button
                        type="button"
                        onClick={() => setProofImage(null)}
                        className="p-1 text-red-500 hover:bg-red-50 rounded-lg text-xs font-bold cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setCameraOpen(true)}
                          className="py-1 px-2.5 bg-white border border-[#0B3B82] text-[#0B3B82] rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer hover:bg-blue-50"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>{isTa ? 'கேமரா' : 'Camera'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => upiFileInputRef.current?.click()}
                          className="py-1 px-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-gray-50"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{isTa ? 'கேலரி' : 'Gallery'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Cheque Info */}
              {paymentMethod === 'cheque' && (
                <div className="p-2.5 bg-amber-50/80 border border-amber-300 rounded-xl space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={chequeNo}
                      onChange={(e) => setChequeNo(e.target.value.replace(/[^0-9a-zA-Z]/g, ''))}
                      placeholder={isTa ? 'காசோலை எண் *' : 'Cheque No *'}
                      className="px-2.5 py-1 text-xs font-bold rounded-lg border border-gray-300 bg-white"
                      required
                    />
                    <input
                      type="text"
                      value={chequeBank}
                      onChange={(e) => setChequeBank(e.target.value)}
                      placeholder={isTa ? 'வங்கி பெயர்' : 'Bank Name'}
                      className="px-2.5 py-1 text-xs font-bold rounded-lg border border-gray-300 bg-white"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-600 font-bold">
                      {isTa ? 'காசோலை புகைப்படம்:' : 'Cheque Photo:'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCameraOpen(true)}
                        className="py-1 px-2.5 bg-white border border-[#0B3B82] text-[#0B3B82] rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{isTa ? 'கேமரா' : 'Camera'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => chequeFileInputRef.current?.click()}
                        className="py-1 px-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{isTa ? 'கேலரி' : 'Gallery'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 5. Big Simple Confirm Button */}
            <div className="pt-2 border-t border-gray-100">
              <button
                type="submit"
                disabled={saving || effectiveAllocatedTotal <= 0}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-sm rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isTa ? 'வசூலிக்கப்படுகிறது...' : 'Processing...'}</span>
                  </>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-emerald-100" />
                    <span>
                      {isTa ? `வசூல் செய் • ₹${Number(effectiveAllocatedTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}` : `Collect Due • ₹${Number(effectiveAllocatedTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`}
                    </span>
                  </span>
                )}
              </button>
            </div>
          </>
        ) : null}
      </form>

      {/* Proof Preview Modal */}
      {previewImage && (
        <Modal
          isOpen={true}
          onClose={() => setPreviewImage(null)}
          title={isTa ? 'ரசீது படம்' : 'Payment Proof'}
          size="sm"
        >
          <div className="space-y-3 text-center">
            <img src={previewImage} alt="Proof" className="max-h-60 mx-auto rounded-xl shadow-md" />
            <Button type="button" variant="secondary" onClick={() => setPreviewImage(null)}>
              {isTa ? 'மூடுக' : 'Close'}
            </Button>
          </div>
        </Modal>
      )}
      <PayLaterCameraModal
        isOpen={cameraOpen}
        title={paymentMethod === 'cheque'
          ? (isTa ? 'காசோலை புகைப்படம்' : 'Cheque Photo')
          : (isTa ? 'UPI ரசீது புகைப்படம்' : 'UPI Proof Photo')}
        lang={activeLang}
        onClose={() => setCameraOpen(false)}
        onCapture={(dataUrl) => {
          setProofImage(dataUrl)
          setCameraOpen(false)
          if (toast) toast.success(isTa ? 'ரசீது படம் இணைக்கப்பட்டது' : 'Proof attached successfully')
        }}
        onFallbackUpload={() => {
          setCameraOpen(false)
          const inputRef = paymentMethod === 'cheque' ? chequeFileInputRef : upiFileInputRef
          inputRef.current?.click()
        }}
      />
    </Modal>
  )
}

function PayLaterCameraModal({ isOpen, title, lang, onClose, onCapture, onFallbackUpload }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [error, setError] = useState('')
  const [cameraReady, setCameraReady] = useState(false)

  useEffect(() => {
    if (!isOpen) return undefined

    let cancelled = false
    setError('')
    setCameraReady(false)
    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera access requires a secure connection')
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 960 },
            height: { ideal: 720 },
          },
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach(track => track.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) videoRef.current.srcObject = stream
      } catch (cameraError) {
        console.error('Pay Later camera access failed:', cameraError)
        if (!cancelled) {
          setError(lang === 'ta'
            ? 'இந்த தளத்தில் நேரடி கேமராவைப் பயன்படுத்த HTTPS இணைப்பு தேவை. கேலரியில் இருந்து படத்தைத் தேர்வு செய்யவும்.'
            : 'Live camera needs a secure HTTPS connection. Select a photo from your gallery instead.')
        }
      }
    }

    startCamera()
    return () => {
      cancelled = true
      streamRef.current?.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
  }, [isOpen, lang])

  const handleCapture = () => {
    const video = videoRef.current
    if (!video?.videoWidth || !video.videoHeight) return

    const canvas = document.createElement('canvas')
    try {
      const max = 900
      const scale = Math.min(1, max / Math.max(video.videoWidth, video.videoHeight))
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Could not create camera canvas')
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      onCapture(canvas.toDataURL('image/jpeg', 0.8))
    } catch (captureError) {
      console.error('Pay Later camera capture failed:', captureError)
      setError(lang === 'ta'
        ? 'படத்தை எடுக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
        : 'Could not capture photo. Please try again.')
    } finally {
      canvas.width = 0
      canvas.height = 0
    }
  }

  if (!isOpen) return null

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4">
      <button
        type="button"
        aria-label={lang === 'ta' ? 'கேமராவை மூடு' : 'Close camera'}
        className="absolute inset-0 bg-black/70"
        onClick={onClose}
      />
      <div role="dialog" aria-modal="true" className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="truncate text-base font-bold text-navy-900">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-gray-500 hover:bg-gray-100">
            {lang === 'ta' ? 'மூடு' : 'Close'}
          </button>
        </div>
        {error ? (
          <div className="space-y-3 text-center">
            <p className="text-sm text-amber-900">{error}</p>
            <Button type="button" onClick={onFallbackUpload}>
              {lang === 'ta' ? 'கேலரியில் இருந்து தேர்வு' : 'Choose from gallery'}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={() => setCameraReady(true)}
              className="w-full max-h-[60vh] rounded-xl bg-black object-cover"
            />
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                {lang === 'ta' ? 'ரத்து' : 'Cancel'}
              </Button>
              <Button type="button" onClick={handleCapture} disabled={!cameraReady}>
                {lang === 'ta' ? 'படம் எடு' : 'Capture Photo'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
