import { useState, useEffect, useMemo } from 'react'
import {
  IndianRupee, ShoppingCart, Users, Store, ArrowRight,
  TrendingUp, GitBranch, Receipt, Plus, Clock, Banknote,
  QrCode, Landmark, CreditCard, CheckCircle2, Package,
  ArrowUpRight, ArrowDownRight, Calendar, RefreshCw, AlertTriangle,
  Wallet, Layers, Sparkles, FileCheck2
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { getBranchAnalytics } from '../../services/branchService'
import { getBranchSalespersons } from '../../services/authService'
import { extractInvoicePaymentDetails } from '../../services/billingService'
import { getStockInventory, getStockMovements } from '../../services/stockService'
import { getCustomers } from '../../services/customerService'
import { PayLaterSettlementModal } from '../../components/billing/PayLaterSettlementModal'
import { StatCard } from '../../components/dashboard/StatCard'
import { Card, CardHeader, CardBody } from '../../components/common/Card'
import { InlineLoader } from '../../components/common/Spinner'
import { Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { formatCurrency, formatDateTime } from '../../utils/format'

const formatLocalYMD = (d = new Date()) => {
  if (!d || isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function BranchDashboard() {
  const { profile, branchId, branchName, branchCode } = useAuth()
  const { t, lang } = useLanguage()
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [analytics, setAnalytics] = useState(null)
  const [salespersons, setSalespersons] = useState([])
  const [stockInventory, setStockInventory] = useState(null)
  const [stockMovements, setStockMovements] = useState([])
  const [customers, setCustomers] = useState([])
  const [showSettlementModal, setShowSettlementModal] = useState(false)

  // Today & Date Selection
  const todayYMD = useMemo(() => formatLocalYMD(new Date()), [])
  const yesterdayYMD = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    return formatLocalYMD(d)
  }, [])
  const [selectedDate, setSelectedDate] = useState(() => formatLocalYMD(new Date()))

  const currentBranchId = branchId || profile?.branch_id || (branchCode === 'CBE' || profile?.branch_code === 'CBE' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' : 'c9568dd2-9810-4b09-9917-438f6413d315')
  const displayBranch = (branchName && branchName !== 'Branch' && branchName !== 'Branch branch')
    ? branchName
    : (profile?.branch_name && profile.branch_name !== 'Branch' && profile.branch_name !== 'Branch branch'
        ? profile.branch_name
        : (currentBranchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'Coimbatore' : 'Madurai'))
  const displayCode = (branchCode && branchCode !== 'Branch')
    ? branchCode
    : (profile?.branch_code || (displayBranch === 'Coimbatore' ? 'CBE' : 'MDU'))

  const loadData = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true)
    else setLoading(true)

    try {
      const [branchData, spList, stockData, stockMovs, custList] = await Promise.all([
        getBranchAnalytics(currentBranchId),
        getBranchSalespersons(currentBranchId),
        getStockInventory({ branchId: currentBranchId }).catch(() => null),
        getStockMovements({ branchId: currentBranchId, limit: 150 }).catch(() => []),
        getCustomers(null, '', currentBranchId).catch(() => [])
      ])
      setAnalytics(branchData)
      setSalespersons(spList || [])
      setStockInventory(stockData)
      setStockMovements(stockMovs || [])
      setCustomers(custList || [])
    } catch (err) {
      console.error('Failed to load branch dashboard:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [currentBranchId])

  // Real-time synchronization listeners
  useEffect(() => {
    const handleSync = () => loadData(true)
    window.addEventListener('ns_local_invoice_created', handleSync)
    window.addEventListener('ns_paylater_settled', handleSync)
    window.addEventListener('ns_stock_updated', handleSync)
    return () => {
      window.removeEventListener('ns_local_invoice_created', handleSync)
      window.removeEventListener('ns_paylater_settled', handleSync)
      window.removeEventListener('ns_stock_updated', handleSync)
    }
  }, [currentBranchId])

  const invoices = analytics?.invoices || []
  const activeSpCount = salespersons.filter(s => s.is_active).length

  // Invoices filtered by selected date
  const dayInvoices = useMemo(() => {
    return invoices.filter(inv => {
      if (!inv.created_at) return false
      const invDate = formatLocalYMD(new Date(inv.created_at))
      const strDate = typeof inv.created_at === 'string' ? inv.created_at.slice(0, 10) : ''
      return invDate === selectedDate || strDate === selectedDate
    })
  }, [invoices, selectedDate])

  // Payment Breakdown for selected date (Cash, UPI, NEFT, Cheque, Credit)
  const dayBreakdown = useMemo(() => {
    let totalSales = 0
    let cash = { amount: 0, count: 0 }
    let upi = { amount: 0, count: 0 }
    let neft = { amount: 0, count: 0 }
    let cheque = { amount: 0, count: 0 }
    let credit = { amount: 0, count: 0 }

    dayInvoices.forEach(inv => {
      const amt = Number(inv.grand_total) || 0
      totalSales += amt
      let pm = (inv.payment_method || 'cash').toLowerCase()
      if (inv.notes && inv.notes.includes('[PAYMENT_METHOD:neft]')) pm = 'neft'
      if (inv.notes && inv.notes.includes('[PAYMENT_METHOD:cheque]')) pm = 'cheque'
      if (inv.notes && inv.notes.includes('[PAYMENT_METHOD:pay_later]')) pm = 'credit'

      if (pm === 'cash') {
        cash.amount += amt
        cash.count++
      } else if (pm === 'upi') {
        upi.amount += amt
        upi.count++
      } else if (pm === 'neft' || pm === 'card') {
        neft.amount += amt
        neft.count++
      } else if (pm === 'cheque') {
        cheque.amount += amt
        cheque.count++
      } else if (pm === 'credit' || pm === 'pay_later') {
        credit.amount += amt
        credit.count++
      } else {
        cash.amount += amt
        cash.count++
      }
    })

    return { totalSales, totalBills: dayInvoices.length, cash, upi, neft, cheque, credit }
  }, [dayInvoices])

  // Old Credit Settled / Recovered on Selected Date
  const creditRecovery = useMemo(() => {
    let recoveredAmount = 0
    let settlementsCount = 0
    let fullyClosedCount = 0
    let totalPendingDue = 0
    let pendingBillsCount = 0
    const channelMap = { cash: 0, upi: 0, cheque: 0 }
    const seenReceipts = new Set()

    invoices.forEach(inv => {
      const details = extractInvoicePaymentDetails(inv)
      const isCredit = inv.payment_method === 'credit' || inv.payment_method === 'pay_later'

      if (isCredit) {
        if (details.dueAmount > 0) {
          totalPendingDue += details.dueAmount
          pendingBillsCount++
        }
      }

      let invoiceSettledOnDay = false
      if (details.settlements && details.settlements.length > 0) {
        details.settlements.forEach(s => {
          const sDate = s.date ? formatLocalYMD(new Date(s.date)) : ''
          if (sDate === selectedDate) {
            const receiptKey = s.receipt_number || `${inv.id}_${sDate}_${s.amount_paid}`
            if (!seenReceipts.has(receiptKey)) {
              seenReceipts.add(receiptKey)
              const amt = Number(s.amount_paid || s.amount) || 0
              recoveredAmount += amt
              settlementsCount++
              const method = (s.payment_method || 'cash').toLowerCase()
              channelMap[method] = (channelMap[method] || 0) + amt
              invoiceSettledOnDay = true
            }
          }
        })
      }

      if (isCredit && invoiceSettledOnDay && details.dueAmount === 0) {
        fullyClosedCount++
      }
    })

    // Also parse local settlement history for any unsynced receipts
    try {
      const raw = localStorage.getItem('ns_settlement_receipts')
      const localReceipts = raw ? JSON.parse(raw) : []
      localReceipts.forEach(r => {
        const rDate = r.date ? formatLocalYMD(new Date(r.date)) : ''
        if (rDate === selectedDate) {
          if (!seenReceipts.has(r.receipt_number)) {
            seenReceipts.add(r.receipt_number)
            const amt = Number(r.total_collected || r.amount) || 0
            recoveredAmount += amt
            settlementsCount++
            const method = (r.payment_method || 'cash').toLowerCase()
            channelMap[method] = (channelMap[method] || 0) + amt
          }
        }
      })
    } catch (e) {}

    return {
      recoveredAmount,
      settlementsCount,
      fullyClosedCount,
      totalPendingDue,
      pendingBillsCount,
      channelMap
    }
  }, [invoices, selectedDate])

  // Stock Activity on Selected Date
  const dayStockActivity = useMemo(() => {
    let totalUnitsSold = 0
    const productMap = {}

    dayInvoices.forEach(inv => {
      (inv.ns_invoice_items || []).forEach(it => {
        const qty = Number(it.quantity) || 0
        const total = Number(it.total) || 0
        totalUnitsSold += qty
        const pName = it.product_name || 'Item'
        if (!productMap[pName]) {
          productMap[pName] = { name: pName, quantity: 0, revenue: 0 }
        }
        productMap[pName].quantity += qty
        productMap[pName].revenue += total
      })
    })

    const topProductsToday = Object.values(productMap).sort((a, b) => b.quantity - a.quantity)

    let inwardUnitsToday = 0
    stockMovements.forEach(m => {
      const mDate = m.created_at ? formatLocalYMD(new Date(m.created_at)) : ''
      if (mDate === selectedDate && m.movement_type === 'inward') {
        inwardUnitsToday += Number(m.quantity) || 0
      }
    })

    return {
      totalUnitsSold,
      distinctProductsCount: topProductsToday.length,
      topProductsToday,
      inwardUnitsToday
    }
  }, [dayInvoices, stockMovements, selectedDate])

  const isToday = selectedDate === todayYMD
  const isYesterday = selectedDate === yesterdayYMD

  if (loading && !analytics) {
    return <InlineLoader message={lang === 'ta' ? 'கிளை தகவல்கள் ஏற்றப்படுகின்றன...' : 'Loading branch dashboard...'} />
  }

  return (
    <div className="space-y-6">
      {/* 1. Branch Banner with Date Switcher */}
      <div className="bg-gradient-to-r from-[#0B3B82] via-[#072B63] to-[#041738] rounded-3xl p-5 sm:p-6 text-white shadow-xl border-b-4 border-[#D31018] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-amber-400 text-amber-950 font-black text-xs uppercase mb-1.5">
            <GitBranch className="w-3.5 h-3.5" />
            {displayBranch} {displayCode && `(${displayCode})`}
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
            <span>{lang === 'ta' ? 'கிளை மேலாளர் முகப்பு' : 'Branch Manager Portal'}</span>
            {refreshing && <RefreshCw className="w-4 h-4 animate-spin text-amber-300" />}
          </h2>
          <p className="text-xs text-blue-200 mt-0.5">
            {lang === 'ta'
              ? 'தினசரி விற்பனை, பணம் முறைகள், பழைய கடன் வசூல் மற்றும் ஸ்டாக் நிலவரம்'
              : 'Daily counter sales, payment modes, old credit recoveries, and stock tracking'}
          </p>
        </div>

        {/* Date Filter Bar & Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="bg-white/10 backdrop-blur-md p-1.5 rounded-2xl border border-white/20 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedDate(todayYMD)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                isToday
                  ? 'bg-amber-400 text-amber-950 shadow-sm'
                  : 'text-white/80 hover:bg-white/15'
              }`}
            >
              {lang === 'ta' ? 'இன்று' : 'Today'}
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(yesterdayYMD)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                isYesterday
                  ? 'bg-amber-400 text-amber-950 shadow-sm'
                  : 'text-white/80 hover:bg-white/15'
              }`}
            >
              {lang === 'ta' ? 'நேற்று' : 'Yesterday'}
            </button>
            <div className="relative flex items-center pl-1 border-l border-white/20">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="bg-transparent text-white text-xs font-bold px-2 py-1 focus:outline-none cursor-pointer [color-scheme:dark]"
                title={lang === 'ta' ? 'தேதி தேர்வு செய்க' : 'Select Date'}
              />
            </div>
          </div>

          <Button
            onClick={() => loadData(true)}
            className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/20"
            title={lang === 'ta' ? 'புதுப்பிக்க' : 'Refresh'}
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </Button>

          <Link
            to="/branch/new-bill"
            className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-amber-950 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md transition-all"
          >
            <Store className="w-4 h-4" />
            <span>{t('nav_new_bill')}</span>
          </Link>
        </div>
      </div>

      {/* 2. Today's Performance Header Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <div className={`w-2.5 h-2.5 rounded-full ${isToday ? 'bg-emerald-500 animate-pulse' : 'bg-[#0B3B82]'}`} />
          <h3 className="font-black text-gray-900 text-base flex items-center gap-2">
            <span>
              {isToday
                ? (lang === 'ta' ? 'இன்றைய விற்பனை & வசூல் நிலவரம்' : "Today's Sales & Collection Status")
                : (lang === 'ta' ? `தேதி (${selectedDate}) விற்பனை நிலவரம்` : `Sales Status for (${selectedDate})`)}
            </span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-[#0B3B82] font-black">
              {isToday ? (lang === 'ta' ? 'இன்று' : 'Today') : selectedDate}
            </span>
          </h3>
        </div>
        <span className="text-xs text-gray-500 font-medium">
          {lang === 'ta' ? 'பணம் வாரியான விற்பனைத் தொகை மற்றும் பழைய கடன் வசூல்' : 'Payment breakdown and credit collections'}
        </span>
      </div>

      {/* 3. Sales Breakdown Grid: Total Sales + Cash, UPI, NEFT, Cheque, Credit */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
        {/* Card 1: Total Day Sales (Hero) */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-[#0B3B82] via-[#092B60] to-[#051A3B] text-white border-2 border-[#0B3B82] shadow-md flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -right-4 -bottom-4 text-white/5 pointer-events-none">
            <IndianRupee className="w-24 h-24" />
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                {isToday ? (lang === 'ta' ? 'இன்றைய மொத்த விற்பனை' : "Today's Total Sales") : (lang === 'ta' ? 'அன்றைய மொத்த விற்பனை' : 'Day Total Sales')}
              </span>
              <span className="p-1.5 rounded-lg bg-white/10 text-amber-300">
                <IndianRupee className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl font-black text-white tracking-tight">
              {formatCurrency(dayBreakdown.totalSales)}
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between text-xs text-blue-200">
            <span className="font-bold">{dayBreakdown.totalBills} {t('bills_count_label')}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400 text-amber-950 font-black">100%</span>
          </div>
        </div>

        {/* Card 2: CASH (ரொக்கம்) */}
        <div className="p-4 rounded-2xl bg-emerald-50/70 border-2 border-emerald-300 text-emerald-950 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                {lang === 'ta' ? 'ரொக்கம் (CASH)' : 'CASH'}
              </span>
              <div className="p-1.5 rounded-lg bg-emerald-600 text-white">
                <Banknote className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-black text-emerald-900 tracking-tight">
              {formatCurrency(dayBreakdown.cash.amount)}
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-emerald-200/80 flex items-center justify-between text-xs text-emerald-800 font-bold">
            <span>{dayBreakdown.cash.count} {lang === 'ta' ? 'பில்கள்' : 'Bills'}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-200 text-emerald-900 font-black">
              {dayBreakdown.totalSales > 0 ? Math.round((dayBreakdown.cash.amount / dayBreakdown.totalSales) * 100) : 0}%
            </span>
          </div>
        </div>

        {/* Card 3: UPI / QR (யூபிஐ) */}
        <div className="p-4 rounded-2xl bg-purple-50/70 border-2 border-purple-300 text-purple-950 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                {lang === 'ta' ? 'யூபிஐ (UPI / QR)' : 'UPI / QR'}
              </span>
              <div className="p-1.5 rounded-lg bg-purple-600 text-white">
                <QrCode className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-black text-purple-900 tracking-tight">
              {formatCurrency(dayBreakdown.upi.amount)}
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-purple-200/80 flex items-center justify-between text-xs text-purple-800 font-bold">
            <span>{dayBreakdown.upi.count} {lang === 'ta' ? 'பில்கள்' : 'Bills'}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-200 text-purple-900 font-black">
              {dayBreakdown.totalSales > 0 ? Math.round((dayBreakdown.upi.amount / dayBreakdown.totalSales) * 100) : 0}%
            </span>
          </div>
        </div>

        {/* Card 4: NEFT (வங்கி பரிமாற்றம்) */}
        <div className="p-4 rounded-2xl bg-indigo-50/70 border-2 border-indigo-300 text-indigo-950 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-800">
                {lang === 'ta' ? 'வங்கி (NEFT)' : 'NEFT'}
              </span>
              <div className="p-1.5 rounded-lg bg-indigo-600 text-white">
                <Landmark className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-black text-indigo-900 tracking-tight">
              {formatCurrency(dayBreakdown.neft.amount)}
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-indigo-200/80 flex items-center justify-between text-xs text-indigo-800 font-bold">
            <span>{dayBreakdown.neft.count} {lang === 'ta' ? 'பில்கள்' : 'Bills'}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-200 text-indigo-900 font-black">
              {dayBreakdown.totalSales > 0 ? Math.round((dayBreakdown.neft.amount / dayBreakdown.totalSales) * 100) : 0}%
            </span>
          </div>
        </div>

        {/* Card 5: CHEQUE (காசோலை) */}
        <div className="p-4 rounded-2xl bg-sky-50/70 border-2 border-sky-300 text-sky-950 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-sky-800">
                {lang === 'ta' ? 'காசோலை (CHEQUE)' : 'CHEQUE'}
              </span>
              <div className="p-1.5 rounded-lg bg-sky-600 text-white">
                <FileCheck2 className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-black text-sky-900 tracking-tight">
              {formatCurrency(dayBreakdown.cheque.amount)}
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-sky-200/80 flex items-center justify-between text-xs text-sky-800 font-bold">
            <span>{dayBreakdown.cheque.count} {lang === 'ta' ? 'பில்கள்' : 'Bills'}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-200 text-sky-900 font-black">
              {dayBreakdown.totalSales > 0 ? Math.round((dayBreakdown.cheque.amount / dayBreakdown.totalSales) * 100) : 0}%
            </span>
          </div>
        </div>

        {/* Card 6: CREDIT (கடன்) */}
        <div className="p-4 rounded-2xl bg-amber-50/80 border-2 border-amber-300 text-amber-950 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                {lang === 'ta' ? 'கடன் (CREDIT)' : 'CREDIT'}
              </span>
              <div className="p-1.5 rounded-lg bg-amber-600 text-white">
                <CreditCard className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-black text-amber-900 tracking-tight">
              {formatCurrency(dayBreakdown.credit.amount)}
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-amber-200/80 flex items-center justify-between text-xs text-amber-800 font-bold">
            <span>{dayBreakdown.credit.count} {lang === 'ta' ? 'பில்கள்' : 'Bills'}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 font-black">
              {dayBreakdown.totalSales > 0 ? Math.round((dayBreakdown.credit.amount / dayBreakdown.totalSales) * 100) : 0}%
            </span>
          </div>
        </div>
      </div>

      {/* 4. Two Major Feature Blocks: Old Credit Recovered & Stock Activity Today */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        
        {/* Block A: Old Credit Recovered & Closed Bills Today */}
        <div className="p-5 rounded-2xl bg-white border-2 border-emerald-300 shadow-sm flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-28 h-28 bg-emerald-100/50 rounded-full blur-2xl pointer-events-none" />
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-600 text-white">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-black text-sm text-gray-900">
                    {lang === 'ta' ? 'பழைய கடன் வசூல் (Old Credit Settled)' : 'Old Credit Settled & Closed'}
                  </h4>
                  <p className="text-[11px] text-gray-500">
                    {lang === 'ta' ? 'இன்று வசூலான பழைய கடன் நிலுவை மற்றும் அடைக்கப்பட்ட பில்கள்' : 'Credit recoveries and fully settled invoices for this day'}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => setShowSettlementModal(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs py-1.5 px-3 rounded-xl shadow-xs flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'ta' ? 'நிலுவை வசூல்' : 'Settle Credit'}</span>
              </Button>
            </div>

            {/* Recovery Highlights */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 my-4">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-[10px] uppercase font-black text-emerald-800 block mb-0.5">
                  {lang === 'ta' ? 'இன்று வசூலான தொகை' : 'Collected Today'}
                </span>
                <span className="text-xl font-black text-emerald-900">
                  {formatCurrency(creditRecovery.recoveredAmount)}
                </span>
                <span className="text-[10px] text-emerald-700 block mt-0.5 font-bold">
                  {creditRecovery.settlementsCount} {lang === 'ta' ? 'வசூல் ரசீதுகள்' : 'Settlements'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <span className="text-[10px] uppercase font-black text-blue-800 block mb-0.5">
                  {lang === 'ta' ? 'முழுதும் முடிந்தவை' : 'Fully Closed Bills'}
                </span>
                <span className="text-xl font-black text-[#0B3B82] flex items-center gap-1">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 inline" />
                  {creditRecovery.fullyClosedCount}
                </span>
                <span className="text-[10px] text-blue-700 block mt-0.5 font-bold">
                  {lang === 'ta' ? 'கடன் பூஜ்ஜியம் ஆனது' : 'Due cleared to ₹0'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 col-span-2 sm:col-span-1">
                <span className="text-[10px] uppercase font-black text-amber-800 block mb-0.5">
                  {lang === 'ta' ? 'மீதமுள்ள மொத்த கடன்' : 'Total Pending Credit'}
                </span>
                <span className="text-xl font-black text-amber-900">
                  {formatCurrency(creditRecovery.totalPendingDue)}
                </span>
                <span className="text-[10px] text-amber-700 block mt-0.5 font-bold">
                  {creditRecovery.pendingBillsCount} {lang === 'ta' ? 'நிலுவை பில்கள்' : 'Open Credit Bills'}
                </span>
              </div>
            </div>

            {/* Mini Channels Details */}
            <div className="p-2.5 bg-gray-50 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-gray-500">
                {lang === 'ta' ? 'வசூல் முறை விவரம்:' : 'Collection Mode Split:'}
              </span>
              <div className="flex items-center gap-3 font-bold">
                <span className="text-emerald-700">Cash: {formatCurrency(creditRecovery.channelMap.cash || 0)}</span>
                <span className="text-purple-700">UPI: {formatCurrency(creditRecovery.channelMap.upi || 0)}</span>
                <span className="text-sky-700">Cheque: {formatCurrency(creditRecovery.channelMap.cheque || 0)}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
            <span className="text-gray-500">
              {lang === 'ta' ? 'கடன் பில்களை முழுமையாக நிர்வகிக்க:' : 'Review credit ledger:'}
            </span>
            <Link
              to="/branch/bills"
              className="font-bold text-[#0B3B82] hover:text-[#072B63] flex items-center gap-1 underline"
            >
              <span>{lang === 'ta' ? 'அனைத்து கடன் பில்கள்' : 'View Credit Bills'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Block B: Stock Movement & Sold Today */}
        <div className="p-5 rounded-2xl bg-white border-2 border-blue-200 shadow-sm flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-28 h-28 bg-blue-100/50 rounded-full blur-2xl pointer-events-none" />
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[#0B3B82] text-white">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-black text-sm text-gray-900">
                    {lang === 'ta' ? 'இன்றைய ஸ்டாக் நிலவரம் (Stock Today)' : 'Stock Sold & Inventory Today'}
                  </h4>
                  <p className="text-[11px] text-gray-500">
                    {lang === 'ta' ? 'இன்று விற்ற பொருட்களின் எண்ணிக்கை & கிளை இருப்பு' : 'Units dispatched in billing and current branch stock'}
                  </p>
                </div>
              </div>
              <Link
                to="/branch/stock"
                className="text-xs font-black text-[#D31018] hover:text-red-700 flex items-center gap-1"
              >
                <span>{lang === 'ta' ? 'ஸ்டாக் பக்கத்திற்கு' : 'Stock Page'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Stock Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 my-4">
              <div className="p-3 rounded-xl bg-red-50 border border-red-200">
                <span className="text-[10px] uppercase font-black text-red-800 block mb-0.5">
                  {lang === 'ta' ? 'இன்று விற்ற ஸ்டாக்' : 'Units Sold Today'}
                </span>
                <span className="text-xl font-black text-[#D31018] flex items-center gap-1">
                  <ArrowDownRight className="w-5 h-5 inline" />
                  {dayStockActivity.totalUnitsSold}
                </span>
                <span className="text-[10px] text-red-700 block mt-0.5 font-bold">
                  {dayStockActivity.distinctProductsCount} {lang === 'ta' ? 'பொருட்கள்' : 'Items'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-[10px] uppercase font-black text-emerald-800 block mb-0.5">
                  {lang === 'ta' ? 'வந்த ஸ்டாக் (Inward)' : 'Inward Received'}
                </span>
                <span className="text-xl font-black text-emerald-700 flex items-center gap-1">
                  <ArrowUpRight className="w-5 h-5 inline" />
                  +{dayStockActivity.inwardUnitsToday}
                </span>
                <span className="text-[10px] text-emerald-600 block mt-0.5 font-bold">
                  {lang === 'ta' ? 'இன்று வரவு' : 'Received today'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 col-span-2 sm:col-span-1">
                <span className="text-[10px] uppercase font-black text-blue-800 block mb-0.5">
                  {lang === 'ta' ? 'கிளை இருப்பு (Stock)' : 'Branch Stock Qty'}
                </span>
                <span className="text-xl font-black text-[#0B3B82]">
                  {stockInventory?.summary?.totalStockQty ?? 0}
                </span>
                <span className="text-[10px] text-amber-700 block mt-0.5 font-bold">
                  {stockInventory?.summary?.lowStockCount ?? 0} {lang === 'ta' ? 'குறைந்த இருப்பு' : 'Low stock items'}
                </span>
              </div>
            </div>

            {/* Top Products Sold Today Mini-List */}
            <div>
              <span className="text-[11px] font-bold text-gray-500 block mb-1.5">
                {lang === 'ta' ? 'இன்று அதிகம் விற்ற பொருட்கள்:' : "Today's Top Sold Items:"}
              </span>
              {dayStockActivity.topProductsToday.length === 0 ? (
                <p className="text-xs text-gray-400 py-3 text-center bg-gray-50 rounded-xl">
                  {lang === 'ta' ? 'இன்று இன்னும் பொருட்கள் விற்கப்படவில்லை.' : 'No stock dispatched today yet.'}
                </p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {dayStockActivity.topProductsToday.slice(0, 4).map((p, idx) => (
                    <div key={idx} className="p-2 bg-gray-50 rounded-xl flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-100 text-[#0B3B82] font-black text-[10px] flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-gray-900">{p.name}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-black text-[#D31018]">{p.quantity} units</span>
                        <span className="text-[10px] text-gray-400 block font-medium">{formatCurrency(p.revenue)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
            <span className="text-gray-500">
              {lang === 'ta' ? 'முழுமையான ஸ்டாக் விவரங்கள் காண:' : 'View detailed stock list:'}
            </span>
            <Link
              to="/branch/stock"
              className="font-bold text-[#D31018] hover:text-red-700 flex items-center gap-1 underline"
            >
              <span>{lang === 'ta' ? 'கிளை ஸ்டாக் பார்க்க' : 'Manage Stock'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

      </div>

      {/* 5. Quick Actions & Recent Bills */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left 2 Cols: Recent Branch Invoices */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader className="flex items-center justify-between">
              <h3 className="font-semibold text-navy-900">{t('dash_recent_invoices')}</h3>
              <Link to="/branch/bills" className="text-xs text-[#D31018] hover:text-red-700 font-bold">
                {t('dash_view_all_bills')}
              </Link>
            </CardHeader>
            <CardBody className="p-0">
              {invoices.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">{t('dash_no_bills_yet')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-gray-100 text-gray-700 uppercase font-black">
                      <tr>
                        <th className="px-4 py-3">{t('col_invoice_no')}</th>
                        <th className="px-4 py-3">{t('customer')}</th>
                        <th className="px-4 py-3">{t('col_date')}</th>
                        <th className="px-4 py-3 text-right">{t('col_amount')}</th>
                        <th className="px-4 py-3 text-center">{t('col_payment')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 font-medium">
                      {invoices.slice(0, 6).map((b) => (
                        <tr key={b.id} className="hover:bg-blue-50/50">
                          <td className="px-4 py-3 font-bold text-[#D31018]">{b.invoice_number}</td>
                          <td className="px-4 py-3 font-bold text-gray-900">{b.customer_name}</td>
                          <td className="px-4 py-3 text-gray-500">{formatDateTime(b.created_at)}</td>
                          <td className="px-4 py-3 text-right font-black text-gray-900">{formatCurrency(b.grand_total)}</td>
                          <td className="px-4 py-3 text-center">
                            <Badge variant={b.payment_method === 'cash' ? 'success' : b.payment_method === 'upi' ? 'primary' : b.payment_method === 'cheque' ? 'info' : 'warning'}>
                              {b.payment_method ? (b.payment_method === 'pay_later' ? 'CREDIT' : b.payment_method.toUpperCase()) : 'CASH'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right Col: Branch Team Quick List */}
        <div>
          <Card className="p-5">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-gray-100">
              <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#0B3B82]" />
                {lang === 'ta' ? 'கிளை விற்பனையாளர்கள்' : 'Branch Salespersons'}
              </h3>
              <Link to="/branch/salespersons" className="text-xs text-[#D31018] font-bold">
                + {lang === 'ta' ? 'சேர்க்க' : 'Add'}
              </Link>
            </div>

            {salespersons.length === 0 ? (
              <div className="text-center py-6 text-xs text-gray-400">
                <p>{lang === 'ta' ? 'விற்பனையாளர்கள் இன்னும் சேர்க்கப்படவில்லை' : 'No salespersons added yet.'}</p>
                <Link
                  to="/branch/salespersons"
                  className="mt-2 inline-block text-xs font-bold text-[#0B3B82] underline"
                >
                  {lang === 'ta' ? 'விற்பனையாளரைச் சேர்க்க தொடவும்' : 'Click here to add first salesperson'}
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {salespersons.slice(0, 5).map((s) => (
                  <div key={s.id} className="p-2.5 bg-gray-50 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-gray-900">{s.full_name}</p>
                      <p className="text-[10px] text-gray-400">ID: {s.login_id || s.phone || 'Counter'}</p>
                    </div>
                    <Badge variant={s.is_active ? 'success' : 'error'}>
                      {s.is_active ? t('status_active') : t('status_inactive')}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

      </div>

      {/* Credit Settlement Modal Triggered From Dashboard */}
      {showSettlementModal && (
        <PayLaterSettlementModal
          isOpen={showSettlementModal}
          onClose={() => setShowSettlementModal(false)}
          branchId={currentBranchId}
          branchName={displayBranch}
          salespersonName={profile?.full_name || 'Branch Manager'}
          customers={customers}
          onSettlementSuccess={() => {
            loadData(true)
            setShowSettlementModal(false)
          }}
        />
      )}
    </div>
  )
}
