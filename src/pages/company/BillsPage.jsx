import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  FileText, Download, Eye, XCircle, Search as SearchIcon, GitBranch, User,
  Calendar, Filter, Printer, Trash2, ChevronDown, X, Camera, FileCheck2,
  DollarSign, Wallet, Clock, CheckCircle2, QrCode, AlertTriangle, Sparkles, Loader2, Truck
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { useCompany } from '../../context/CompanyContext'
import { getInvoices, getInvoiceWithItems, cancelInvoice, clearAllInvoices } from '../../services/billingService'
import { getBranches } from '../../services/branchService'
import { getCustomers } from '../../services/customerService'
import { PayLaterSettlementModal } from '../../components/billing/PayLaterSettlementModal'
import { A4InvoicePreview } from '../../components/billing/A4InvoicePreview'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Badge } from '../../components/common/Badge'
import { Modal } from '../../components/common/Modal'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { Select, Input } from '../../components/common/Form'
import { EmptyState } from '../../components/common/EmptyState'
import { InlineLoader } from '../../components/common/Spinner'
import { useToast } from '../../components/common/Toast'
import { formatCurrency, formatDateTime, getPaymentMethodLabel, getPaymentStatusLabel } from '../../utils/format'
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

export function BillsPage() {
  const { profile } = useAuth()
  const { company } = useCompany()
  const { t, lang } = useLanguage()
  const toast = useToast()
  const [bills, setBills] = useState([])
  const [branches, setBranches] = useState([])
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [salespersonFilter, setSalespersonFilter] = useState('')
  const [paymentFilter, setPaymentFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [verificationFilter, setVerificationFilter] = useState('all') // 'all' | 'verified' | 'pending'
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showDateFilter, setShowDateFilter] = useState(false)
  const [viewing, setViewing] = useState(null)
  const [viewTab, setViewTab] = useState('a4') // 'a4' | 'thermal' | 'table'
  const [previewProof, setPreviewProof] = useState(null)
  const [confirmCancel, setConfirmCancel] = useState(null)
  const [cancelReason, setCancelReason] = useState('')
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [actionLoading, setActionLoading] = useState(null)
  const [showTransportEditor, setShowTransportEditor] = useState(false)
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

  // Pay Later Settlement Modal State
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
    async function initCompanyData() {
      try {
        const [b, c] = await Promise.all([
          getBranches(),
          getCustomers(company?.id || null, '', '')
        ])
        setBranches(b || [])
        setCustomers(c || [])
      } catch (e) {
        //
      }
    }
    initCompanyData()
  }, [company?.id])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const filters = {}
      if (statusFilter) filters.status = statusFilter
      if (search) filters.search = search.trim()
      if (branchFilter) filters.branchId = branchFilter
      if (salespersonFilter) filters.salespersonName = salespersonFilter
      if (paymentFilter) filters.paymentMethod = paymentFilter
      if (dateFrom) filters.startDate = new Date(dateFrom + 'T00:00:00').toISOString()
      if (dateTo) filters.endDate = new Date(dateTo + 'T23:59:59.999').toISOString()
      const data = await getInvoices(filters)
      setBills(data || [])
    } catch (err) {
      toast.error(lang === 'ta' ? 'பில்களை ஏற்றுவதில் பிழை' : 'Failed to load bills')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, search, branchFilter, salespersonFilter, paymentFilter, dateFrom, dateTo, lang, toast])

  useEffect(() => {
    const handleSettled = () => {
      load()
    }
    const handleA4Verified = (e) => {
      if (e?.detail?.invoiceId) {
        setBills(prev => prev.map(b => b.id === e.detail.invoiceId ? { ...b, a4_verified: e.detail.isVerified } : b))
        if (viewing?.id === e.detail.invoiceId) {
          setViewing(prev => ({ ...prev, a4_verified: e.detail.isVerified }))
        }
      } else {
        load()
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
  }, [load, viewing?.id])

  useEffect(() => {
    const timer = setTimeout(load, 300)
    return () => clearTimeout(timer)
  }, [load])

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

  // Verification counts
  const verifiedCount = useMemo(() => bills.filter(b => b.a4_verified).length, [bills])
  const pendingCount = useMemo(() => bills.filter(b => !b.a4_verified).length, [bills])

  // Extract unique salesperson names from loaded bills for easy filtering
  const uniqueSalespersons = Array.from(new Set(bills.map(b => b.salesperson_name).filter(Boolean)))

  // Client-side filtering safeguard: guarantees 100% accurate instant filtering
  const filteredBills = useMemo(() => {
    let list = bills

    // Branch Admin Verification filter
    if (verificationFilter === 'verified') {
      list = list.filter(b => b.a4_verified)
    } else if (verificationFilter === 'pending') {
      list = list.filter(b => !b.a4_verified)
    }
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      list = list.filter(b =>
        (b.invoice_number && b.invoice_number.toLowerCase().includes(q)) ||
        (b.customer_name && b.customer_name.toLowerCase().includes(q)) ||
        (b.customer_phone && b.customer_phone.includes(q)) ||
        (b.salesperson_name && b.salesperson_name.toLowerCase().includes(q)) ||
        (b.branch_name && b.branch_name.toLowerCase().includes(q))
      )
    }
    if (branchFilter) {
      list = list.filter(b => b.branch_id === branchFilter)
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
    if (statusFilter) {
      list = list.filter(b => b.status === statusFilter)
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
  }, [bills, verificationFilter, search, branchFilter, salespersonFilter, paymentFilter, statusFilter, dateFrom, dateTo])

  const handleView = async (bill) => {
    try {
      const full = await getInvoiceWithItems(bill.id)
      setViewing(full)
      setViewTab('a4')
      setPrintMeta(getInitialPrintMeta(full))
      setShowTransportEditor(false)
    } catch (err) {
      toast.error(lang === 'ta' ? 'பில் விபரங்களை ஏற்றுவதில் பிழை' : 'Failed to load bill details')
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

  const handleCancel = async () => {
    try {
      await cancelInvoice(confirmCancel.id, cancelReason)
      toast.success(lang === 'ta' ? 'பில் ரத்து செய்யப்பட்டது' : 'Invoice cancelled')
      setConfirmCancel(null)
      setCancelReason('')
      load()
    } catch (err) {
      toast.error(err.message || 'Failed to cancel invoice')
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-[#0B3B82] tracking-tight flex items-center gap-2">
            <span>{lang === 'ta' ? 'இன்வாய்ஸ்கள் (Invoices)' : 'Customer Invoices'}</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
              {verifiedCount} {lang === 'ta' ? 'சரிபார்க்கப்பட்டது' : 'Verified'}
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            {lang === 'ta' ? 'கிளை சரிபார்த்த இன்வாய்ஸ்கள் மற்றும் வாடிக்கையாளர் பில் விவரங்கள்' : 'Manage and audit branch-verified invoices and counter sales across all branches'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            onClick={openSettlementGeneral}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 shadow-sm text-xs py-2 px-3.5"
          >
            <Wallet className="w-4 h-4 text-emerald-200" />
            <span>{lang === 'ta' ? ' கடன் (Credit) நிலுவை வசூல்' : ' Credit Settlement'}</span>
          </Button>

          <span className="text-xs font-bold text-gray-500">
            {filteredBills.length} {lang === 'ta' ? 'பில்கள் காணப்படுகின்றன' : 'Bills Listed'}
          </span>
          {bills.length > 0 && (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="px-3 py-2 text-xs font-bold text-red-600 hover:text-white hover:bg-[#D31018] border border-red-200 hover:border-[#D31018] rounded-xl transition-all cursor-pointer shadow-2xs flex items-center gap-1.5"
              title="Clear all test invoices"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{lang === 'ta' ? 'அனைத்து பில்களையும் நீக்கு' : 'Clear All Invoices'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-gray-200 shadow-sm space-y-3">
        {/* Verification Status Tabs */}
        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-gray-100">
          <button
            type="button"
            onClick={() => setVerificationFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              verificationFilter === 'all'
                ? 'bg-[#0B3B82] text-white shadow-xs'
                : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{lang === 'ta' ? 'அனைத்து இன்வாய்ஸ்கள்' : 'All Invoices'}</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              verificationFilter === 'all' ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-800'
            }`}>
              {bills.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setVerificationFilter('verified')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              verificationFilter === 'verified'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>{lang === 'ta' ? 'கிளை சரிபார்த்த இன்வாய்ஸ்கள்' : 'Branch Verified Invoices'}</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              verificationFilter === 'verified' ? 'bg-white/20 text-white' : 'bg-emerald-200 text-emerald-900'
            }`}>
              {verifiedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setVerificationFilter('pending')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              verificationFilter === 'pending'
                ? 'bg-amber-500 text-white shadow-xs'
                : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-amber-500" />
            <span>{lang === 'ta' ? 'சரிபார்ப்பு நிலுவையில் உள்ளவை' : 'Pending Verification'}</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              verificationFilter === 'pending' ? 'bg-white/20 text-white' : 'bg-amber-200 text-amber-900'
            }`}>
              {pendingCount}
            </span>
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {/* Search */}
          <div className="relative">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder={lang === 'ta' ? 'பில் எண் / வாடிக்கையாளர்...' : 'Search invoice # or customer...'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-gray-200 text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82]"
            />
          </div>

          {/* Branch Filter */}
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3 py-2 text-xs font-bold text-[#0B3B82] rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82] cursor-pointer"
          >
            <option value="">{lang === 'ta' ? 'அனைத்து கிளைகள்' : 'All Branches'}</option>
            {branches.map(b => (
              <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
            ))}
          </select>

          {/* Salesperson Filter */}
          <select
            value={salespersonFilter}
            onChange={(e) => setSalespersonFilter(e.target.value)}
            className="px-3 py-2 text-xs font-bold text-gray-800 rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82] cursor-pointer"
          >
            <option value="">{lang === 'ta' ? 'அனைத்து விற்பனையாளர்கள்' : 'All Salespersons'}</option>
            {uniqueSalespersons.map(sp => (
              <option key={sp} value={sp}>{sp}</option>
            ))}
          </select>

          {/* Payment Method Filter */}
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="px-3 py-2 text-xs font-bold text-gray-800 rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82] cursor-pointer"
          >
            <option value="">{lang === 'ta' ? 'பணம் முறைகள்' : 'All Payment Methods'}</option>
            <option value="cash">CASH</option>
            <option value="upi">UPI / QR</option>
            <option value="neft">NEFT</option>
            <option value="cheque">CHEQUE</option>
            <option value="pay_later">{lang === 'ta' ? 'கடன் (CREDIT)' : 'CREDIT'}</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-bold text-gray-800 rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82] cursor-pointer"
          >
            <option value="">{lang === 'ta' ? 'அனைத்து நிலைகள்' : 'All Statuses'}</option>
            <option value="finalized">{lang === 'ta' ? 'முடிவுற்றது (Finalized)' : 'Finalized'}</option>
            <option value="cancelled">{lang === 'ta' ? 'ரத்து செய்யப்பட்டது (Cancelled)' : 'Cancelled'}</option>
          </select>

          {/* Date Filter Single Button with Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowDateFilter(!showDateFilter)}
              className={`w-full px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-1.5 shadow-2xs transition-all cursor-pointer ${
                dateFrom || dateTo
                  ? 'border-[#0B3B82] bg-blue-50 text-[#0B3B82] ring-2 ring-[#0B3B82]/20'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
              }`}
              title={lang === 'ta' ? 'தேதி வரம்பு வடிகட்டி' : 'Filter by date range'}
            >
              <div className="flex items-center gap-1.5 truncate">
                <Calendar className={`w-3.5 h-3.5 shrink-0 ${dateFrom || dateTo ? 'text-[#0B3B82]' : 'text-gray-400'}`} />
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
        </div>
      </div>

      {/* Main Table */}
      {loading ? (
        <InlineLoader message={lang === 'ta' ? 'பில்கள் ஏற்றப்படுகின்றன...' : 'Loading bills...'} />
      ) : filteredBills.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={FileText}
            title={lang === 'ta' ? 'பில்கள் எதுவும் இல்லை' : 'No bills found'}
            message={lang === 'ta' ? 'தேர்ந்தெடுத்த வடிப்பான்களில் பில்கள் எதுவும் இல்லை.' : 'No invoices matched your current filters.'}
          />
        </Card>
      ) : (
        <>
          {/* Mobile Card List (< md) */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredBills.map((b) => (
              <Card key={b.id} className="p-3.5 border border-gray-200 shadow-xs space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-black text-[#D31018] text-sm font-mono">{b.invoice_number}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-[#0B3B82] border border-blue-200">
                        {b.branch_name || 'Main Branch'}
                      </span>
                    </div>
                    <p className="font-bold text-gray-900 text-sm mt-1 truncate">{b.customer_name || 'Walk-in Customer'}</p>
                  </div>
                  <div className="text-right shrink-0">
                    {b.a4_verified ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>{lang === 'ta' ? 'சரிபார்க்கப்பட்டது' : 'Verified'}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        <Clock className="w-3 h-3 text-amber-500" />
                        <span>{lang === 'ta' ? 'நிலுவை' : 'Pending'}</span>
                      </span>
                    )}
                    <div className="text-[10px] text-gray-400 font-semibold mt-0.5">
                      {b.status === 'finalized' ? (lang === 'ta' ? 'முடிவுற்றது' : 'Finalized') : (lang === 'ta' ? 'ரத்தானது' : 'Cancelled')}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-gray-500 py-1.5 border-y border-gray-100 gap-2">
                  <span className="flex items-center gap-1 truncate">
                    <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    <span className="truncate">{formatDateTime(b.created_at)}</span>
                  </span>
                  <span className="flex items-center gap-1 font-semibold text-gray-700 shrink-0">
                    <User className="w-3 h-3 text-gray-400" />
                    <span>{b.salesperson_name || 'Staff'}</span>
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                  <div>
                    <span className="text-base font-black text-gray-900 font-mono block">{formatCurrency(b.grand_total)}</span>
                    <span className="text-[10px] font-bold uppercase text-gray-500">
                      {b.payment_method === 'pay_later' || b.payment_method === 'credit'
                        ? (b.due_amount === 0 ? (lang === 'ta' ? 'கடன் (அடைக்கப்பட்டது)' : 'Credit (Settled)') : `Credit (Due: ₹${b.due_amount ?? b.grand_total})`)
                        : (b.payment_method || 'CASH')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {(b.payment_method === 'pay_later' || b.payment_method === 'credit') && (b.due_amount > 0 || (b.due_amount === undefined && b.payment_status !== 'paid')) && (
                      <button
                        type="button"
                        onClick={() => openSettlementForBill(b)}
                        className="px-2.5 py-1.5 text-[11px] font-black rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 shadow-2xs cursor-pointer"
                      >
                        <DollarSign className="w-3 h-3" />
                        <span>{lang === 'ta' ? 'வசூல்' : 'Pay'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleView(b)}
                      className="px-2.5 py-1.5 rounded-xl bg-[#0B3B82] hover:bg-[#072B63] text-white text-xs font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{lang === 'ta' ? 'பார்வை' : 'View'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(b)}
                      className="p-1.5 rounded-xl bg-gray-100 hover:bg-blue-50 text-gray-700 cursor-pointer"
                      title="Download PDF"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    {b.status === 'finalized' && (
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(b)}
                        className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                        title={lang === 'ta' ? 'ரத்து செய்க' : 'Cancel Bill'}
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-xs text-left">
              <thead className="bg-[#0B3B82] text-white uppercase font-black tracking-wider">
                <tr>
                  <th className="py-3 px-4">{t('col_invoice_no')}</th>
                  <th className="py-3 px-4">{t('col_branch')}</th>
                  <th className="py-3 px-4">{t('customer')}</th>
                  <th className="py-3 px-4">{t('col_salesperson')}</th>
                  <th className="py-3 px-4">{t('col_date')}</th>
                  <th className="py-3 px-4 text-right">{t('col_amount')}</th>
                  <th className="py-3 px-4 text-center">{t('col_payment')}</th>
                  <th className="py-3 px-4 text-center">{lang === 'ta' ? 'சரிபார்ப்பு நிலை' : 'Invoice Status'}</th>
                  <th className="py-3 px-4 text-right">{t('col_action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-medium">
                {filteredBills.map((b) => (
                  <tr key={b.id} className="hover:bg-blue-50/40 transition-colors">
                    <td className="py-3 px-4 font-bold text-[#D31018]">
                      {b.invoice_number}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-[#0B3B82] border border-blue-200">
                        {b.branch_name || 'Main Branch'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900">
                      {b.customer_name || 'Walk-in Customer'}
                    </td>
                    <td className="py-3 px-4 text-gray-700 font-semibold">
                      {b.salesperson_name || 'Staff'}
                    </td>
                    <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                      {formatDateTime(b.created_at)}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-gray-900 font-mono">
                      {formatCurrency(b.grand_total)}
                    </td>
                    <td className="py-3 px-4 text-center">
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
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-gray-100 text-gray-800 border border-gray-200">
                          {b.payment_method ? b.payment_method.toUpperCase() : 'CASH'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex flex-col items-center gap-1">
                        {b.a4_verified ? (
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs"
                            title={lang === 'ta' ? `கிளை சரிபார்த்தவர்: ${b.a4_verified_by || 'Branch Admin'}` : `Verified by: ${b.a4_verified_by || 'Branch Admin'}`}
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>{lang === 'ta' ? 'சரிபார்க்கப்பட்டது' : 'Verified'}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-500" />
                            <span>{lang === 'ta' ? 'சரிபார்ப்பு நிலுவை' : 'Pending'}</span>
                          </span>
                        )}
                        <span className="text-[9px] text-gray-400 font-semibold">
                          {b.status === 'finalized' ? (lang === 'ta' ? 'முடிவுற்றது' : 'Finalized') : (lang === 'ta' ? 'ரத்தானது' : 'Cancelled')}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {(b.payment_method === 'pay_later' || b.payment_method === 'credit') && (b.due_amount > 0 || (b.due_amount === undefined && b.payment_status !== 'paid')) && (
                          <button
                            type="button"
                            onClick={() => openSettlementForBill(b)}
                            className="px-2.5 py-1 text-[11px] font-black rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 shadow-2xs transition-all cursor-pointer mr-1"
                            title={lang === 'ta' ? 'இந்த பில் நிலுவையை வசூலிக்க' : 'Settle this bill due'}
                          >
                            <DollarSign className="w-3 h-3" />
                            <span>{lang === 'ta' ? 'வசூல்' : 'Pay'}</span>
                          </button>
                        )}
                        <button
                          onClick={() => handleView(b)}
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-[#0B3B82] transition-colors cursor-pointer"
                          title={lang === 'ta' ? 'பார்வை' : 'View'}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDownload(b)}
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-gray-600 transition-colors cursor-pointer"
                          title="Download PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        {b.status === 'finalized' && (
                          <button
                            onClick={() => setConfirmCancel(b)}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 transition-colors cursor-pointer"
                            title={lang === 'ta' ? 'ரத்து செய்க' : 'Cancel Bill'}
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      {/* View Bill Modal */}
      <Modal isOpen={!!viewing} onClose={() => setViewing(null)} title={`Invoice ${viewing?.invoice_number || ''}`} size="2xl">
        {viewing && (
          <div className="space-y-4">
            {/* Branch Verification Status Banner */}
            {viewing.a4_verified ? (
              <div className="p-3 bg-emerald-50 rounded-2xl border-2 border-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-black text-xs text-emerald-950 flex items-center gap-1.5">
                      <span>{lang === 'ta' ? 'கிளை மேலாளரால் சரிபார்க்கப்பட்டது (Branch Verified)' : 'Invoice Verified by Branch Admin'}</span>
                    </div>
                    <div className="text-[11px] text-emerald-800 font-semibold mt-0.5">
                      {lang === 'ta'
                        ? `சரிபார்த்தவர்: ${viewing.a4_verified_by || 'Branch Admin'} | ${viewing.a4_verified_at ? formatDateTime(viewing.a4_verified_at) : ''}`
                        : `Verified by: ${viewing.a4_verified_by || 'Branch Admin'} on ${viewing.a4_verified_at ? formatDateTime(viewing.a4_verified_at) : ''}`}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-600 text-white shadow-xs self-start sm:self-auto">
                  ✓ {lang === 'ta' ? 'சரிபார்க்கப்பட்டது' : 'Verified'}
                </span>
              </div>
            ) : (
              <div className="p-3 bg-amber-50 rounded-2xl border-2 border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                    <Clock className="w-5 h-5 text-amber-700" />
                  </div>
                  <div>
                    <div className="font-black text-xs text-amber-950">
                      {lang === 'ta' ? 'கிளை சரிபார்ப்பு நிலுவையில் உள்ளது' : 'Pending Verification by Branch Admin'}
                    </div>
                    <div className="text-[11px] text-amber-800 font-medium mt-0.5">
                      {lang === 'ta'
                        ? 'கிளை மேலாளர் பில் சரிபார்த்தல் இன்னும் செய்யவில்லை'
                        : 'Branch manager has not verified / signed this invoice yet'}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-amber-500 text-white shadow-xs self-start sm:self-auto">
                  ⏳ {lang === 'ta' ? 'நிலுவை' : 'Pending'}
                </span>
              </div>
            )}

            {/* View Tab Switcher */}
            <div className="flex flex-wrap border-b border-gray-200 gap-2">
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
                <span>{lang === 'ta' ? 'வரி விலைப்பட்டியல் (A4 Invoice)' : 'Sales Invoice (A4)'}</span>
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
              /* Official A4 Tax Invoice View */
              <div className="space-y-3">
                {/* Editable Transport & Print Details Bar */}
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
                            {printMeta.dispatchedThrough || 'BIKE'} • {printMeta.destination || viewing.branch_name || 'COIMBATORE'}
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
                          <option value="vermicelli">R.Padmavathi & Co (Vermicelli / சேமியா)</option>
                          <option value="pasta">M.Ramachandran & Bror (Pasta / பாஸ்தா)</option>
                          <option value="ns">N.S. Muthiah & Sons - NS Asafoetida</option>
                        </select>
                      </div>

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

                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          {lang === 'ta' ? 'சேருமிடம் (Destination)' : 'Destination'}
                        </label>
                        <input
                          type="text"
                          value={printMeta.destination}
                          onChange={(e) => setPrintMeta({ ...printMeta, destination: e.target.value.toUpperCase() })}
                          placeholder="e.g. COIMBATORE"
                          className="w-full text-xs font-bold p-2 bg-gray-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#0B3B82] focus:bg-white transition-all uppercase"
                        />
                      </div>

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

                {/* Full A4 Tax Invoice Document Preview (Responsive A4 Fit on Mobile + Desktop) */}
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
                          {isNs && viewing.branch_name ? <span><b>Branch:</b> {viewing.branch_name} | </span> : ''}Ph: {ent.phone}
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
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-blue-50/50 rounded-xl border border-blue-100 text-xs">
                  <div>
                    <span className="text-gray-500 block">{lang === 'ta' ? 'கிளை' : 'Branch'}:</span>
                    <span className="font-bold text-[#0B3B82]">{viewing.branch_name || 'Main Branch'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">{lang === 'ta' ? 'வாடிக்கையாளர்' : 'Customer'}:</span>
                    <span className="font-bold text-gray-900">{viewing.customer_name}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">{lang === 'ta' ? 'விற்பனையாளர்' : 'Salesperson'}:</span>
                    <span className="font-bold text-gray-900">{viewing.salesperson_name || 'Staff'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">{lang === 'ta' ? 'தேதி' : 'Date'}:</span>
                    <span className="font-bold text-gray-900">{formatDateTime(viewing.created_at)}</span>
                  </div>
                </div>

                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-gray-50 text-gray-700 uppercase font-bold">
                      <tr>
                        <th className="px-4 py-2.5">{t('col_prod_name')}</th>
                        <th className="px-4 py-2.5 text-right">{t('col_quantity_sold')}</th>
                        <th className="px-4 py-2.5 text-right">{t('col_price')}</th>
                        <th className="px-4 py-2.5 text-right">{t('col_gst')}</th>
                        <th className="px-4 py-2.5 text-right">{t('col_total')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 font-medium">
                      {(viewing.items || []).map((item, idx) => (
                        <tr key={idx} className="hover:bg-gray-50">
                          <td className="px-4 py-2.5 font-bold text-gray-900">{item.product_name}</td>
                          <td className="px-4 py-2.5 text-right font-semibold">{item.quantity}</td>
                          <td className="px-4 py-2.5 text-right">{formatCurrency(item.unit_price)}</td>
                          <td className="px-4 py-2.5 text-right">{formatCurrency(item.gst_amount || 0)} ({item.gst_percentage != null && !isNaN(item.gst_percentage) ? item.gst_percentage : 0}%)</td>
                          <td className="px-4 py-2.5 text-right font-black font-mono">{formatCurrency(item.total || item.subtotal)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="p-3 bg-gray-50 rounded-xl space-y-1 text-xs">
                  <div className="flex justify-between text-gray-600">
                    <span>{t('bill_subtotal')}:</span>
                    <span>{formatCurrency(viewing.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>{t('col_gst')}:</span>
                    <span>{formatCurrency(viewing.gst_amount)}</span>
                  </div>
                  {Number(viewing.discount_amount) > 0 && (
                    <div className="flex justify-between text-emerald-600 font-bold">
                      <span>{t('bill_discount')}:</span>
                      <span>-{formatCurrency(viewing.discount_amount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-black text-sm text-[#D31018] pt-1.5 border-t border-gray-200">
                    <span>{t('bill_grand_total')}:</span>
                    <span>{formatCurrency(viewing.grand_total)}</span>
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

            {/* Action Buttons Bar: Responsive wrap on Mobile, Single Line on Desktop */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                disabled={!!actionLoading}
                onClick={async () => {
                  if (actionLoading) return
                  setActionLoading('download')
                  try {
                    try {
                      localStorage.setItem(`ns_print_meta_${viewing.id}`, JSON.stringify(printMeta))
                    } catch (e) {}
                    if (viewTab === 'thermal') {
                      await downloadThermalInvoiceImage(viewing, company, viewing.salesperson_name, printMeta)
                    } else {
                      await downloadInvoicePDF(viewing, company, viewing.salesperson_name, printMeta)
                    }
                  } finally {
                    setTimeout(() => setActionLoading(null), 600)
                  }
                }}
                className="flex-1 min-w-[140px] py-2.5 px-3 bg-[#D31018] hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer text-center disabled:opacity-50 disabled:cursor-not-allowed"
                title={viewTab === 'thermal' ? (lang === 'ta' ? 'Thermal படம் பதிவிறக்கு (PNG)' : 'Download Receipt Image (PNG)') : (lang === 'ta' ? 'Invoice PDF பதிவிறக்கு' : 'Download Invoice (PDF)')}
              >
                {actionLoading === 'download' ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin text-white" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {actionLoading === 'download'
                    ? (lang === 'ta' ? 'பதிவிறக்குகிறது...' : 'Downloading...')
                    : (viewTab === 'thermal'
                        ? (lang === 'ta' ? 'Thermal படம் (PNG)' : 'Download Receipt (PNG)')
                        : (lang === 'ta' ? 'Invoice பதிவிறக்கு (PDF)' : 'Download Invoice (PDF)'))}
                </span>
              </button>

              <button
                type="button"
                disabled={!!actionLoading}
                onClick={async () => {
                  if (actionLoading) return
                  setActionLoading('thermal_print')
                  try {
                    try {
                      localStorage.setItem(`ns_print_meta_${viewing.id}`, JSON.stringify(printMeta))
                    } catch (e) {}
                    await printThermalInvoice(viewing, company, viewing.salesperson_name, printMeta)
                  } finally {
                    setTimeout(() => setActionLoading(null), 1000)
                  }
                }}
                className="flex-1 min-w-[140px] py-2.5 px-3 bg-gray-800 hover:bg-black text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer text-center disabled:opacity-50 disabled:cursor-not-allowed"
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
                    : (lang === 'ta' ? 'Thermal Print' : 'Thermal Print (80mm)')}
                </span>
              </button>

              <button
                type="button"
                disabled={!!actionLoading}
                onClick={async () => {
                  if (actionLoading) return
                  setActionLoading('a4_print')
                  try {
                    try {
                      localStorage.setItem(`ns_print_meta_${viewing.id}`, JSON.stringify(printMeta))
                    } catch (e) {}
                    await printNormalInvoice(viewing, company, viewing.salesperson_name, printMeta)
                  } finally {
                    setTimeout(() => setActionLoading(null), 1000)
                  }
                }}
                className="flex-1 min-w-[140px] py-2.5 px-3 bg-[#0B3B82] hover:bg-[#072B63] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer text-center disabled:opacity-50 disabled:cursor-not-allowed"
                title="Print Full A4 Tax Invoice"
              >
                {actionLoading === 'a4_print' ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin text-white" />
                ) : (
                  <FileText className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {actionLoading === 'a4_print'
                    ? (lang === 'ta' ? 'அச்சிடப்படுகிறது...' : 'Printing...')
                    : (lang === 'ta' ? 'A4 Invoice அச்சிடு' : 'Print A4 Invoice')}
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

      {/* Cancel Confirm */}
      <ConfirmDialog
        isOpen={!!confirmCancel}
        onClose={() => setConfirmCancel(null)}
        onConfirm={handleCancel}
        title={lang === 'ta' ? 'பில்லை ரத்து செய்யவா?' : 'Cancel Bill?'}
        message={lang === 'ta' ? `பில் #${confirmCancel?.invoice_number}-ஐ ரத்து செய்ய விரும்புகிறீர்களா?` : `Are you sure you want to cancel Invoice #${confirmCancel?.invoice_number}?`}
        confirmLabel={lang === 'ta' ? 'ரத்து செய்' : 'Cancel Bill'}
        danger
      />

      {/* Clear All Invoices Confirm */}
      <ConfirmDialog
        isOpen={showClearConfirm}
        onClose={() => setShowClearConfirm(false)}
        onConfirm={async () => {
          setClearing(true)
          try {
            await clearAllInvoices()
            toast.success(lang === 'ta' ? 'அனைத்து பில்களும் வெற்றிகரமாக அழிக்கப்பட்டன' : 'All invoices cleared successfully')
            setShowClearConfirm(false)
            load()
          } catch (err) {
            toast.error(lang === 'ta' ? 'பில்களை நீக்குவதில் பிழை' : 'Failed to clear invoices')
          } finally {
            setClearing(false)
          }
        }}
        title={lang === 'ta' ? 'அனைத்து பில்களையும் நீக்கவா?' : 'Clear All Invoices?'}
        message={
          lang === 'ta'
            ? 'அனைத்து வாடிக்கையாளர் பில்கள், பொருட்கள் மற்றும் விற்பனை வரலாறுகள் முழுமையாக நீக்கப்படும். இந்த செயலை மாற்ற முடியாது.'
            : 'This will permanently delete all customer invoices, line items, and sale stock movements. This action cannot be undone.'
        }
        confirmLabel={clearing ? (lang === 'ta' ? 'நீக்கப்படுகிறது...' : 'Clearing...') : (lang === 'ta' ? 'முழுமையாக நீக்கு' : 'Clear All')}
        danger
      />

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
        salespersonName={profile?.full_name || profile?.email || 'Admin'}
        lang={lang}
        onSettled={() => {
          load()
        }}
        toast={toast}
      />
    </div>
  )
}
