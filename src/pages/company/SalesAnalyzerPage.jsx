import { useState, useEffect, useMemo } from 'react'
import {
  BarChart3, IndianRupee, Users, ShoppingCart, TrendingUp, Calendar,
  Download, Filter, Award, CreditCard, Wallet, Smartphone, ArrowUpRight,
  Clock, GitBranch, RefreshCw, ChevronDown, Building2, Landmark, FileCheck2,
  CheckCircle2, X, Eye, Layers
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { getBranches } from '../../services/branchService'
import { getCompanyUsers } from '../../services/companyService'
import { getSalesAnalysis, exportSalesAnalysisCSV } from '../../services/analyzerService'
import { Card, CardHeader, CardBody } from '../../components/common/Card'
import { StatCard } from '../../components/dashboard/StatCard'
import { InlineLoader } from '../../components/common/Spinner'
import { Badge } from '../../components/common/Badge'
import { formatCurrency, formatDateTime } from '../../utils/format'
import nsLogo from '../../assets/ns-logo.png'

export function SalesAnalyzerPage() {
  const { profile } = useAuth()
  const { t, lang } = useLanguage()

  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [branches, setBranches] = useState([])
  const [salespersonsList, setSalespersonsList] = useState([])
  const [branchViewMode, setBranchViewMode] = useState('table') // 'table' | 'cards'

  // Filters
  const [dateRange, setDateRange] = useState('today') // 'today' | 'yesterday' | '7days' | 'month' | 'all' | 'custom'
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [selectedBranch, setSelectedBranch] = useState('all')
  const [selectedSalesperson, setSelectedSalesperson] = useState('all')
  const [selectedPayment, setSelectedPayment] = useState('all')

  const currentBranchObj = useMemo(() => {
    if (!selectedBranch || selectedBranch === 'all') return null
    return branches.find(b => b.id === selectedBranch)
  }, [selectedBranch, branches])

  // Load initial dropdowns
  useEffect(() => {
    async function loadMeta() {
      try {
        const [b, u] = await Promise.all([
          getBranches(),
          getCompanyUsers()
        ])
        setBranches(b || [])
        // Only billing operators (salespersons) - strictly exclude company_admin and branch_admin
        setSalespersonsList((u || []).filter(user => user.role === 'billing_operator'))
      } catch (e) {
        console.error('Failed to load metadata', e)
      }
    }
    loadMeta()
  }, [])

  // Filter salespersons by selected branch
  const filteredSalespersons = useMemo(() => {
    const list = salespersonsList.filter(user => user.role === 'billing_operator')
    if (!selectedBranch || selectedBranch === 'all') {
      return list
    }
    return list.filter(sp => sp.branch_id === selectedBranch)
  }, [salespersonsList, selectedBranch])

  // Reset selected salesperson to 'all' if chosen salesperson does not belong to the selected branch
  useEffect(() => {
    if (selectedBranch !== 'all' && selectedSalesperson !== 'all') {
      const exists = filteredSalespersons.some(sp => sp.id === selectedSalesperson)
      if (!exists) {
        setSelectedSalesperson('all')
      }
    }
  }, [selectedBranch, filteredSalespersons, selectedSalesperson])

  // Calculate dates based on preset
  const { startDate, endDate } = useMemo(() => {
    const now = new Date()
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString()

    if (dateRange === 'today') {
      return { startDate: todayStart, endDate: todayEnd }
    }
    if (dateRange === 'yesterday') {
      const yStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toISOString()
      const yEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999).toISOString()
      return { startDate: yStart, endDate: yEnd }
    }
    if (dateRange === '7days') {
      const d7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
      return { startDate: d7, endDate: todayEnd }
    }
    if (dateRange === 'month') {
      const mStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
      return { startDate: mStart, endDate: todayEnd }
    }
    if (dateRange === 'custom') {
      return {
        startDate: customStart ? new Date(customStart).toISOString() : null,
        endDate: customEnd ? new Date(customEnd + 'T23:59:59').toISOString() : null
      }
    }
    return { startDate: null, endDate: null } // 'all'
  }, [dateRange, customStart, customEnd])

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await getSalesAnalysis({
        branchId: selectedBranch,
        salespersonId: selectedSalesperson,
        paymentMethod: selectedPayment,
        startDate,
        endDate,
        branchesList: branches
      })
      setData(res)
    } catch (err) {
      console.error('Analysis fetch error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [selectedBranch, selectedSalesperson, selectedPayment, startDate, endDate, branches.length])

  const handleExport = () => {
    if (data) {
      exportSalesAnalysisCSV(data, `NS_Sales_Analysis_${dateRange}`)
    }
  }

  // Calculate totals for all branches summary row
  const branchesTotals = useMemo(() => {
    if (!data?.branches) return null
    return data.branches.reduce((acc, b) => {
      acc.totalSales += b.totalSales || 0
      acc.billsCount += b.billsCount || 0
      acc.cash += b.cash || 0
      acc.upi += b.upi || 0
      acc.neft += b.neft || 0
      acc.cheque += b.cheque || 0
      acc.credit += b.credit || 0
      return acc
    }, {
      totalSales: 0,
      billsCount: 0,
      cash: 0,
      upi: 0,
      neft: 0,
      cheque: 0,
      credit: 0
    })
  }, [data?.branches])

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 1. Brand Hero Banner (On Top) */}
      <div className="bg-gradient-to-r from-[#0B3B82] via-[#072B63] to-[#041738] rounded-3xl p-5 sm:p-6 text-white shadow-xl border-b-4 border-[#D31018] relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="p-1.5 bg-white rounded-2xl shadow-lg shrink-0">
              <img src={nsLogo} alt="NS Logo" className="w-12 h-12 object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D31018] text-white">
                  {lang === 'ta' ? 'விற்பனை ஆய்வாளர்' : 'SALES ANALYZER'}
                </span>
                <span className="text-xs text-white/80 font-medium">NS Admin • Head Office Portal</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                {lang === 'ta' ? 'கிளைகள் & விற்பனை விரிவான பகுப்பாய்வு' : 'All Branches & Sales Performance Analyzer'}
              </h1>
              <p className="text-xs text-white/70 mt-0.5">
                {lang === 'ta'
                  ? 'அனைத்து கிளைகளின் விற்பனை, பில் எண்ணிக்கை மற்றும் கட்டண விவரங்களை எளிதாகக் கண்காணிக்கவும்'
                  : 'Track sales, revenue breakdown, payment modes, and order volume across all company branches'}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={fetchData}
              className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 border border-white/20 transition-all cursor-pointer shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {t('btn_refresh')}
            </button>
            <button
              onClick={handleExport}
              disabled={!data || data.totalBills === 0}
              className="px-4 py-2 bg-[#D31018] hover:bg-red-700 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center gap-2 shadow-lg transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {t('btn_export_report')}
            </button>
          </div>
        </div>
      </div>

      {/* 2. Branch Card - Single Line Only (Centered Branch Name) */}
      <div className="bg-white border-2 border-[#0B3B82]/20 rounded-2xl px-4 sm:px-5 py-2.5 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-[#0B3B82] text-xs font-black uppercase tracking-wider border border-blue-100">
            <Building2 className="w-3.5 h-3.5 text-[#0B3B82]" />
            <span>{lang === 'ta' ? 'ஆய்வு கிளை' : 'Branch'}</span>
          </span>
        </div>

        <div className="flex-1 text-center min-w-0 px-2">
          <h2 className="text-base sm:text-xl font-black text-[#0B3B82] tracking-wide truncate">
            {currentBranchObj
              ? `${currentBranchObj.name} ${currentBranchObj.code ? `(${currentBranchObj.code})` : ''}`
              : (lang === 'ta' ? 'அனைத்து கிளைகள்' : 'All Branches')}
          </h2>
        </div>

        <div className="shrink-0 flex items-center justify-end">
          {selectedBranch !== 'all' ? (
            <button
              onClick={() => setSelectedBranch('all')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-red-50 text-[#D31018] hover:bg-red-100 text-xs font-black border border-red-200 transition-all cursor-pointer shadow-xs active:scale-95"
            >
              <X className="w-3.5 h-3.5" />
              <span>{lang === 'ta' ? 'அனைத்து கிளைகள்' : 'Clear Filter • Show All'}</span>
            </button>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-blue-100 text-[#0B3B82] text-xs font-black">
              {branches.length} {lang === 'ta' ? 'கிளைகள்' : 'Branches'}
            </span>
          )}
        </div>
      </div>

      {/* FILTER CONTROLS BAR */}
      <Card className="p-4 shadow-sm border border-gray-200">
        <div className="flex flex-col gap-3">
          {/* Preset Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div className="flex items-center gap-1.5">
              <Filter className="w-4 h-4 text-[#0B3B82]" />
              <span className="text-xs font-black text-gray-700">{t('filter_time_range')}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'today', label: t('preset_today') },
                { id: 'yesterday', label: t('preset_yesterday') },
                { id: '7days', label: t('preset_7days') },
                { id: 'month', label: t('preset_month') },
                { id: 'all', label: t('preset_all') },
                { id: 'custom', label: t('preset_custom') },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setDateRange(p.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    dateRange === p.id
                      ? 'bg-[#0B3B82] text-white shadow-xs'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Date Pickers */}
          {dateRange === 'custom' && (
            <div className="flex flex-wrap items-center gap-3 p-2.5 bg-blue-50/70 rounded-xl border border-blue-100 text-xs">
              <span className="font-bold text-[#0B3B82]">{t('from_date')}</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1 bg-white border border-gray-300 rounded-lg font-bold"
              />
              <span className="font-bold text-[#0B3B82]">{t('to_date')}</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1 bg-white border border-gray-300 rounded-lg font-bold"
              />
            </div>
          )}

          {/* Dropdown Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            {/* Branch Filter */}
            <div>
              <label className="text-[11px] font-black text-gray-600 block mb-1">
                {t('filter_branch_label')}
              </label>
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B82]"
              >
                <option value="all">{t('all_branches_option')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Salesperson Filter */}
            <div>
              <label className="text-[11px] font-black text-gray-600 block mb-1">
                {t('filter_sp_label')}
              </label>
              <select
                value={selectedSalesperson}
                onChange={(e) => setSelectedSalesperson(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B82]"
              >
                <option value="all">{t('all_salespersons_option')}</option>
                {filteredSalespersons.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.full_name || sp.email || 'Unnamed'}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Method Filter */}
            <div>
              <label className="text-[11px] font-black text-gray-600 block mb-1">
                {t('filter_payment_label')}
              </label>
              <select
                value={selectedPayment}
                onChange={(e) => setSelectedPayment(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B82]"
              >
                <option value="all">{t('all_payments_option')}</option>
                <option value="cash">{lang === 'ta' ? 'ரொக்கம் (Cash)' : 'Cash'}</option>
                <option value="upi">{lang === 'ta' ? 'யூபிஐ (UPI / GPay / PhonePe)' : 'UPI'}</option>
                <option value="neft">{lang === 'ta' ? 'வங்கி பரிமாற்றம் (NEFT / Bank)' : 'NEFT / Bank Transfer'}</option>
                <option value="cheque">{lang === 'ta' ? 'காசோலை (Cheque)' : 'Cheque'}</option>
                <option value="credit">{lang === 'ta' ? 'கடன் (Credit)' : 'Credit'}</option>
              </select>
            </div>
          </div>
        </div>
      </Card>

      {loading ? (
        <InlineLoader message={lang === 'ta' ? 'அனைத்து கிளைகளின் விற்பனை விவரங்கள் திரட்டப்படுகின்றன...' : 'Analyzing branch sales and financial metrics...'} />
      ) : (
        <>
          {/* PRIMARY STAT CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={IndianRupee}
              label={t('kpi_gross_sales')}
              value={formatCurrency(data?.totalRevenue || 0)}
              color="success"
              sublabel={`${data?.totalBills || 0} ${t('bills_count_label')}`}
            />
            <StatCard
              icon={ShoppingCart}
              label={t('kpi_bills_finalized')}
              value={data?.totalBills || 0}
              color="teal"
              sublabel={lang === 'ta' ? 'மொத்த இன்வாய்ஸ்கள்' : 'Total billed invoices'}
            />
            <StatCard
              icon={TrendingUp}
              label={t('kpi_avg_ticket')}
              value={formatCurrency(data?.avgBillValue || 0)}
              color="navy"
              sublabel={lang === 'ta' ? 'ஒரு வாடிக்கையாளர் சராசரி' : 'Average ticket per customer'}
            />
            <StatCard
              icon={Wallet}
              label={t('kpi_discount_given')}
              value={formatCurrency(data?.totalDiscount || 0)}
              color="warning"
              sublabel={lang === 'ta' ? 'வழங்கப்பட்ட மொத்த சலுகை' : 'Discounts & allowances'}
            />
          </div>

          {/* PAYMENT METHOD BREAKDOWN TILES (5 MODES) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {/* Cash */}
            <div className="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-200 shadow-2xs">
              <div className="flex items-center justify-between text-emerald-800 text-xs font-black mb-1">
                <span className="flex items-center gap-1.5"><Wallet className="w-3.5 h-3.5" /> {lang === 'ta' ? 'ரொக்கம்' : 'Cash'}</span>
                <span>{data?.totalRevenue > 0 ? Math.round(((data.paymentBreakdown?.cash || 0) / data.totalRevenue) * 100) : 0}%</span>
              </div>
              <p className="text-base sm:text-lg font-black text-emerald-900">{formatCurrency(data?.paymentBreakdown?.cash || 0)}</p>
              <p className="text-[10px] text-emerald-700/80 mt-0.5 font-medium">{lang === 'ta' ? 'கையில் பெற்ற ரொக்கம்' : 'Direct cash collection'}</p>
            </div>

            {/* UPI */}
            <div className="p-3.5 bg-blue-50 rounded-2xl border border-blue-200 shadow-2xs">
              <div className="flex items-center justify-between text-blue-800 text-xs font-black mb-1">
                <span className="flex items-center gap-1.5"><Smartphone className="w-3.5 h-3.5" /> UPI</span>
                <span>{data?.totalRevenue > 0 ? Math.round(((data.paymentBreakdown?.upi || 0) / data.totalRevenue) * 100) : 0}%</span>
              </div>
              <p className="text-base sm:text-lg font-black text-blue-900">{formatCurrency(data?.paymentBreakdown?.upi || 0)}</p>
              <p className="text-[10px] text-blue-700/80 mt-0.5 font-medium">{lang === 'ta' ? 'கூகுள் பே / ஃபோன்பே' : 'GPay / PhonePe / QR'}</p>
            </div>

            {/* NEFT / Bank */}
            <div className="p-3.5 bg-indigo-50 rounded-2xl border border-indigo-200 shadow-2xs">
              <div className="flex items-center justify-between text-indigo-800 text-xs font-black mb-1">
                <span className="flex items-center gap-1.5"><Landmark className="w-3.5 h-3.5" /> NEFT / Bank</span>
                <span>{data?.totalRevenue > 0 ? Math.round(((data.paymentBreakdown?.neft || 0) / data.totalRevenue) * 100) : 0}%</span>
              </div>
              <p className="text-base sm:text-lg font-black text-indigo-900">{formatCurrency(data?.paymentBreakdown?.neft || 0)}</p>
              <p className="text-[10px] text-indigo-700/80 mt-0.5 font-medium">{lang === 'ta' ? 'வங்கி கணக்கு பரிமாற்றம்' : 'Direct Bank / RTGS'}</p>
            </div>

            {/* Cheque */}
            <div className="p-3.5 bg-cyan-50 rounded-2xl border border-cyan-200 shadow-2xs">
              <div className="flex items-center justify-between text-cyan-800 text-xs font-black mb-1">
                <span className="flex items-center gap-1.5"><FileCheck2 className="w-3.5 h-3.5" /> {lang === 'ta' ? 'காசோலை' : 'Cheque'}</span>
                <span>{data?.totalRevenue > 0 ? Math.round(((data.paymentBreakdown?.cheque || 0) / data.totalRevenue) * 100) : 0}%</span>
              </div>
              <p className="text-base sm:text-lg font-black text-cyan-900">{formatCurrency(data?.paymentBreakdown?.cheque || 0)}</p>
              <p className="text-[10px] text-cyan-700/80 mt-0.5 font-medium">{lang === 'ta' ? 'வங்கி காசோலை' : 'Bank Cheque receipts'}</p>
            </div>

            {/* Credit */}
            <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200 shadow-2xs col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between text-amber-800 text-xs font-black mb-1">
                <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> {lang === 'ta' ? 'கடன் (Credit)' : 'Credit'}</span>
                <span>{data?.totalRevenue > 0 ? Math.round(((data.paymentBreakdown?.credit || 0) / data.totalRevenue) * 100) : 0}%</span>
              </div>
              <p className="text-base sm:text-lg font-black text-amber-900">{formatCurrency(data?.paymentBreakdown?.credit || 0)}</p>
              <p className="text-[10px] text-amber-700/80 mt-0.5 font-medium">{lang === 'ta' ? 'பின்னர் செலுத்தும் பில்கள்' : 'Pay Later receivables'}</p>
            </div>
          </div>

          {/* DEDICATED ALL BRANCHES SALES PERFORMANCE SECTION */}
          <Card className="border border-gray-200 shadow-sm overflow-hidden">
            <CardHeader className="bg-[#0B3B82] text-white py-3.5 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-white/10 rounded-xl">
                  <Building2 className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black tracking-wide text-white flex items-center gap-2">
                    {lang === 'ta' ? 'அனைத்து கிளைகளின் விரிவான விற்பனை அறிக்கை' : 'All Branches Sales & Performance Breakdown'}
                  </h3>
                  <p className="text-[11px] text-white/70">
                    {lang === 'ta'
                      ? 'ஒவ்வொரு கிளையின் விற்பனை, பில்கள், ரொக்கம், யூபிஐ, வங்கி, கடன் மற்றும் சராசரி பில் மதிப்பு'
                      : 'Comprehensive branch metrics: Revenue, Bill Volume, Payment Splits & Contribution'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] bg-white/20 text-white px-2.5 py-1 rounded-full font-bold">
                  {data?.branches?.length || 0} {lang === 'ta' ? 'கிளைகள்' : 'Branches'}
                </span>
                <div className="bg-white/10 rounded-xl p-0.5 flex items-center">
                  <button
                    onClick={() => setBranchViewMode('table')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                      branchViewMode === 'table' ? 'bg-white text-[#0B3B82] shadow-xs' : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {lang === 'ta' ? 'அட்டவணை' : 'Table'}
                  </button>
                  <button
                    onClick={() => setBranchViewMode('cards')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                      branchViewMode === 'cards' ? 'bg-white text-[#0B3B82] shadow-xs' : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {lang === 'ta' ? 'கார்டுகள்' : 'Cards'}
                  </button>
                </div>
              </div>
            </CardHeader>

            {(!data?.branches || data.branches.length === 0) ? (
              <div className="p-8 text-center text-gray-500 text-sm font-medium">
                {lang === 'ta' ? 'கிளை விற்பனை பதிவுகள் இல்லை' : 'No branch sales records found'}
              </div>
            ) : branchViewMode === 'cards' ? (
              /* CARDS VIEW FOR EACH BRANCH */
              <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-gray-50/50">
                {data.branches.map((b, idx) => {
                  const isSelected = selectedBranch === b.id
                  return (
                    <div
                      key={b.id || idx}
                      className={`bg-white rounded-2xl p-4 border transition-all ${
                        isSelected
                          ? 'border-[#0B3B82] ring-2 ring-[#0B3B82]/20 shadow-md'
                          : 'border-gray-200 hover:border-gray-300 shadow-2xs hover:shadow-sm'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-black ${
                            idx === 0 ? 'bg-amber-400 text-amber-950' : 'bg-blue-50 text-[#0B3B82]'
                          }`}>
                            #{idx + 1}
                          </span>
                          <div>
                            <h4 className="text-sm font-black text-gray-900 leading-tight">{b.name}</h4>
                            <span className="text-[10px] font-bold text-gray-500 uppercase">{b.code || 'MAIN'}</span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-[#0B3B82]">
                          {b.sharePct}% {lang === 'ta' ? 'பங்கு' : 'Share'}
                        </span>
                      </div>

                      {/* Revenue & Bills */}
                      <div className="grid grid-cols-2 gap-2 p-2.5 bg-gray-50 rounded-xl mb-3">
                        <div>
                          <p className="text-[10px] font-bold text-gray-500">{lang === 'ta' ? 'மொத்த விற்பனை' : 'Gross Sales'}</p>
                          <p className="text-base font-black text-[#D31018]">{formatCurrency(b.totalSales)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-gray-500">{lang === 'ta' ? 'பில்கள் எண்ணிக்கை' : 'Total Bills'}</p>
                          <p className="text-base font-black text-gray-800">{b.billsCount}</p>
                        </div>
                      </div>

                      {/* Payment split breakdown */}
                      <div className="space-y-1.5 text-xs mb-3.5 border-t border-gray-100 pt-2.5">
                        <div className="flex items-center justify-between text-gray-600">
                          <span className="flex items-center gap-1 text-[11px]"><Wallet className="w-3 h-3 text-emerald-600" /> Cash:</span>
                          <span className="font-bold text-gray-900">{formatCurrency(b.cash || 0)}</span>
                        </div>
                        <div className="flex items-center justify-between text-gray-600">
                          <span className="flex items-center gap-1 text-[11px]"><Smartphone className="w-3 h-3 text-blue-600" /> UPI:</span>
                          <span className="font-bold text-gray-900">{formatCurrency(b.upi || 0)}</span>
                        </div>
                        <div className="flex items-center justify-between text-gray-600">
                          <span className="flex items-center gap-1 text-[11px]"><Landmark className="w-3 h-3 text-indigo-600" /> NEFT:</span>
                          <span className="font-bold text-gray-900">{formatCurrency(b.neft || 0)}</span>
                        </div>
                        <div className="flex items-center justify-between text-gray-600">
                          <span className="flex items-center gap-1 text-[11px]"><FileCheck2 className="w-3 h-3 text-cyan-600" /> Cheque:</span>
                          <span className="font-bold text-gray-900">{formatCurrency(b.cheque || 0)}</span>
                        </div>
                        <div className="flex items-center justify-between text-gray-600">
                          <span className="flex items-center gap-1 text-[11px]"><Clock className="w-3 h-3 text-amber-600" /> Credit:</span>
                          <span className="font-bold text-gray-900">{formatCurrency(b.credit || 0)}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[11px]">
                        <span className="text-gray-500">
                          {lang === 'ta' ? 'சராசரி பில்:' : 'Avg Ticket:'} <strong className="text-gray-800">{formatCurrency(b.avgTicket || 0)}</strong>
                        </span>
                        <button
                          onClick={() => setSelectedBranch(isSelected ? 'all' : b.id)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-100 hover:bg-[#0B3B82] hover:text-white text-gray-700'
                          }`}
                        >
                          {isSelected ? (lang === 'ta' ? 'தேர்ந்தெடுக்கப்பட்டது' : 'Selected') : (lang === 'ta' ? 'பார்வை' : 'Focus Branch')}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              /* TABLE VIEW FOR EACH BRANCH */
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left min-w-[900px]">
                  <thead className="bg-gray-100 text-gray-700 uppercase font-black tracking-wider border-b border-gray-200">
                    <tr>
                      <th className="py-3 px-3 text-center">{t('rank')}</th>
                      <th className="py-3 px-3">{lang === 'ta' ? 'கிளை & குறியீடு' : 'Branch & Code'}</th>
                      <th className="py-3 px-3 text-right">{lang === 'ta' ? 'மொத்த விற்பனை' : 'Gross Revenue'}</th>
                      <th className="py-3 px-2 text-center">{lang === 'ta' ? 'பில்கள்' : 'Bills'}</th>
                      <th className="py-3 px-3 text-right text-emerald-700">{lang === 'ta' ? 'ரொக்கம்' : 'Cash'}</th>
                      <th className="py-3 px-3 text-right text-blue-700">UPI</th>
                      <th className="py-3 px-3 text-right text-indigo-700">NEFT</th>
                      <th className="py-3 px-3 text-right text-cyan-700">{lang === 'ta' ? 'காசோலை' : 'Cheque'}</th>
                      <th className="py-3 px-3 text-right text-amber-700">{lang === 'ta' ? 'கடன்' : 'Credit'}</th>
                      <th className="py-3 px-3 text-center">{lang === 'ta' ? 'சராசரி பில்' : 'Avg Ticket'}</th>
                      <th className="py-3 px-3 text-right">{lang === 'ta' ? 'பங்கு %' : 'Share %'}</th>
                      <th className="py-3 px-3 text-center">{lang === 'ta' ? 'செயல்பாடு' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.branches.map((b, idx) => {
                      const isSelected = selectedBranch === b.id
                      return (
                        <tr
                          key={b.id || idx}
                          className={`hover:bg-blue-50/40 transition-colors ${
                            isSelected ? 'bg-blue-50/70 font-semibold' : ''
                          }`}
                        >
                          <td className="py-3 px-3 text-center font-black">
                            <span className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs ${
                              idx === 0
                                ? 'bg-amber-400 text-amber-950 font-black shadow-2xs'
                                : idx === 1
                                ? 'bg-gray-200 text-gray-800'
                                : idx === 2
                                ? 'bg-amber-700 text-white'
                                : 'bg-gray-100 text-gray-600'
                            }`}>
                              {idx + 1}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-black text-gray-900 text-sm flex items-center gap-1.5">
                              {b.name}
                              {idx === 0 && <Award className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                            </div>
                            <span className="text-[10px] font-bold text-gray-500 uppercase">
                              Code: {b.code || 'MAIN'} {b.salespersonsCount > 0 ? `• ${b.salespersonsCount} staff` : ''}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-black text-gray-900 text-sm">
                            {formatCurrency(b.totalSales)}
                          </td>
                          <td className="py-3 px-2 text-center font-black">
                            <span className="px-2 py-0.5 rounded-lg bg-gray-100 text-gray-800">
                              {b.billsCount}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-emerald-700">
                            {formatCurrency(b.cash || 0)}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-blue-700">
                            {formatCurrency(b.upi || 0)}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-indigo-700">
                            {formatCurrency(b.neft || 0)}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-cyan-700">
                            {formatCurrency(b.cheque || 0)}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-amber-700">
                            {formatCurrency(b.credit || 0)}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-gray-700">
                            {formatCurrency(b.avgTicket || 0)}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <span className="font-black text-[#0B3B82] text-xs">{b.sharePct}%</span>
                              <div className="w-12 h-2 bg-gray-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#D31018] rounded-full"
                                  style={{ width: `${Math.min(100, b.sharePct)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              onClick={() => setSelectedBranch(isSelected ? 'all' : b.id)}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer transition-all ${
                                isSelected
                                  ? 'bg-[#0B3B82] text-white shadow-xs'
                                  : 'bg-gray-100 hover:bg-[#0B3B82] hover:text-white text-gray-700'
                              }`}
                              title={isSelected ? 'Clear branch filter' : 'Filter analysis to this branch'}
                            >
                              {isSelected ? (lang === 'ta' ? 'தேர்வு ✓' : 'Selected ✓') : (lang === 'ta' ? 'பார்வை' : 'Filter')}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  {/* SUMMARY TOTALS FOOTER ROW */}
                  <tfoot className="bg-gray-100/90 font-black text-gray-900 border-t-2 border-gray-300">
                    <tr>
                      <td colSpan={2} className="py-3 px-3 text-left font-black uppercase text-xs">
                        {lang === 'ta' ? 'அனைத்து கிளைகள் மொத்தம்' : 'TOTAL (ALL BRANCHES)'}
                      </td>
                      <td className="py-3 px-3 text-right text-sm text-[#D31018]">
                        {formatCurrency(branchesTotals?.totalSales || 0)}
                      </td>
                      <td className="py-3 px-2 text-center text-xs">
                        <span className="px-2 py-0.5 rounded-lg bg-gray-200 text-gray-900">
                          {branchesTotals?.billsCount || 0}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right text-emerald-800">
                        {formatCurrency(branchesTotals?.cash || 0)}
                      </td>
                      <td className="py-3 px-3 text-right text-blue-800">
                        {formatCurrency(branchesTotals?.upi || 0)}
                      </td>
                      <td className="py-3 px-3 text-right text-indigo-800">
                        {formatCurrency(branchesTotals?.neft || 0)}
                      </td>
                      <td className="py-3 px-3 text-right text-cyan-800">
                        {formatCurrency(branchesTotals?.cheque || 0)}
                      </td>
                      <td className="py-3 px-3 text-right text-amber-800">
                        {formatCurrency(branchesTotals?.credit || 0)}
                      </td>
                      <td className="py-3 px-3 text-center text-xs text-gray-700">
                        {formatCurrency(data?.avgBillValue || 0)}
                      </td>
                      <td className="py-3 px-3 text-right text-xs text-[#0B3B82]">
                        100%
                      </td>
                      <td className="py-3 px-3 text-center">
                        -
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>

          {/* MAIN SECTION: SALESPERSON BILLING ANALYZER TABLE */}
          <Card className="border border-gray-200 shadow-sm overflow-hidden">
            <CardHeader className="bg-[#0B3B82] text-white py-3.5 px-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-black tracking-wide text-white">
                  {t('sp_rank_title')}
                </h3>
              </div>
              <span className="text-[11px] bg-white/20 text-white px-2 py-0.5 rounded-full font-bold">
                {data?.salespersons?.length || 0} {t('sp_active_count')}
              </span>
            </CardHeader>
            <div className="overflow-x-auto">
              {(!data?.salespersons || data.salespersons.length === 0) ? (
                <div className="p-8 text-center text-gray-500 text-sm font-medium">
                  {lang === 'ta' ? 'தேர்ந்தெடுக்கப்பட்ட காலக்கட்டத்தில் பில்லிங் பதிவுகள் இல்லை' : 'No billing entries found for selected filters'}
                </div>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-100 text-gray-600 uppercase font-black tracking-wider border-b border-gray-200">
                    <tr>
                      <th className="py-3 px-4">{t('rank')}</th>
                      <th className="py-3 px-4">{t('col_salesperson')}</th>
                      <th className="py-3 px-4">{t('col_branch')}</th>
                      <th className="py-3 px-4 text-center">{t('col_bills_created')}</th>
                      <th className="py-3 px-4 text-right text-emerald-700">{t('cash_collected')}</th>
                      <th className="py-3 px-4 text-right text-blue-700">{t('upi_collected')}</th>
                      <th className="py-3 px-4 text-right text-indigo-700">NEFT</th>
                      <th className="py-3 px-4 text-right text-amber-700">{lang === 'ta' ? 'கடன்' : 'Credit'}</th>
                      <th className="py-3 px-4 text-right font-black">{t('col_total_sales')}</th>
                      <th className="py-3 px-4 text-center">{t('kpi_avg_ticket')}</th>
                      <th className="py-3 px-4 text-right">{t('share_pct')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.salespersons.map((sp, idx) => {
                      const sharePct = data.totalRevenue > 0 ? Math.round((sp.totalSales / data.totalRevenue) * 100) : 0
                      const avgTicket = sp.billsCount > 0 ? Math.round(sp.totalSales / sp.billsCount) : 0
                      return (
                        <tr key={idx} className="hover:bg-blue-50/40 transition-colors">
                          <td className="py-3.5 px-4 font-black">
                            <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs ${
                              idx === 0
                                ? 'bg-amber-400 text-amber-950 shadow-xs'
                                : idx === 1
                                ? 'bg-gray-300 text-gray-800'
                                : idx === 2
                                ? 'bg-amber-700 text-white'
                                : 'bg-gray-100 text-gray-600'
                            }`}>
                              {idx + 1}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-black text-gray-900 text-sm flex items-center gap-1.5">
                              {sp.name}
                              {idx === 0 && <Award className="w-4 h-4 text-amber-500 shrink-0" />}
                            </div>
                            <span className="text-[10px] text-gray-400">ID: {sp.id ? sp.id.slice(0, 8) : 'Counter'}</span>
                          </td>
                          <td className="py-3.5 px-4 font-bold text-gray-700">
                            {sp.branch || t('branch_ho')}
                          </td>
                          <td className="py-3.5 px-4 text-center font-black text-gray-900">
                            <span className="px-2 py-1 rounded-lg bg-gray-100 text-gray-800">
                              {sp.billsCount}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-emerald-700">
                            {formatCurrency(sp.cashCollected || 0)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-blue-700">
                            {formatCurrency(sp.upiCollected || 0)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-indigo-700">
                            {formatCurrency(sp.neftCollected || 0)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-amber-700">
                            {formatCurrency(sp.creditSales || 0)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-black text-gray-900 text-sm">
                            {formatCurrency(sp.totalSales)}
                          </td>
                          <td className="py-3.5 px-4 text-center font-bold text-gray-600">
                            {formatCurrency(avgTicket)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <span className="font-black text-[#0B3B82]">{sharePct}%</span>
                              <div className="w-14 h-2 bg-gray-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#D31018] rounded-full"
                                  style={{ width: `${Math.min(100, sharePct)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </Card>

          {/* TOP PRODUCTS SECTION */}
          <Card className="border border-gray-200 shadow-sm">
            <CardHeader className="bg-gray-50 py-3.5 px-5 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#0B3B82]" />
                <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-gray-800">
                  {t('top_products_title')}
                </h3>
              </div>
              <span className="text-[10px] text-gray-500 font-bold">{t('by_revenue')}</span>
            </CardHeader>
            <CardBody className="p-0">
              {(!data?.topProducts || data.topProducts.length === 0) ? (
                <div className="p-6 text-center text-gray-400 text-xs">
                  {lang === 'ta' ? 'விற்பனை பதிவுகள் இல்லை' : 'No products sold yet'}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-gray-100 p-2">
                  {data.topProducts.slice(0, 6).map((prod, i) => (
                    <div key={i} className="p-3.5 flex items-center justify-between hover:bg-gray-50/80 rounded-xl transition-colors">
                      <div className="flex items-center gap-3">
                        <span className="w-7 h-7 rounded-lg bg-blue-50 text-[#0B3B82] font-black text-xs flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <div>
                          <p className="font-black text-gray-900 text-xs">{prod.name}</p>
                          <p className="text-[10px] text-gray-500 font-medium">
                            SKU: {prod.sku} • {prod.quantity} {t('qty')} • {prod.billsCount} bills
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-black text-[#D31018] text-xs">{formatCurrency(prod.revenue)}</p>
                        <p className="text-[10px] text-gray-400 font-bold">
                          {data.totalRevenue > 0 ? Math.round((prod.revenue / data.totalRevenue) * 100) : 0}% share
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </>
      )}
    </div>
  )
}
