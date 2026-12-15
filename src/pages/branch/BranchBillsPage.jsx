import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Receipt, Search, Eye, Download, FileText, Printer,
  IndianRupee, Calendar, User, GitBranch, Filter, X, ChevronDown, Camera, FileCheck2,
  DollarSign, Wallet, CheckCircle2, Clock, QrCode, AlertTriangle, Sparkles, Truck, Loader2
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { useCompany } from '../../context/CompanyContext'
import { getInvoices, getInvoiceWithItems, setInvoiceA4Verified } from '../../services/billingService'
import { getBranchSalespersons } from '../../services/authService'
import { getCustomers } from '../../services/customerService'
import { PayLaterSettlementModal } from '../../components/billing/PayLaterSettlementModal'
import { A4InvoicePreview } from '../../components/billing/A4InvoicePreview'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Badge } from '../../components/common/Badge'
import { Modal } from '../../components/common/Modal'
import { Select } from '../../components/common/Form'
import { EmptyState } from '../../components/common/EmptyState'
import { InlineLoader } from '../../components/common/Spinner'
import { useToast } from '../../components/common/Toast'
import { formatCurrency, formatDateTime, getPaymentMethodLabel } from '../../utils/format'
import {
  downloadInvoicePDF,
  downloadThermalInvoiceImage,
  printThermalInvoice,
  printNormalInvoice,
  getStandardInvoiceBodyHTML,
  INVOICE_ENTITIES,
  detectInvoiceEntity,
  formatInvoiceNumberForEntity
} from '../../utils/invoicePDF'
import nsLogoDefault from '../../assets/ns-logo.png'

export function BranchBillsPage() {
  const { branchId, branchName, branchCode, profile } = useAuth()
  const { company } = useCompany()
  const { t, lang } = useLanguage()
  const toast = useToast()

  const currentBranchId = branchId || profile?.branch_id || (branchCode === 'CBE' || profile?.branch_code === 'CBE' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' : 'c9568dd2-9810-4b09-9917-438f6413d315')
  const displayBranch = (branchName && branchName !== 'Branch' && branchName !== 'Branch branch')
    ? branchName
    : (profile?.branch_name && profile.branch_name !== 'Branch' && profile.branch_name !== 'Branch branch'
        ? profile.branch_name
        : (currentBranchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'Coimbatore' : 'Madurai'))
  const displayCode = (branchCode && branchCode !== 'Branch')
    ? branchCode
    : (profile?.branch_code || (displayBranch === 'Coimbatore' ? 'CBE' : 'MDU'))

  const [bills, setBills] = useState([])
  const [salespersons, setSalespersons] = useState([])
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [salespersonFilter, setSalespersonFilter] = useState('')
  const [paymentFilter, setPaymentFilter] = useState('')
  const [a4StatusFilter, setA4StatusFilter] = useState('all') // 'all' | 'pending' | 'verified'
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showDateFilter, setShowDateFilter] = useState(false)
  const [viewing, setViewing] = useState(null)
  const [viewTab, setViewTab] = useState('a4') // default to 'a4' for Branch Admin!
  const [previewProof, setPreviewProof] = useState(null)
  const [actionLoading, setActionLoading] = useState(null)

  // Customizable Print & Transport Metadata (Before Print)
  const [printMeta, setPrintMeta] = useState({
    entityType: 'ns',
    invoiceNumber: '',
    copyType: 'ORIGINAL FOR RECIPIENT',
    dispatchedThrough: 'BIKE',
    destination: '',
    dispatchDocNo: '',
    deliveryNote: '',
    deliveryNoteDate: '',
    buyersOrderNo: '',
    buyersOrderDate: '',
    otherReferences: '',
    termsOfDelivery: 'Immediate Counter Delivery',
    consigneeSameAsBuyer: true,
    consigneeName: '',
    consigneeAddress: '',
    consigneeState: 'Tamil Nadu',
    consigneeGstin: '',
  })
  const [showTransportEditor, setShowTransportEditor] = useState(true)

  const getInitialPrintMeta = (bill) => {
    const detected = detectInvoiceEntity(bill)
    const formattedInvNo = formatInvoiceNumberForEntity(bill.invoice_number, detected)

    try {
      const saved = localStorage.getItem(`ns_print_meta_${bill.id}`)
      if (saved) {
        const parsed = JSON.parse(saved)
        return {
          entityType: detected,
          invoiceNumber: formattedInvNo,
          ...parsed,
        }
      }
    } catch (e) {}

    const dest = bill.customer_address
      ? (bill.customer_address.split(',').pop().trim() || bill.branch_name || 'COIMBATORE')
      : (bill.branch_name || 'COIMBATORE')

    return {
      entityType: detected,
      invoiceNumber: formattedInvNo,
      copyType: 'ORIGINAL FOR RECIPIENT',
      dispatchedThrough: 'BIKE',
      destination: dest.toUpperCase(),
      dispatchDocNo: '',
      deliveryNote: '',
      deliveryNoteDate: '',
      buyersOrderNo: '',
      buyersOrderDate: '',
      otherReferences: '',
      termsOfDelivery: 'Immediate Counter Delivery',
      consigneeSameAsBuyer: true,
      consigneeName: bill.customer_name || 'Walk-in Customer',
      consigneeAddress: bill.customer_address || (bill.branch_name ? `${bill.branch_name}, Tamil Nadu` : 'Tamil Nadu'),
      consigneeState: 'Tamil Nadu',
      consigneeGstin: bill.customer_gst || '',
    }
  }

  // Pay Later Settlement State
  const [showSettlementModal, setShowSettlementModal] = useState(false)
  const [settlementInitialCustomer, setSettlementInitialCustomer] = useState(null)
  const [settlementInitialBill, setSettlementInitialBill] = useState(null)

  const formatLocalYMD = (d = new Date()) => {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  const setDatePreset = (preset) => {
    const now = new Date()
    if (preset === 'today') {
      const today = formatLocalYMD(now)
      setDateFrom(today)
      setDateTo(today)
    } else if (preset === 'yesterday') {
      const y = new Date()
      y.setDate(y.getDate() - 1)
      const yest = formatLocalYMD(y)
      setDateFrom(yest)
      setDateTo(yest)
    } else if (preset === 'month') {
      const first = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
      const today = formatLocalYMD(now)
      setDateFrom(first)
      setDateTo(today)
    } else if (preset === 'all') {
      setDateFrom('')
      setDateTo('')
    }
  }

  const getDateLabel = () => {
    if (!dateFrom && !dateTo) {
      return lang === 'ta' ? 'அனைத்து தேதிகள்' : 'All Dates'
    }
    if (dateFrom && dateTo) {
      if (dateFrom === dateTo) return dateFrom
      return `${dateFrom} ~ ${dateTo}`
    }
    if (dateFrom) return `From ${dateFrom}`
    if (dateTo) return `Up to ${dateTo}`
    return lang === 'ta' ? 'தேதி வரம்பு' : 'Date Range'
  }

  useEffect(() => {
    async function initBranchData() {
      try {
        const [spList, custList] = await Promise.all([
          getBranchSalespersons(currentBranchId),
          getCustomers(company?.id || null, '', currentBranchId)
        ])
        setSalespersons(spList || [])
        setCustomers(custList || [])
      } catch (e) {
        //
      }
    }
    initBranchData()
  }, [currentBranchId, company?.id])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const filters = { branchId: currentBranchId }
      if (search) filters.search = search.trim()
      if (salespersonFilter) filters.salespersonName = salespersonFilter
      if (paymentFilter) filters.paymentMethod = paymentFilter
      if (dateFrom) filters.startDate = new Date(dateFrom + 'T00:00:00').toISOString()
      if (dateTo) filters.endDate = new Date(dateTo + 'T23:59:59.999').toISOString()

      const data = await getInvoices(filters)
      setBills(data || [])
    } catch (err) {
      console.error('Failed to load branch invoices:', err)
      toast.error(lang === 'ta' ? 'பில்களை ஏற்றுவதில் பிழை' : 'Failed to load branch invoices')
    } finally {
      setLoading(false)
    }
  }, [currentBranchId, search, salespersonFilter, paymentFilter, dateFrom, dateTo, lang])

  useEffect(() => {
    const handleSettled = () => {
      loadData()
    }
    const handleA4Verified = (e) => {
      if (e?.detail?.invoiceId) {
        setBills(prev => prev.map(b => b.id === e.detail.invoiceId ? { ...b, a4_verified: e.detail.isVerified } : b))
        if (viewing?.id === e.detail.invoiceId) {
          setViewing(prev => ({ ...prev, a4_verified: e.detail.isVerified }))
        }
      }
    }
    window.addEventListener('ns_paylater_settled', handleSettled)
    window.addEventListener('ns_local_invoice_created', handleSettled)
    window.addEventListener('ns_invoice_a4_verified', handleA4Verified)
    return () => {
      window.removeEventListener('ns_paylater_settled', handleSettled)
      window.removeEventListener('ns_local_invoice_created', handleSettled)
      window.removeEventListener('ns_invoice_a4_verified', handleA4Verified)
    }
  }, [loadData, viewing?.id])

  useEffect(() => {
    const timer = setTimeout(loadData, 250)
    return () => clearTimeout(timer)
  }, [loadData])

  const openSettlementForBill = (bill) => {
    setSettlementInitialCustomer(null)
    setSettlementInitialBill(bill)
    setShowSettlementModal(true)
  }

  const openSettlementGeneral = () => {
    setSettlementInitialBill(null)
    setSettlementInitialCustomer(null)
    setShowSettlementModal(true)
  }

  // Extract unique salesperson names from loaded bills as fallback
  const uniqueSalespersonNames = Array.from(
    new Set([
      ...salespersons.map(s => s.full_name).filter(Boolean),
      ...bills.map(b => b.salesperson_name).filter(Boolean)
    ])
  )

  // Count A4 print pending vs verified
  const pendingA4Count = useMemo(() => bills.filter(b => !b.a4_verified).length, [bills])
  const verifiedA4Count = useMemo(() => bills.filter(b => b.a4_verified).length, [bills])

  // Client-side filtering safeguard: guarantees 100% accurate instant filtering
  const filteredBills = useMemo(() => {
    let list = bills
    if (a4StatusFilter === 'pending') {
      list = list.filter(b => !b.a4_verified)
    } else if (a4StatusFilter === 'verified') {
      list = list.filter(b => b.a4_verified)
    }
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      list = list.filter(b =>
        (b.invoice_number && b.invoice_number.toLowerCase().includes(q)) ||
        (b.customer_name && b.customer_name.toLowerCase().includes(q)) ||
        (b.customer_phone && b.customer_phone.includes(q)) ||
        (b.salesperson_name && b.salesperson_name.toLowerCase().includes(q))
      )
    }
    if (salespersonFilter) {
      list = list.filter(b => (b.salesperson_name || '').toLowerCase() === salespersonFilter.toLowerCase())
    }
    if (paymentFilter) {
      list = list.filter(b => {
        const pm = (b.payment_method || 'cash').toLowerCase()
        const target = paymentFilter.toLowerCase()
        if (target === 'pay_later' || target === 'credit') {
          return pm === 'pay_later' || pm === 'credit'
        }
        if (target === 'neft' || target === 'card') {
          return pm === 'neft' || pm === 'card'
        }
        return pm === target
      })
    }
    if (dateFrom) {
      const fromTime = new Date(dateFrom + 'T00:00:00').getTime()
      list = list.filter(b => new Date(b.created_at).getTime() >= fromTime)
    }
    if (dateTo) {
      const toTime = new Date(dateTo + 'T23:59:59.999').getTime()
      list = list.filter(b => new Date(b.created_at).getTime() <= toTime)
    }
    return list
  }, [bills, a4StatusFilter, search, salespersonFilter, paymentFilter, dateFrom, dateTo])

  // Direct A4 Tax Invoice Print for Branch Admin (Next-day verification & printing)
  const handlePrintA4Invoice = async (bill, customMeta = null) => {
    if (!bill || actionLoading) return
    setActionLoading('a4_print')
    try {
      let fullBill = bill
      if (!bill.items || !bill.items.length) {
        try {
          fullBill = await getInvoiceWithItems(bill.id)
        } catch (e) {
          fullBill = bill
        }
      }

      const metaToUse = customMeta || (viewing?.id === fullBill.id ? printMeta : getInitialPrintMeta(fullBill))

      // Persist chosen print meta for this bill
      try {
        localStorage.setItem(`ns_print_meta_${bill.id}`, JSON.stringify(metaToUse))
      } catch (e) {}

      // Print on office A4 printer with custom transport & copy details
      await printNormalInvoice(fullBill, company, fullBill.salesperson_name || profile?.full_name, metaToUse)

      // Automatically mark as verified upon printing
      if (!bill.a4_verified) {
        await setInvoiceA4Verified(bill.id, true, profile?.full_name || 'Branch Admin', bill.notes)
        setBills(prev => prev.map(item => item.id === bill.id ? {
          ...item,
          a4_verified: true,
          a4_verified_at: new Date().toISOString(),
          a4_verified_by: profile?.full_name || 'Branch Admin'
        } : item))
        if (viewing?.id === bill.id) {
          setViewing(prev => ({
            ...prev,
            a4_verified: true,
            a4_verified_at: new Date().toISOString(),
            a4_verified_by: profile?.full_name || 'Branch Admin'
          }))
        }
        toast.success(lang === 'ta' ? 'Invoice அச்சிடப்பட்டு சரிபார்க்கப்பட்டது!' : 'Invoice printed & verified!')
      }
    } catch (err) {
      console.error('Print invoice error:', err)
      toast.error(lang === 'ta' ? 'Invoice அச்சிடுவதில் பிழை' : 'Failed to print invoice')
    } finally {
      setTimeout(() => setActionLoading(null), 1000)
    }
  }

  // Toggle Invoice Verification status
  const handleToggleA4Verification = async (bill) => {
    try {
      const nextStatus = !bill.a4_verified
      await setInvoiceA4Verified(bill.id, nextStatus, profile?.full_name || 'Branch Admin', bill.notes)
      setBills(prev => prev.map(item => item.id === bill.id ? {
        ...item,
        a4_verified: nextStatus,
        a4_verified_at: nextStatus ? new Date().toISOString() : null,
        a4_verified_by: nextStatus ? (profile?.full_name || 'Branch Admin') : null
      } : item))
      if (viewing?.id === bill.id) {
        setViewing(prev => ({
          ...prev,
          a4_verified: nextStatus,
          a4_verified_at: nextStatus ? new Date().toISOString() : null,
          a4_verified_by: nextStatus ? (profile?.full_name || 'Branch Admin') : null
        }))
      }
      toast.success(nextStatus
        ? (lang === 'ta' ? 'Invoice அச்சிடப்பட்டது என சரிபார்க்கப்பட்டது! விற்பனையாளரிடம் வழங்கலாம்.' : 'Marked as Invoice Verified!')
        : (lang === 'ta' ? 'Invoice சரிபார்ப்பு நீக்கப்பட்டது (Pending)' : 'Marked as Pending Invoice Print'))
    } catch (err) {
      toast.error('Failed to update verification')
    }
  }

  const handleView = async (bill, openTransportEditor = false) => {
    try {
      const full = await getInvoiceWithItems(bill.id)
      setViewing(full)
      setViewTab('a4')
      setPrintMeta(getInitialPrintMeta(full))
      setShowTransportEditor(openTransportEditor)
    } catch (err) {
      toast.error(lang === 'ta' ? 'பில் விவரங்களை ஏற்றுவதில் பிழை' : 'Failed to load bill details')
    }
  }

  const handleDownload = async (bill) => {
    const target = bill || viewing
    if (!target || actionLoading) return
    setActionLoading(`download_${target.id}`)
    try {
      if (viewing?.id === target.id) {
        await downloadInvoicePDF(viewing, company, viewing.salesperson_name, printMeta)
      } else {
        const full = await getInvoiceWithItems(target.id)
        await downloadInvoicePDF(full, company, full?.salesperson_name, getInitialPrintMeta(full))
      }
    } finally {
      setTimeout(() => setActionLoading(null), 600)
    }
  }

  const resetFilters = () => {
    setSearch('')
    setSalespersonFilter('')
    setPaymentFilter('')
    setA4StatusFilter('all')
    setDateFrom('')
    setDateTo('')
  }

  const totalAmount = filteredBills.reduce((sum, b) => sum + Number(b.grand_total || 0), 0)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-100 text-[#0B3B82] text-xs font-bold mb-1">
            <GitBranch className="w-3.5 h-3.5 text-[#D31018]" />
            <span>{displayBranch} {displayCode && `(${displayCode})`}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#0B3B82] tracking-tight">
            {lang === 'ta' ? 'கிளை வாடிக்கையாளர் பில்கள்' : 'Branch Customer Invoices'}
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            {lang === 'ta'
              ? `${displayBranch} கிளையில் உருவான அனைத்து வாடிக்கையாளர் பில்கள்`
              : `All customer counter invoices generated at ${displayBranch} branch`}
          </p>
        </div>

        {/* Unified Top Stats & Action Pill */}
        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto shrink-0">
          <Button
            onClick={openSettlementGeneral}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-1.5 shadow-sm text-xs py-2 px-3 rounded-xl shrink-0"
          >
            <Wallet className="w-4 h-4 text-emerald-200" />
            <span>{lang === 'ta' ? 'கடன் வசூல்' : 'Credit Settlement'}</span>
          </Button>

          <div className="inline-flex items-center bg-white border border-gray-200 p-1 rounded-xl shadow-2xs divide-x divide-gray-100">
            <div className="px-3 py-1 text-right">
              <span className="text-[9px] uppercase font-bold text-gray-400 block leading-tight">{lang === 'ta' ? 'மொத்த வசூல்' : 'Total Billed'}</span>
              <span className="text-sm sm:text-base font-black text-[#0B3B82] whitespace-nowrap">{formatCurrency(totalAmount)}</span>
            </div>
            <div className="px-3 py-1 text-right">
              <span className="text-[9px] uppercase font-bold text-gray-400 block leading-tight">{lang === 'ta' ? 'பில்கள்' : 'Total Bills'}</span>
              <span className="text-sm sm:text-base font-black text-[#D31018] whitespace-nowrap">{filteredBills.length}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Modern 2-Row Filter Bar */}
      <Card className="p-3.5 sm:p-4 bg-white border border-gray-200 shadow-2xs space-y-3">
        {/* Row 1: Full-Width Search Input with Clear Button */}
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'ta' ? 'பில் எண் / வாடிக்கையாளர் பெயர் தேடவும்...' : 'Search invoice no or customer name...'}
            className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm text-gray-900 bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82] transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Row 2: 4-Column Responsive Selectors Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-center">
          {/* Salesperson Filter */}
          <div className="w-full">
            <select
              value={salespersonFilter}
              onChange={(e) => setSalespersonFilter(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82] cursor-pointer"
            >
              <option value="">{lang === 'ta' ? 'அனைத்து விற்பனையாளர்கள்' : 'All Salespersons'}</option>
              {uniqueSalespersonNames.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>

          {/* Payment Method Filter */}
          <div className="w-full">
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82] cursor-pointer"
            >
              <option value="">{lang === 'ta' ? 'அனைத்து பணம் முறைகள்' : 'All Payment Methods'}</option>
              <option value="cash">CASH</option>
              <option value="upi">UPI / QR</option>
              <option value="neft">NEFT</option>
              <option value="cheque">CHEQUE</option>
              <option value="pay_later">{lang === 'ta' ? 'கடன் (CREDIT)' : 'CREDIT'}</option>
            </select>
          </div>

          {/* Date Filter Single Button with Popover */}
          <div className="relative w-full">
            <button
              type="button"
              onClick={() => setShowDateFilter(!showDateFilter)}
              className={`w-full px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-1.5 shadow-2xs transition-all cursor-pointer ${
                dateFrom || dateTo
                  ? 'border-[#0B3B82] bg-blue-50 text-[#0B3B82] ring-2 ring-[#0B3B82]/20'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
              }`}
              title={lang === 'ta' ? 'தேதி வரம்பு வடிகட்டி' : 'Filter by date range'}
            >
              <div className="flex items-center gap-1.5 truncate">
                <Calendar className={`w-4 h-4 shrink-0 ${dateFrom || dateTo ? 'text-[#0B3B82]' : 'text-gray-400'}`} />
                <span className="truncate">{getDateLabel()}</span>
              </div>
              <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${showDateFilter ? 'rotate-180 text-[#0B3B82]' : 'text-gray-400'}`} />
            </button>

            {/* Floating Date Range Popover */}
            {showDateFilter && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setShowDateFilter(false)}
                />
                <div className="absolute right-0 top-full mt-2 z-30 w-72 sm:w-80 bg-white rounded-2xl shadow-xl border border-gray-200 p-4 space-y-3.5 animate-in fade-in zoom-in-95 duration-100">
                  <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                    <span className="font-bold text-xs text-gray-900 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[#0B3B82]" />
                      {lang === 'ta' ? 'தேதி வரம்பு தேர்வு' : 'Filter by Date Range'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowDateFilter(false)}
                      className="p-1 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Quick Preset Chips */}
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">
                      {lang === 'ta' ? 'விரைவு தேர்வுகள்' : 'Quick Presets'}
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDatePreset('today')}
                        className="py-1.5 px-1 text-[11px] font-bold rounded-lg border border-gray-200 hover:border-[#0B3B82] hover:bg-blue-50 text-gray-700 hover:text-[#0B3B82] text-center transition-colors cursor-pointer"
                      >
                        {lang === 'ta' ? 'இன்று' : 'Today'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDatePreset('yesterday')}
                        className="py-1.5 px-1 text-[11px] font-bold rounded-lg border border-gray-200 hover:border-[#0B3B82] hover:bg-blue-50 text-gray-700 hover:text-[#0B3B82] text-center transition-colors cursor-pointer"
                      >
                        {lang === 'ta' ? 'நேற்று' : 'Yesterday'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDatePreset('month')}
                        className="py-1.5 px-1 text-[11px] font-bold rounded-lg border border-gray-200 hover:border-[#0B3B82] hover:bg-blue-50 text-gray-700 hover:text-[#0B3B82] text-center transition-colors cursor-pointer truncate"
                      >
                        {lang === 'ta' ? 'இம்மாதம்' : 'Month'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDatePreset('all')}
                        className="py-1.5 px-1 text-[11px] font-bold rounded-lg border border-gray-200 hover:border-red-500 hover:bg-red-50 text-gray-700 hover:text-red-600 text-center transition-colors cursor-pointer"
                      >
                        {lang === 'ta' ? 'எல்லாம்' : 'All'}
                      </button>
                    </div>
                  </div>

                  {/* Labeled From Date & To Date Inputs */}
                  <div className="space-y-2.5 pt-1">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'தொடக்க தேதி (From Date):' : 'From Date:'}
                      </label>
                      <input
                        type="date"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-gray-200 text-gray-900 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82] cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'முடிவு தேதி (To Date):' : 'To Date:'}
                      </label>
                      <input
                        type="date"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-gray-200 text-gray-900 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Popover Footer */}
                  <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => { setDatePreset('all'); setShowDateFilter(false) }}
                      className="text-xs font-bold text-gray-500 hover:text-red-600 cursor-pointer"
                    >
                      {lang === 'ta' ? 'அழி (Reset)' : 'Reset'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDateFilter(false)}
                      className="px-4 py-1.5 text-xs font-bold bg-[#0B3B82] hover:bg-[#072B63] text-white rounded-xl shadow-xs cursor-pointer transition-colors"
                    >
                      {lang === 'ta' ? 'சரி (Apply)' : 'Apply'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Action Column 4: Reset Button or Counter Label */}
          <div className="w-full">
            {(search || salespersonFilter || paymentFilter || dateFrom || dateTo) ? (
              <button
                type="button"
                onClick={resetFilters}
                className="w-full px-3 py-2.5 text-xs font-bold text-red-600 hover:text-white hover:bg-red-600 border border-red-200 hover:border-red-600 rounded-xl transition-all cursor-pointer shadow-2xs flex items-center justify-center gap-1.5"
                title={lang === 'ta' ? 'வடிகட்டிகளை அழிக்க' : 'Reset filters'}
              >
                <X className="w-3.5 h-3.5" />
                <span>{lang === 'ta' ? 'வடிகட்டிகளை அழி' : 'Clear Filters'}</span>
              </button>
            ) : (
              <div className="w-full px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-100 text-center text-[11px] font-bold text-gray-500">
                <span>{filteredBills.length} {lang === 'ta' ? 'பில்கள் காட்டப்படுகின்றன' : 'invoices displayed'}</span>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Invoice Verification Workflow Bar for Branch Admin */}
      <div className="bg-white border border-gray-200 rounded-2xl p-2.5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* 3-Button Status Switcher */}
          <div className="grid grid-cols-3 sm:flex items-center gap-1.5 p-1 bg-gray-100 rounded-xl w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setA4StatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                a4StatusFilter === 'all'
                  ? 'bg-white text-[#0B3B82] shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>{lang === 'ta' ? 'அனைத்தும்' : 'All Bills'}</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-gray-200 text-gray-700">
                {bills.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setA4StatusFilter('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                a4StatusFilter === 'pending'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-amber-700 hover:bg-amber-100/60'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{lang === 'ta' ? 'Invoice அச்சிட' : 'Pending Print'}</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                a4StatusFilter === 'pending' ? 'bg-amber-600 text-white' : 'bg-amber-200 text-amber-900'
              }`}>
                {pendingA4Count}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setA4StatusFilter('verified')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                a4StatusFilter === 'verified'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-emerald-700 hover:bg-emerald-100/60'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{lang === 'ta' ? 'சரிபார்க்கப்பட்டது' : 'Verified'}</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                a4StatusFilter === 'verified' ? 'bg-emerald-700 text-white' : 'bg-emerald-200 text-emerald-900'
              }`}>
                {verifiedA4Count}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-500 bg-blue-50/60 px-3 py-1.5 rounded-xl border border-blue-100 self-start sm:self-auto">
            <Sparkles className="w-3.5 h-3.5 text-[#0B3B82] shrink-0" />
            <span>
              {lang === 'ta'
                ? 'அட்மின் பணி: Tax Invoice அச்சிட்டு சரிபார்க்கவும்.'
                : 'Admin: Print Tax Invoices, verify & deliver.'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Bills List */}
      {loading ? (
        <InlineLoader message={lang === 'ta' ? 'பில்கள் ஏற்றப்படுகின்றன...' : 'Loading invoices...'} />
      ) : filteredBills.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={Receipt}
            title={lang === 'ta' ? 'பில்கள் எதுவும் இல்லை' : 'No invoices found'}
            message={lang === 'ta' ? 'வடிகட்டிகளை மாற்றவும் அல்லது பில்லிங் கவுண்டரில் புதிய பில் போடவும்.' : 'Try adjusting your search filters or start a new bill.'}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {/* Mobile Card List for Smartphones & Tablets */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredBills.map((b) => (
              <Card key={b.id} className="p-4 border-l-4 border-l-[#D31018] shadow-xs">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <span className="font-black text-sm text-[#D31018] tracking-wide font-mono">
                      {b.invoice_number}
                    </span>
                    <h3 className="font-bold text-gray-900 text-sm mt-0.5">{b.customer_name}</h3>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {/* Invoice Verification Badge */}
                    {b.a4_verified ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>{lang === 'ta' ? 'Invoice சரிபார்க்கப்பட்டது' : 'Invoice Verified'}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                        <Clock className="w-3 h-3 text-amber-600" />
                        <span>{lang === 'ta' ? 'Invoice அச்சிட வேண்டும்' : 'Pending Invoice'}</span>
                      </span>
                    )}

                    {b.payment_method === 'cheque' ? (
                      <div className="flex flex-col items-end">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300">
                          <FileCheck2 className="w-3 h-3 text-amber-800" />
                          <span>CHEQUE {b.cheque_number ? `#${b.cheque_number}` : ''}</span>
                        </span>
                        {b.cheque_bank && (
                          <span className="text-[9px] text-gray-500 font-bold">{b.cheque_bank}</span>
                        )}
                      </div>
                    ) : (b.payment_method === 'pay_later' || b.payment_method === 'credit') ? (
                      <div className="flex flex-col items-end">
                        {b.due_amount === 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>{lang === 'ta' ? 'அடைக்கப்பட்டது' : 'CLOSED'}</span>
                          </span>
                        ) : b.paid_amount > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300">
                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                            <span>{lang === 'ta' ? `நிலுவை: ₹${b.due_amount}` : `BAL: ₹${b.due_amount}`}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase bg-red-100 text-red-900 border border-red-300">
                            <Clock className="w-3 h-3 text-red-600" />
                            <span>{lang === 'ta' ? `நிலுவை: ₹${b.due_amount || b.grand_total}` : `DUE: ₹${b.due_amount || b.grand_total}`}</span>
                          </span>
                        )}
                        <span className="text-[9px] text-gray-500 font-bold mt-0.5">
                          {b.due_amount === 0 ? (lang === 'ta' ? 'Credit (அடைக்கப்பட்டது)' : 'Credit (Settled)') : (b.paid_amount > 0 ? `Paid: ₹${b.paid_amount}` : (lang === 'ta' ? 'கடன் (Credit)' : 'Credit'))}
                        </span>
                      </div>
                    ) : (
                      <Badge variant={b.payment_method === 'cash' ? 'success' : b.payment_method === 'upi' ? 'primary' : 'warning'}>
                        {b.payment_method ? b.payment_method.toUpperCase() : 'CASH'}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-gray-500 py-2 border-t border-b border-gray-100 my-2">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-gray-400" />
                    {formatDateTime(b.created_at)}
                  </span>
                  {b.salesperson_name && (
                    <span className="flex items-center gap-1 font-semibold text-blue-900">
                      <User className="w-3.5 h-3.5 text-blue-600" />
                      {b.salesperson_name}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <span className="text-[10px] text-gray-400 uppercase tracking-wider block">{t('col_amount')}</span>
                    <span className="text-base font-black text-gray-900">{formatCurrency(b.grand_total)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {/* Invoice Direct Print Button */}
                    <button
                      type="button"
                      onClick={() => handlePrintA4Invoice(b)}
                      className="px-2.5 py-1.5 rounded-xl bg-[#0B3B82] hover:bg-[#072B63] text-white font-black text-xs flex items-center gap-1 shadow-xs transition-all cursor-pointer"
                      title={lang === 'ta' ? 'Invoice அச்சிடு' : 'Print Invoice'}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Invoice</span>
                    </button>

                    {/* Quick Verification Toggle */}
                    <button
                      type="button"
                      onClick={() => handleToggleA4Verification(b)}
                      className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                        b.a4_verified
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                          : 'bg-gray-50 text-gray-500 border-gray-300'
                      }`}
                      title={b.a4_verified ? (lang === 'ta' ? 'சரிபார்ப்பை ரத்து செய்க' : 'Mark Unverified') : (lang === 'ta' ? 'Invoice சரிபார்க்கப்பட்டது என குறிக்க' : 'Mark Invoice Verified')}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>

                    {(b.payment_method === 'pay_later' || b.payment_method === 'credit') && (b.due_amount > 0 || (b.due_amount === undefined && b.payment_status !== 'paid')) && (
                      <button
                        type="button"
                        onClick={() => openSettlementForBill(b)}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                      >
                        <DollarSign className="w-3.5 h-3.5" />
                        <span>{lang === 'ta' ? 'வசூல்' : 'Pay'}</span>
                      </button>
                    )}
                    <button
                      onClick={() => handleDownload(b)}
                      className="p-1.5 rounded-xl text-gray-600 hover:text-[#0B3B82] hover:bg-gray-100 transition-colors cursor-pointer"
                      title="Download PDF"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <Button
                      size="sm"
                      onClick={() => handleView(b)}
                      className="bg-gray-800 hover:bg-black text-white flex items-center gap-1 px-2.5 py-1.5 font-bold"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{lang === 'ta' ? 'விவரம்' : 'View'}</span>
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Desktop & Tablet Table */}
          <div className="hidden md:block bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-xs text-left">
                <thead className="bg-[#0B3B82] text-white uppercase font-black tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-3 whitespace-nowrap">{t('col_invoice_no')}</th>
                    <th className="py-3 px-3 whitespace-nowrap">{t('customer')}</th>
                    <th className="py-3 px-2.5 whitespace-nowrap">{t('col_salesperson')}</th>
                    <th className="py-3 px-2.5 whitespace-nowrap">{t('col_date')}</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">{t('col_amount')}</th>
                    <th className="py-3 px-2.5 text-center whitespace-nowrap">{t('col_payment')}</th>
                    <th className="py-3 px-2.5 text-center whitespace-nowrap">{lang === 'ta' ? 'Invoice சரிபார்ப்பு' : 'Invoice Status'}</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-medium">
                  {filteredBills.map((b) => (
                    <tr key={b.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-2.5 px-3 font-bold text-[#D31018] font-mono whitespace-nowrap">
                        {b.invoice_number}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-gray-900 whitespace-nowrap max-w-[140px] truncate" title={b.customer_name}>
                        {b.customer_name}
                      </td>
                      <td className="py-2.5 px-2.5 text-gray-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0B3B82]">
                          <User className="w-3 h-3 text-gray-400 shrink-0" />
                          <span className="max-w-[95px] truncate">{b.salesperson_name || 'Counter'}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-2.5 text-gray-500 whitespace-nowrap text-[11px]">
                        {formatDateTime(b.created_at)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-black text-gray-900 text-xs sm:text-sm whitespace-nowrap">
                        {formatCurrency(b.grand_total)}
                      </td>
                      <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                        {b.payment_method === 'cheque' ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300">
                              <FileCheck2 className="w-3 h-3 text-amber-800" />
                              <span>CHEQUE {b.cheque_number ? `#${b.cheque_number}` : ''}</span>
                            </span>
                            {b.cheque_bank && (
                              <span className="text-[9px] text-gray-500 font-bold max-w-[120px] truncate">{b.cheque_bank}</span>
                            )}
                            {b.payment_proof_url && (
                              <span className="text-[9px] text-amber-800 font-bold flex items-center gap-0.5 mt-0.5">
                                <Camera className="w-2.5 h-2.5" /> Photo
                              </span>
                            )}
                          </div>
                        ) : b.payment_method === 'upi' ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase bg-blue-100 text-[#0B3B82] border border-blue-200">
                              <QrCode className="w-3 h-3 text-[#0B3B82]" />
                              <span>UPI / QR</span>
                            </span>
                            {b.payment_proof_url && (
                              <span className="text-[9px] text-blue-700 font-bold flex items-center gap-0.5 mt-0.5">
                                <Camera className="w-2.5 h-2.5" /> Proof
                              </span>
                            )}
                          </div>
                        ) : (b.payment_method === 'pay_later' || b.payment_method === 'credit') ? (
                          <div className="inline-flex flex-col items-center">
                            {b.due_amount === 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>{lang === 'ta' ? 'அடைக்கப்பட்டது' : 'CLOSED'}</span>
                              </span>
                            ) : b.paid_amount > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                <span>{lang === 'ta' ? `நிலுவை: ₹${b.due_amount}` : `BAL: ₹${b.due_amount}`}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase bg-red-100 text-red-900 border border-red-300">
                                <Clock className="w-3 h-3 text-red-600" />
                                <span>{lang === 'ta' ? `நிலுவை: ₹${b.due_amount || b.grand_total}` : `DUE: ₹${b.due_amount || b.grand_total}`}</span>
                              </span>
                            )}
                            <span className="text-[9px] text-gray-500 font-bold mt-0.5">
                              {b.due_amount === 0 ? (lang === 'ta' ? 'Credit (அடைக்கப்பட்டது)' : 'Credit (Settled)') : (b.paid_amount > 0 ? `Paid: ₹${b.paid_amount}` : (lang === 'ta' ? 'கடன் (Credit)' : 'Credit'))}
                            </span>
                          </div>
                        ) : (
                          <Badge variant={b.payment_method === 'cash' ? 'success' : 'warning'}>
                            {getPaymentMethodLabel(b.payment_method)}
                          </Badge>
                        )}
                      </td>

                      {/* Invoice Verification Status Column */}
                      <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                        {b.a4_verified ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>{lang === 'ta' ? 'அச்சிடப்பட்டது ✓' : 'Invoice ✓'}</span>
                            </span>
                            {b.a4_verified_by && (
                              <span className="text-[9px] text-gray-400 font-bold block mt-0.5 max-w-[90px] truncate">{b.a4_verified_by}</span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>{lang === 'ta' ? 'அச்சிட வேண்டும்' : 'Pending'}</span>
                          </span>
                        )}
                      </td>

                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5 p-1 bg-gray-50/80 rounded-2xl border border-gray-200/80">
                          {/* 1. Primary Action: View / Invoice Details */}
                          <button
                            type="button"
                            onClick={() => handleView(b)}
                            className="h-7.5 px-2.5 rounded-xl bg-[#0B3B82] hover:bg-[#072B63] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 cursor-pointer"
                            title={lang === 'ta' ? 'Invoice விவரங்கள் பார்க்க' : 'View Invoice Details'}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{lang === 'ta' ? 'பார்வை' : 'View'}</span>
                          </button>

                          {/* 2. Direct A4 Invoice Print & Verify */}
                          <button
                            type="button"
                            onClick={() => handleView(b, true)}
                            className="h-7.5 w-7.5 inline-flex items-center justify-center rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0B3B82] border border-blue-200 shadow-2xs transition-colors cursor-pointer"
                            title={lang === 'ta' ? 'Invoice அச்சு விவரங்கள் & Print' : 'Invoice Print & Transport Details'}
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          {/* 3. Verification Toggle Badge */}
                          <button
                            type="button"
                            onClick={() => handleToggleA4Verification(b)}
                            className={`h-7.5 w-7.5 inline-flex items-center justify-center rounded-xl border shadow-2xs transition-all cursor-pointer ${
                              b.a4_verified
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                : 'bg-white text-gray-400 border-gray-300 hover:text-emerald-600 hover:border-emerald-400'
                            }`}
                            title={b.a4_verified ? (lang === 'ta' ? 'சரிபார்ப்பை ரத்து செய்க' : 'Mark Unverified') : (lang === 'ta' ? 'Invoice சரிபார்க்கப்பட்டது என குறிக்கவும்' : 'Mark Invoice Verified')}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>

                          {/* 4. Settle Due (Only if pending due exists) */}
                          {(b.payment_method === 'pay_later' || b.payment_method === 'credit') && (b.due_amount > 0 || (b.due_amount === undefined && b.payment_status !== 'paid')) && (
                            <button
                              type="button"
                              onClick={() => openSettlementForBill(b)}
                              className="h-7.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1 shadow-2xs transition-all cursor-pointer"
                              title={lang === 'ta' ? 'இந்த பில் நிலுவையை வசூலிக்க' : 'Settle this bill due'}
                            >
                              <DollarSign className="w-3 h-3" />
                              <span>{lang === 'ta' ? 'வசூல்' : 'Pay'}</span>
                            </button>
                          )}

                          {/* 5. Download Invoice PDF */}
                          <button
                            type="button"
                            onClick={() => handleDownload(b)}
                            className="h-7.5 w-7.5 inline-flex items-center justify-center rounded-xl bg-white hover:bg-gray-100 text-gray-500 hover:text-[#0B3B82] border border-gray-200 shadow-2xs transition-colors cursor-pointer"
                            title="Download Invoice PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Details Modal */}
      <Modal
        isOpen={!!viewing}
        onClose={() => setViewing(null)}
        title={`${t('col_invoice_no')} ${viewing?.invoice_number || ''}`}
        size="2xl"
      >
        {viewing && (
          <div className="space-y-4">
            {/* View Tab Switcher */}
            <div className="flex border-b border-gray-200 gap-2">
              <button
                type="button"
                onClick={() => setViewTab('a4')}
                className={`px-4 py-2 font-bold text-xs rounded-t-xl transition-colors cursor-pointer flex items-center gap-1.5 ${
                  viewTab === 'a4'
                    ? 'bg-[#0B3B82] text-white shadow-xs'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{lang === 'ta' ? 'வரி விலைப்பட்டியல் (Invoice)' : 'Sales Invoice'}</span>
                {viewing.a4_verified ? (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-white"></span>
                ) : (
                  <span className="w-2 h-2 rounded-full bg-amber-400 ring-2 ring-white animate-pulse"></span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setViewTab('thermal')}
                className={`px-4 py-2 font-bold text-xs rounded-t-xl transition-colors cursor-pointer flex items-center gap-1.5 ${
                  viewTab === 'thermal'
                    ? 'bg-[#D31018] text-white shadow-xs'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{lang === 'ta' ? 'ரசீது படம் (Thermal 80mm)' : 'Thermal Slip (80mm)'}</span>
              </button>
              
            </div>

            {viewTab === 'a4' ? (
              /* Official GST Sales Invoice Review & Verification Panel */
              <div className="space-y-3">
                {/* Verification Status Banner */}
                {viewing.a4_verified ? (
                  <div className="p-3 bg-emerald-50 rounded-2xl border-2 border-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
                          <span>{lang === 'ta' ? 'Sales Invoice அச்சிடப்பட்டு சரிபார்க்கப்பட்டது ✓' : 'Sales Invoice Printed & Verified ✓'}</span>
                        </div>
                        <div className="text-[11px] text-emerald-800 font-medium">
                          {lang === 'ta'
                            ? `சரிபார்த்தவர்: ${viewing.a4_verified_by || 'Branch Admin'} | ${viewing.a4_verified_at ? formatDateTime(viewing.a4_verified_at) : ''}`
                            : `Verified by: ${viewing.a4_verified_by || 'Branch Admin'} on ${viewing.a4_verified_at ? formatDateTime(viewing.a4_verified_at) : ''}`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleA4Verification(viewing)}
                      className="px-3 py-1.5 bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold transition-all cursor-pointer self-start sm:self-auto shadow-2xs"
                    >
                      {lang === 'ta' ? 'சரிபார்ப்பை ரத்து செய்க' : 'Mark Unverified'}
                    </button>
                  </div>
                ) : (
                  <div className="p-3 bg-amber-50 rounded-2xl border-2 border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                        <Clock className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-black text-amber-950">
                          {lang === 'ta' ? 'Sales Invoice இன்னும் அச்சிடப்படவில்லை (Pending Print)' : 'Sales Invoice Not Yet Printed (Pending Verification)'}
                        </div>
                        <div className="text-[11px] text-amber-800 font-medium">
                          {lang === 'ta'
                            ? 'அட்மின் அச்சு எடுத்து சரிபார்த்து (Verified) அடுத்த நாள் வாடிக்கையாளரிடம் வழங்க விற்பனையாளரிடம் ஒப்படைக்கவும்.'
                            : 'Branch Admin prints this official invoice, verifies it, and hands over to salesperson for customer delivery.'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleA4Verification(viewing)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer self-start sm:self-auto shadow-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lang === 'ta' ? 'அச்சிடப்பட்டது என குறிக்க' : 'Mark Invoice Verified'}</span>
                    </button>
                  </div>
                )}

                {/* Editable Transport & Print Details Bar (Before Print) */}
                <div className="bg-white p-3.5 sm:p-4 rounded-2xl border-2 border-[#0B3B82]/20 shadow-xs space-y-3">
                  <div className="flex items-center justify-between cursor-pointer select-none" onClick={() => setShowTransportEditor(!showTransportEditor)}>
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-blue-100 text-[#0B3B82]">
                        <Truck className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-gray-900 flex items-center gap-1.5 flex-wrap">
                          <span>{lang === 'ta' ? 'அச்சு & போக்குவரத்து விவரங்கள் (Print & Transport Details)' : 'Invoice Print & Transport Details'}</span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-100 text-[#0B3B82] border border-blue-200">
                            {INVOICE_ENTITIES[printMeta.entityType]?.name || 'N.S. Muthiah & Sons'}
                          </span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-red-50 text-[#D31018] border border-red-200 font-mono">
                            #{printMeta.invoiceNumber || viewing.invoice_number}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                            {printMeta.dispatchedThrough || 'BIKE'} • {printMeta.destination || 'COIMBATORE'}
                          </span>
                        </h4>
                        <p className="text-[11px] text-gray-500">
                          {lang === 'ta' ? 'அச்சிடுவதற்கு முன் நிறுவனம், பில் எண், வாகனம், சேருமிடம் போன்றவற்றை மாற்றலாம்' : 'Customize billing entity, invoice no, vehicle, and destination before printing'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="px-3 py-1.5 text-xs font-bold text-[#0B3B82] bg-blue-50 hover:bg-blue-100 rounded-xl flex items-center gap-1 transition-colors shrink-0 shadow-2xs"
                    >
                      {showTransportEditor ? (lang === 'ta' ? 'சுருக்குக ▲' : 'Collapse ▲') : (lang === 'ta' ? 'விவரங்களை மாற்றுக ▼' : 'Edit Details ▼')}
                    </button>
                  </div>

                  {showTransportEditor && (
                    <div className="pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 animate-in fade-in duration-150">
                      {/* Entity Selector (Vermicelli / Pasta / NS) */}
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-black text-gray-800 mb-1">
                          {lang === 'ta' ? 'பில்லிங் நிறுவனம் (Billing Entity)' : 'Billing Entity (Company)'}
                        </label>
                        <select
                          value={printMeta.entityType || 'ns'}
                          onChange={(e) => {
                            const newEntity = e.target.value
                            const newNumber = formatInvoiceNumberForEntity(viewing.invoice_number, newEntity)
                            setPrintMeta({
                              ...printMeta,
                              entityType: newEntity,
                              invoiceNumber: newNumber,
                            })
                          }}
                          className="w-full text-xs font-black p-2.5 bg-blue-50/70 border-2 border-blue-300 rounded-xl focus:ring-2 focus:ring-[#0B3B82] focus:bg-white transition-all cursor-pointer text-[#0B3B82]"
                        >
                          <option value="vermicelli">R.Padmavathi & Co (Vermicelli / சேமியா) [Normal No: 79]</option>
                          <option value="pasta">M.Ramachandran & Bror (Pasta / பாஸ்தா) [Normal No: 366]</option>
                          <option value="ns">N.S. Muthiah & Sons - NS Asafoetida (Coimbatore Branch) [CBE Prefix]</option>
                        </select>
                      </div>

                      {/* Invoice Number Input */}
                      <div>
                        <label className="block text-[11px] font-black text-gray-800 mb-1">
                          {lang === 'ta' ? 'பில் எண் (Invoice No)' : 'Invoice No.'}
                        </label>
                        <input
                          type="text"
                          value={printMeta.invoiceNumber || ''}
                          onChange={(e) => setPrintMeta({ ...printMeta, invoiceNumber: e.target.value })}
                          placeholder={printMeta.entityType === 'ns' ? 'e.g. CBE-79' : 'e.g. 79'}
                          className="w-full text-xs font-black p-2 bg-gray-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#0B3B82] focus:bg-white transition-all font-mono"
                        />
                      </div>

                      {/* Copy Type */}
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          {lang === 'ta' ? 'நகல் வகை (Copy Type)' : 'Copy Type'}
                        </label>
                        <select
                          value={printMeta.copyType}
                          onChange={(e) => setPrintMeta({ ...printMeta, copyType: e.target.value })}
                          className="w-full text-xs font-bold p-2 bg-gray-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#0B3B82] focus:bg-white transition-all cursor-pointer"
                        >
                          <option value="ORIGINAL FOR RECIPIENT">ORIGINAL FOR RECIPIENT</option>
                          <option value="DUPLICATE FOR TRANSPORTER">DUPLICATE FOR TRANSPORTER</option>
                          <option value="TRIPLICATE FOR SUPPLIER">TRIPLICATE FOR SUPPLIER</option>
                          <option value="EXTRA COPY">EXTRA COPY</option>
                        </select>
                      </div>

                      {/* Dispatched Through */}
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          {lang === 'ta' ? 'போக்குவரத்து வாகனம் (Dispatched through)' : 'Dispatched Through'}
                        </label>
                        <input
                          type="text"
                          value={printMeta.dispatchedThrough}
                          onChange={(e) => setPrintMeta({ ...printMeta, dispatchedThrough: e.target.value.toUpperCase() })}
                          placeholder="e.g. BIKE, AUTO, VAN, LORRY"
                          className="w-full text-xs font-bold p-2 bg-gray-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#0B3B82] focus:bg-white transition-all uppercase"
                        />
                        <div className="flex gap-1 mt-1">
                          {['BIKE', 'AUTO', 'VAN', 'LORRY'].map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => setPrintMeta({ ...printMeta, dispatchedThrough: v })}
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${printMeta.dispatchedThrough === v ? 'bg-[#0B3B82] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                            >
                              {v}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Destination */}
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          {lang === 'ta' ? 'சேருமிடம் (Destination)' : 'Destination'}
                        </label>
                        <input
                          type="text"
                          value={printMeta.destination}
                          onChange={(e) => setPrintMeta({ ...printMeta, destination: e.target.value.toUpperCase() })}
                          placeholder="e.g. VELLAKENARU, COIMBATORE"
                          className="w-full text-xs font-bold p-2 bg-gray-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#0B3B82] focus:bg-white transition-all uppercase"
                        />
                      </div>

                      {/* Vehicle No / Doc No */}
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          {lang === 'ta' ? 'வாகன எண் / Doc No' : 'Vehicle No / Dispatch Doc'}
                        </label>
                        <input
                          type="text"
                          value={printMeta.dispatchDocNo}
                          onChange={(e) => setPrintMeta({ ...printMeta, dispatchDocNo: e.target.value.toUpperCase() })}
                          placeholder="e.g. TN 38 AB 1234"
                          className="w-full text-xs font-bold p-2 bg-gray-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#0B3B82] focus:bg-white transition-all uppercase"
                        />
                      </div>

                      {/* Consignee Same as Buyer Checkbox */}
                      <div className="flex items-center gap-2 pt-4">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={printMeta.consigneeSameAsBuyer !== false}
                            onChange={(e) => setPrintMeta({ ...printMeta, consigneeSameAsBuyer: e.target.checked })}
                            className="rounded border-gray-300 text-[#0B3B82] focus:ring-[#0B3B82] w-4 h-4 cursor-pointer"
                          />
                          <span>{lang === 'ta' ? 'Consignee வாங்குபவரே (Same as Buyer)' : 'Consignee same as Buyer'}</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Authentic Tax Invoice Document Preview (Responsive A4 Fit on Mobile + Desktop) */}
                <A4InvoicePreview
                  html={getStandardInvoiceBodyHTML(viewing, company, viewing.salesperson_name, printMeta)}
                  lang={lang}
                />
              </div>
            ) : viewTab === 'thermal' ? (
              /* Realistic Thermal Slip Preview */
              <div className="bg-gray-100 p-4 rounded-2xl flex flex-col items-center">
                <div className="w-full max-w-sm bg-white p-5 rounded-2xl border border-gray-300 shadow-md font-sans text-xs text-gray-900 space-y-3">
                  {/* Dynamic Brand Header based on Entity */}
                  {(() => {
                    const entKey = printMeta?.entityType || detectInvoiceEntity(viewing)
                    const ent = INVOICE_ENTITIES[entKey] || INVOICE_ENTITIES.ns
                    const isNs = entKey === 'ns'
                    return (
                      <div className="text-center">
                        {isNs && (
                          <img
                            src={company?.logo_url || nsLogoDefault}
                            alt="NS Logo"
                            className="h-11 mx-auto mb-1.5 object-contain"
                          />
                        )}
                        <div className="font-black text-sm text-black uppercase tracking-wide">
                          {ent.name}
                        </div>
                        {isNs && (
                          <>
                            <div className="font-bold text-xs text-gray-900 tracking-wider uppercase">
                              {ent.brandName || 'NS ASAFOETIDA'}
                            </div>
                            <div className="text-[10px] font-semibold text-gray-600 mt-0.5 flex items-center justify-center gap-1">
                              <Sparkles className="w-2.5 h-2.5 text-amber-500" />
                              <span>{ent.heritageText || '72 Years of Tradition'}</span>
                              <Sparkles className="w-2.5 h-2.5 text-amber-500" />
                            </div>
                          </>
                        )}
                        <div className="text-[10px] text-gray-600 leading-tight mt-0.5">{ent.address}</div>
                        <div className="text-[10px] text-gray-600">
                          {isNs && (displayBranch ? <span><b>Branch:</b> {displayBranch} {displayCode ? `(${displayCode})` : ''} | </span> : '')}Ph: {ent.phone}
                        </div>
                        <div className="text-[10px] font-bold text-gray-800">GSTIN: {ent.gstin}</div>
                      </div>
                    )
                  })()}

                  <div className="border-t border-dashed border-gray-400"></div>

                  <div className="text-[11px] space-y-1 leading-snug">
                    <div className="flex justify-between">
                      <span><b>BILL NO:</b> <span className="font-black text-black">{printMeta?.invoiceNumber || formatInvoiceNumberForEntity(viewing.invoice_number, printMeta?.entityType || detectInvoiceEntity(viewing))}</span></span>
                      <span><b>PAY:</b> <span className="font-bold uppercase text-black">{viewing.payment_method || 'CASH'}</span></span>
                    </div>
                    <div className="flex justify-between text-gray-700">
                      <span><b>Date:</b> {formatDateTime(viewing.created_at)}</span>
                      <span><b>Staff:</b> {viewing.salesperson_name || 'Counter'}</span>
                    </div>
                    <div className="flex justify-between text-gray-800">
                      <span><b>Cust:</b> {viewing.customer_name || 'Walk-in Customer'}</span>
                      {viewing.customer_phone && <span><b>Ph:</b> {viewing.customer_phone}</span>}
                    </div>
                  </div>

                  {/* Line ABOVE Table Header */}
                  <div className="border-t border-black"></div>

                  {/* Table Header */}
                  <div className="flex font-black text-[11px] text-black py-0.5">
                    <div className="flex-1 text-left">ITEM DESCRIPTION</div>
                    <div className="w-11 text-center">QTY</div>
                    <div className="w-14 text-right">RATE</div>
                    <div className="w-16 text-right">TOTAL</div>
                  </div>

                  {/* Line BELOW Table Header (ABOVE Items) */}
                  <div className="border-t border-black"></div>

                  {/* Items List */}
                  <div className="space-y-1 text-[11px]">
                    {(viewing.items || []).map((it, idx) => (
                      <div key={idx} className="pb-1 border-b border-gray-100 last:border-b-0">
                        <div className="flex items-baseline">
                          <div className="flex-1 font-bold text-gray-900 pr-1.5">{it.product_name}</div>
                          <div className="w-11 text-center font-semibold text-gray-800">{it.quantity}</div>
                          <div className="w-14 text-right text-gray-600">{formatCurrency(it.unit_price)}</div>
                          <div className="w-16 text-right font-black text-gray-900">{formatCurrency(it.line_total || it.total)}</div>
                        </div>
                        {it.hsn_code && (
                          <div className="text-[10px] text-gray-500 mt-0.5">HSN: {it.hsn_code} ({it.gst_percentage != null && !isNaN(it.gst_percentage) ? it.gst_percentage : 0}%)</div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Line BELOW Items */}
                  <div className="border-t border-black"></div>

                  {/* Calculations */}
                  <div className="border-t border-dashed border-gray-400 pt-2 space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span>Subtotal:</span>
                      <span className="font-semibold">{formatCurrency(viewing.subtotal)}</span>
                    </div>
                    {Number(viewing.discount_amount) > 0 && (
                      <div className="flex justify-between text-red-600 font-bold">
                        <span>Discount:</span>
                        <span>-{formatCurrency(viewing.discount_amount)}</span>
                      </div>
                    )}
                    {Number(viewing.gst_amount) > 0 && (
                      <>
                        <div className="flex justify-between text-gray-600 text-[10px]">
                          <span>CGST (Central Tax 2.5%):</span>
                          <span>{formatCurrency(Number(viewing.gst_amount) / 2)}</span>
                        </div>
                        <div className="flex justify-between text-gray-600 text-[10px]">
                          <span>SGST (State Tax 2.5%):</span>
                          <span>{formatCurrency(Number(viewing.gst_amount) / 2)}</span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Net Payable Highlight Box */}
                  <div className="border-y-2 border-black py-2 my-2 flex justify-between items-center font-black text-black">
                    <span className="text-xs uppercase tracking-wide">NET PAYABLE:</span>
                    <span className="text-base">{formatCurrency(viewing.grand_total, 0)}</span>
                  </div>

                  <div className="flex justify-between text-[10px] text-gray-600">
                    <span>Payment Mode: <b>{(viewing.payment_method || 'CASH').toUpperCase()}</b></span>
                    <span>Items: <b>{(viewing.items || []).length}</b></span>
                  </div>

                  <div className="border-t border-dashed border-gray-400 pt-2 text-center text-[10px] text-gray-600 space-y-0.5">
                    <div className="font-bold text-gray-900">*** THANK YOU! VISIT AGAIN ***</div>
                    <div>Goods once sold cannot be returned</div>
                    <div>www.nsasafoetida.com</div>
                  </div>
                </div>
              </div>
            ) : (
              /* Detailed Table View */
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-gray-50 p-3 rounded-xl border border-gray-100">
                  <div>
                    <span className="text-gray-400 block">{t('customer')}</span>
                    <span className="font-bold text-gray-900">{viewing.customer_name}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block">{t('col_date')}</span>
                    <span className="font-bold text-gray-900">{formatDateTime(viewing.created_at)}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block">{t('col_payment')}</span>
                    <span className="font-bold text-gray-900">{getPaymentMethodLabel(viewing.payment_method)}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block">{t('col_salesperson')}</span>
                    <span className="font-bold text-gray-900">{viewing.salesperson_name || 'Counter'}</span>
                  </div>
                </div>

                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-gray-100 font-black text-gray-700 uppercase">
                      <tr>
                        <th className="px-4 py-2 text-left">{t('col_prod_name')}</th>
                        <th className="px-4 py-2 text-right">{t('qty')}</th>
                        <th className="px-4 py-2 text-right">{t('price')}</th>
                        <th className="px-4 py-2 text-right">{t('total')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {(viewing.items || []).map((item) => (
                        <tr key={item.id}>
                          <td className="px-4 py-2 font-bold text-gray-900">{item.product_name}</td>
                          <td className="px-4 py-2 text-right text-gray-600">{item.quantity}</td>
                          <td className="px-4 py-2 text-right text-gray-600">{formatCurrency(item.unit_price)}</td>
                          <td className="px-4 py-2 text-right font-black text-gray-900">{formatCurrency(item.line_total || item.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end">
                  <div className="w-64 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-gray-500">{t('subtotal')}</span>
                      <span className="font-bold">{formatCurrency(viewing.subtotal)}</span>
                    </div>
                    {Number(viewing.discount_amount) > 0 && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">{t('discount')}</span>
                        <span className="font-bold text-red-600">-{formatCurrency(viewing.discount_amount)}</span>
                      </div>
                    )}
                    {Number(viewing.gst_amount) > 0 && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">{t('gst')}</span>
                        <span className="font-bold">{formatCurrency(viewing.gst_amount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-gray-200 text-sm font-black text-[#0B3B82]">
                      <span>{t('grand_total')}</span>
                      <span>{formatCurrency(viewing.grand_total)}</span>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Pay Later Settlement Information & Settle Action */}
            {(viewing.payment_method === 'pay_later' || viewing.payment_method === 'credit') && (
              <div className="p-3.5 bg-amber-50/90 rounded-2xl border-2 border-amber-300 text-xs space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-amber-200">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-800" />
                    <span className="font-black text-amber-950">
                      {lang === 'ta' ? 'கடன் (Credit) நிலுவை & வசூல் விபரம்' : 'Credit Settlement Details'}
                    </span>
                  </div>
                  <div>
                    {viewing.due_amount === 0 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{lang === 'ta' ? 'முழுமையாக அடைக்கப்பட்டது' : 'FULLY SETTLED'}</span>
                      </span>
                    ) : viewing.paid_amount > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        <span>{lang === 'ta' ? `பகுதி அடைக்கப்பட்டது (மீதி: ₹${viewing.due_amount})` : `PARTIAL (Bal: ₹${viewing.due_amount})`}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-red-100 text-red-900 border border-red-300">
                        <Clock className="w-3.5 h-3.5 text-red-600" />
                        <span>{lang === 'ta' ? `நிலுவையில் உள்ளது (₹${viewing.due_amount || viewing.grand_total})` : `UNPAID (₹${viewing.due_amount || viewing.grand_total})`}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-white p-2.5 rounded-xl border border-amber-200 text-center font-bold">
                  <div>
                    <span className="text-[10px] uppercase text-gray-400 block">{lang === 'ta' ? 'மொத்த பில்' : 'Bill Total'}</span>
                    <span className="text-sm font-black text-gray-900">{formatCurrency(viewing.grand_total)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-gray-400 block">{lang === 'ta' ? 'செலுத்தியது' : 'Paid So Far'}</span>
                    <span className="text-sm font-black text-emerald-700">{formatCurrency(viewing.paid_amount || 0)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-gray-400 block">{lang === 'ta' ? 'மீதி நிலுவை' : 'Remaining Due'}</span>
                    <span className="text-sm font-black text-red-700">
                      {formatCurrency(viewing.due_amount !== undefined ? viewing.due_amount : (viewing.grand_total - (viewing.paid_amount || 0)))}
                    </span>
                  </div>
                </div>

                {/* Settle button if balance due > 0 */}
                {(viewing.due_amount > 0 || (viewing.due_amount === undefined && viewing.payment_status !== 'paid')) && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewing
                        setViewing(null)
                        openSettlementForBill(target)
                      }}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer transition-all"
                    >
                      <DollarSign className="w-4 h-4 text-emerald-200" />
                      <span>{lang === 'ta' ? 'இந்த பில் நிலுவையை வசூலிக்க (Settle Due)' : 'Settle This Bill Due'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Cheque Information Box */}
            {(viewing.payment_method === 'cheque' || viewing.cheque_number) && (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs space-y-2">
                <div className="flex items-center justify-between pb-1.5 border-b border-amber-200">
                  <span className="font-black text-amber-950 flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-amber-800" />
                    {lang === 'ta' ? 'காசோலை விபரங்கள் (Cheque Info)' : 'Cheque Details'}
                  </span>
                  {viewing.cheque_number && (
                    <span className="font-mono font-black text-amber-900 bg-white px-2 py-0.5 rounded-lg border border-amber-200 text-[11px]">
                      #{viewing.cheque_number}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-gray-500 block">{lang === 'ta' ? 'வங்கி பெயர்:' : 'Bank:'}</span>
                    <span className="font-bold text-gray-900">{viewing.cheque_bank || '—'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">{lang === 'ta' ? 'காசோலை தேதி:' : 'Date:'}</span>
                    <span className="font-bold text-gray-900">{viewing.cheque_date || '—'}</span>
                  </div>
                </div>
                {viewing.payment_proof_url && (
                  <div className="pt-2 border-t border-amber-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-amber-700" />
                      <span className="font-bold text-amber-900">
                        {lang === 'ta' ? 'காசோலை புகைப்படம் இணைக்கப்பட்டுள்ளது' : 'Cheque Photo Attached'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewProof(viewing.payment_proof_url)}
                      className="px-3 py-1 bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{lang === 'ta' ? 'படம் பார்க்க' : 'View Cheque Photo'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* UPI Payment Proof Preview Box */}
            {viewing.payment_method === 'upi' && viewing.payment_proof_url && (
              <div className="p-3 bg-blue-50 rounded-xl border border-blue-200 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-blue-100 rounded-lg text-[#0B3B82]">
                    <Camera className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-bold text-[#0B3B82] block">
                      {lang === 'ta' ? 'வாடிக்கையாளர் UPI செலுத்திய ரசீது (Proof)' : 'Customer UPI Payment Proof'}
                    </span>
                    <span className="text-[10px] text-blue-700">
                      {lang === 'ta' ? 'புகைப்படம் சரிபார்க்கப்பட்டது' : 'Verified customer payment confirmation screenshot'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewProof(viewing.payment_proof_url)}
                  className="px-3 py-1.5 bg-white border border-blue-300 text-[#0B3B82] hover:bg-blue-100 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{lang === 'ta' ? 'படம் பார்க்க' : 'View Proof'}</span>
                </button>
              </div>
            )}

            {/* Action Buttons Bar: Dedicated Invoice Print & Verify + Download & Thermal Options */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-3 border-t border-gray-100">
              {/* Primary Invoice Print & Verify Button */}
              <button
                type="button"
                disabled={!!actionLoading}
                onClick={() => handlePrintA4Invoice(viewing)}
                className="flex-1 py-2.5 px-4 bg-[#0B3B82] hover:bg-[#072B63] text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer text-center disabled:opacity-50 disabled:cursor-not-allowed"
                title={lang === 'ta' ? 'Invoice அச்சு எடு & சரிபார்த்ததாக குறிக்க' : 'Print Official Sales Invoice on Office Printer'}
              >
                {actionLoading === 'a4_print' ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin text-white" />
                ) : (
                  <Printer className="w-4 h-4 shrink-0 text-white" />
                )}
                <span>
                  {actionLoading === 'a4_print'
                    ? (lang === 'ta' ? 'அச்சிடப்படுகிறது...' : 'Printing...')
                    : (lang === 'ta' ? 'Invoice அச்சிடு & சரிபார்' : 'Print Invoice & Verify')}
                </span>
              </button>

              {/* Download Button (A4 = PDF, Thermal = Image) */}
              <button
                type="button"
                disabled={!!actionLoading}
                onClick={async () => {
                  if (actionLoading) return
                  setActionLoading('download')
                  try {
                    if (viewTab === 'a4') {
                      await downloadInvoicePDF(viewing, company, viewing.salesperson_name, printMeta)
                    } else {
                      await downloadThermalInvoiceImage(viewing, company, viewing.salesperson_name, printMeta)
                    }
                  } finally {
                    setTimeout(() => setActionLoading(null), 600)
                  }
                }}
                className="py-2.5 px-3 bg-[#D31018] hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer text-center disabled:opacity-50 disabled:cursor-not-allowed"
                title={viewTab === 'a4' ? (lang === 'ta' ? 'Invoice PDF பதிவிறக்கு' : 'Download Invoice (PDF)') : (lang === 'ta' ? 'Thermal படம் பதிவிறக்கு (PNG)' : 'Download Receipt Image (PNG)')}
              >
                {actionLoading === 'download' ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin text-white" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {actionLoading === 'download'
                    ? (lang === 'ta' ? 'பதிவிறக்குகிறது...' : 'Downloading...')
                    : (viewTab === 'a4'
                        ? (lang === 'ta' ? 'Invoice PDF பதிவிறக்கு' : 'Download Invoice (PDF)')
                        : (lang === 'ta' ? 'Thermal படம் (PNG)' : 'Download Receipt (PNG)'))}
                </span>
              </button>

              {/* Thermal Slip Print Option */}
              <button
                type="button"
                disabled={!!actionLoading}
                onClick={async () => {
                  if (actionLoading) return
                  setActionLoading('thermal_print')
                  try {
                    await printThermalInvoice(viewing, company, viewing.salesperson_name, printMeta)
                  } finally {
                    setTimeout(() => setActionLoading(null), 1000)
                  }
                }}
                className="py-2.5 px-3 bg-gray-700 hover:bg-gray-900 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer text-center disabled:opacity-50 disabled:cursor-not-allowed"
                title="Print on 80mm POS Thermal Printer"
              >
                {actionLoading === 'thermal_print' ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin text-white" />
                ) : (
                  <Printer className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {actionLoading === 'thermal_print'
                    ? (lang === 'ta' ? 'அச்சிடப்படுகிறது...' : 'Printing...')
                    : (lang === 'ta' ? 'Thermal (80mm)' : 'Thermal')}
                </span>
              </button>

              <Button
                variant="outline"
                onClick={() => setViewing(null)}
                className="px-4 py-2.5 text-xs font-bold border-gray-300 text-gray-700 hover:bg-gray-100"
              >
                {lang === 'ta' ? 'மூடு' : 'Close'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* UPI Payment Proof Image Preview Modal */}
      {previewProof && (
        <Modal
          isOpen={true}
          onClose={() => setPreviewProof(null)}
          title={lang === 'ta' ? 'வாடிக்கையாளர் UPI செலுத்திய ரசீது படம்' : 'Customer UPI Payment Proof'}
          size="md"
        >
          <div className="space-y-3 text-center">
            <div className="max-h-[70vh] overflow-auto rounded-2xl border border-gray-200 bg-black/5 p-1 flex items-center justify-center">
              <img
                src={previewProof}
                alt="UPI Payment Proof Full View"
                className="max-h-[65vh] w-auto max-w-full object-contain rounded-xl shadow-md"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setPreviewProof(null)}
              >
                {lang === 'ta' ? 'மூடுக' : 'Close'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Pay Later Customer Dues Settlement Modal */}
      <PayLaterSettlementModal
        isOpen={showSettlementModal}
        onClose={() => {
          setShowSettlementModal(false)
          setSettlementInitialCustomer(null)
          setSettlementInitialBill(null)
        }}
        customers={customers}
        invoices={bills}
        initialCustomer={settlementInitialCustomer}
        initialBill={settlementInitialBill}
        salespersonName={profile?.full_name || profile?.email || 'Branch Manager'}
        lang={lang}
        onSettled={() => {
          loadData()
        }}
        toast={toast}
      />
    </div>
  )
}
