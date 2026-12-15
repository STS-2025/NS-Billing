import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Package, Boxes, TrendingUp, AlertTriangle, AlertCircle, CheckCircle2,
  Search, Filter, RefreshCw, History, ArrowDownRight, ArrowUpRight,
  GitBranch, Eye, ExternalLink, Calendar, Layers, ShieldCheck,
  FileText, BarChart3
} from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import { useToast } from '../../components/common/Toast'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Input, Select } from '../../components/common/Form'
import { Modal } from '../../components/common/Modal'
import { formatCurrency } from '../../utils/format'
import { getStockInventory, getStockMovements } from '../../services/stockService'

export function StockManagementPage() {
  const { t, lang } = useLanguage()
  const toast = useToast()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [inventory, setInventory] = useState([])
  const [branches, setBranches] = useState([])
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [summary, setSummary] = useState({
    totalProducts: 0,
    totalStockQty: 0,
    totalStockValue: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  })

  // Filters
  const [selectedBranch, setSelectedBranch] = useState('all')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [search, setSearch] = useState('')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [viewMode, setViewMode] = useState('list') // 'list' | 'matrix' | 'movements'

  // Movements state
  const [movements, setMovements] = useState([])
  const [loadingMovements, setLoadingMovements] = useState(false)
  const [historyModalItem, setHistoryModalItem] = useState(null)

  const loadStock = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)

    try {
      const data = await getStockInventory({
        branchId: selectedBranch === 'all' ? null : selectedBranch,
        search,
        categoryId: selectedCategory,
        lowStockOnly,
      })

      setInventory(data.items || [])
      setBranches(data.branches || [])
      setProducts(data.products || [])
      setCategories(data.categories || [])
      setSummary(data.summary || {})
    } catch (err) {
      console.error('Failed to load stock inventory:', err)
      toast.error(lang === 'ta' ? 'சரக்கு இருப்பை ஏற்றுவதில் பிழை' : 'Failed to load stock inventory')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [selectedBranch, search, selectedCategory, lowStockOnly, lang])

  useEffect(() => {
    loadStock()
  }, [loadStock])

  const loadMovements = useCallback(async () => {
    setLoadingMovements(true)
    try {
      const movs = await getStockMovements({
        branchId: selectedBranch === 'all' ? null : selectedBranch,
        limit: 100,
      })
      setMovements(movs || [])
    } catch (err) {
      console.error('Failed to load stock movements:', err)
    } finally {
      setLoadingMovements(false)
    }
  }, [selectedBranch])

  useEffect(() => {
    if (viewMode === 'movements') {
      loadMovements()
    }
  }, [viewMode, loadMovements])

  // Cross-Branch Comparison Matrix computation
  const matrixData = useMemo(() => {
    if (viewMode !== 'matrix') return []

    // Group inventory items by product_id
    const grouped = {}
    inventory.forEach(item => {
      if (!grouped[item.product_id]) {
        grouped[item.product_id] = {
          product_id: item.product_id,
          product_name: item.product_name,
          product_sku: item.product_sku,
          product_image: item.product_image,
          unit: item.unit,
          base_price: item.base_price,
          final_price: item.final_price,
          branches: {},
          totalQty: 0,
          totalValue: 0,
        }
      }
      grouped[item.product_id].branches[item.branch_id] = {
        qty: item.quantity,
        status: item.status,
        minAlert: item.min_stock_alert,
      }
      grouped[item.product_id].totalQty += item.quantity
      grouped[item.product_id].totalValue += item.stock_final_value
    })

    return Object.values(grouped).sort((a, b) => b.totalQty - a.totalQty)
  }, [inventory, viewMode])

  const openItemHistory = async (item) => {
    setHistoryModalItem(item)
    try {
      const movs = await getStockMovements({
        branchId: item.branch_id,
        productId: item.product_id,
        limit: 30,
      })
      setMovements(movs || [])
    } catch (e) {
      // Ignore
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-gray-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#0B3B82] text-white rounded-xl shadow-xs">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-gray-900 tracking-tight flex items-center gap-2">
                {lang === 'ta' ? 'சரக்கு இருப்பு மேலாண்மை' : 'Stock & Inventory Management'}
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-[#0B3B82] border border-blue-200">
                  {lang === 'ta' ? 'அனைத்து கிளைகள்' : 'All Branches Multi-Store'}
                </span>
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">
                {lang === 'ta'
                  ? 'அனைத்து கிளைகளின் நேரடி இருப்பு, விநியோகம் மற்றும் விற்பனை மாற்றங்களைக் கண்காணிக்கவும்.'
                  : 'Track live stock levels, branch distribution, low-stock alerts, and movement logs.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadStock(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 text-xs font-bold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? (lang === 'ta' ? 'புதுப்பிக்கிறது...' : 'Refreshing...') : t('btn_refresh')}</span>
          </Button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Stock Units */}
        <div className="bg-gradient-to-br from-blue-500 to-[#0B3B82] text-white p-4 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="absolute right-2 bottom-2 text-white/10">
            <Boxes className="w-16 h-16" />
          </div>
          <p className="text-xs font-medium text-blue-100 uppercase tracking-wider">
            {lang === 'ta' ? 'மொத்த இருப்பு (அலகுகள்)' : 'Total Stock Units'}
          </p>
          <p className="text-2xl sm:text-3xl font-black mt-1">
            {summary.totalStockQty.toLocaleString()}
          </p>
          <div className="flex items-center gap-1.5 mt-2 text-[11px] text-blue-100">
            <GitBranch className="w-3.5 h-3.5" />
            <span>{branches.length} {lang === 'ta' ? 'கிளைகளில் உள்ள இருப்பு' : 'Active Branches'}</span>
          </div>
        </div>

        {/* Total Stock Value */}
        <div className="bg-gradient-to-br from-emerald-500 to-emerald-700 text-white p-4 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="absolute right-2 bottom-2 text-white/10">
            <TrendingUp className="w-16 h-16" />
          </div>
          <p className="text-xs font-medium text-emerald-100 uppercase tracking-wider">
            {lang === 'ta' ? 'மொத்த இருப்பு மதிப்பு' : 'Total Stock Value (MRP)'}
          </p>
          <p className="text-2xl sm:text-3xl font-black mt-1">
            {formatCurrency(summary.totalStockValue)}
          </p>
          <p className="text-[11px] text-emerald-100 mt-2">
            {lang === 'ta' ? 'வரியுடன் மொத்த விற்பனை மதிப்பு' : 'Inclusive of 5% GST'}
          </p>
        </div>

        {/* Low Stock Warning */}
        <div className="bg-gradient-to-br from-amber-500 to-amber-700 text-white p-4 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="absolute right-2 bottom-2 text-white/10">
            <AlertTriangle className="w-16 h-16" />
          </div>
          <p className="text-xs font-medium text-amber-100 uppercase tracking-wider">
            {lang === 'ta' ? 'குறைந்த இருப்பு எச்சரிக்கை' : 'Low Stock Alerts'}
          </p>
          <p className="text-2xl sm:text-3xl font-black mt-1">
            {summary.lowStockCount}
          </p>
          <p className="text-[11px] text-amber-100 mt-2">
            {lang === 'ta' ? 'குறைந்தபட்ச அளவிற்கு கீழே உள்ளவை' : 'Below min reorder threshold'}
          </p>
        </div>

        {/* Out of Stock Warning */}
        <div className="bg-gradient-to-br from-red-500 to-red-700 text-white p-4 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="absolute right-2 bottom-2 text-white/10">
            <AlertCircle className="w-16 h-16" />
          </div>
          <p className="text-xs font-medium text-red-100 uppercase tracking-wider">
            {lang === 'ta' ? 'இருப்பில்லாதவை' : 'Out of Stock (Zero)'}
          </p>
          <p className="text-2xl sm:text-3xl font-black mt-1">
            {summary.outOfStockCount}
          </p>
          <p className="text-[11px] text-red-100 mt-2">
            {lang === 'ta' ? 'உடனடி வரவு தேவை' : 'Immediate replenishment needed'}
          </p>
        </div>
      </div>

      {/* View Mode Tabs & Filter Controls */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
          {/* View Modes */}
          <div className="flex items-center gap-1.5 p-1 bg-gray-100 rounded-xl">
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                viewMode === 'list'
                  ? 'bg-white text-[#0B3B82] shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{lang === 'ta' ? 'முழு பட்டியல்' : 'Detailed List'}</span>
            </button>
            <button
              onClick={() => setViewMode('matrix')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                viewMode === 'matrix'
                  ? 'bg-white text-[#0B3B82] shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{lang === 'ta' ? 'கிளை ஒப்பீட்டு அட்டவணை' : 'Branch Matrix'}</span>
            </button>
            <button
              onClick={() => setViewMode('movements')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                viewMode === 'movements'
                  ? 'bg-white text-[#0B3B82] shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>{lang === 'ta' ? 'மாற்ற வரலாறு' : 'Movement Log'}</span>
            </button>
          </div>

          {/* Low Stock Checkbox Quick Filter */}
          <label className="flex items-center gap-2 text-xs font-bold text-amber-900 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
              className="rounded text-amber-600 focus:ring-amber-500"
            />
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>{lang === 'ta' ? 'குறைந்த இருப்பு மட்டும் காட்டு' : 'Low Stock Only'}</span>
            </span>
          </label>
        </div>

        {/* Search & Select Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Branch Filter */}
          <div>
            <label className="text-[11px] font-bold text-gray-600 mb-1 block">
              {lang === 'ta' ? 'கிளை தேர்வு' : 'Filter by Branch'}
            </label>
            <Select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="text-xs font-medium"
            >
              <option value="all">{lang === 'ta' ? 'அனைத்து கிளைகள் (All Branches)' : 'All Branches'}</option>
              {branches.map(b => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </Select>
          </div>

          {/* Category Filter */}
          <div>
            <label className="text-[11px] font-bold text-gray-600 mb-1 block">
              {lang === 'ta' ? 'பிரிவு தேர்வு' : 'Filter by Category'}
            </label>
            <Select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs font-medium"
            >
              <option value="">{lang === 'ta' ? 'அனைத்துப் பிரிவுகள் (All Categories)' : 'All Categories'}</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>

          {/* Search Box */}
          <div>
            <label className="text-[11px] font-bold text-gray-600 mb-1 block">
              {lang === 'ta' ? 'தயாரிப்பு தேடல்' : 'Search Products / SKU'}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'ta' ? 'பெயர், SKU தேடுக...' : 'Search by name, SKU...'}
                className="w-full pl-9 pr-3 py-2 text-xs font-medium rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#0B3B82] focus:border-transparent bg-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <Card className="p-12 text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#0B3B82] border-t-transparent mb-3" />
          <p className="text-xs font-bold text-gray-600">
            {lang === 'ta' ? 'சரக்கு இருப்பு விவரங்கள் ஏற்றப்படுகின்றன...' : 'Loading stock inventory...'}
          </p>
        </Card>
      ) : viewMode === 'list' ? (
        /* Detailed Table View */
        <Card className="overflow-hidden border border-gray-200">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-[#0B3B82] text-white uppercase text-[11px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">{lang === 'ta' ? 'தயாரிப்பு' : 'Product'}</th>
                  <th className="py-3 px-3">{lang === 'ta' ? 'கிளை' : 'Branch'}</th>
                  <th className="py-3 px-3 text-right">{lang === 'ta' ? 'விற்பனை விலை' : 'Final Price (₹)'}</th>
                  <th className="py-3 px-4 text-center">{lang === 'ta' ? 'இருப்பு அளவு' : 'Current Stock'}</th>
                  <th className="py-3 px-3 text-center">{lang === 'ta' ? 'எச்சரிக்கை அளவு' : 'Min Alert'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'ta' ? 'மொத்த மதிப்பு' : 'Stock Value (₹)'}</th>
                  <th className="py-3 px-3 text-center">{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                  <th className="py-3 px-4 text-center">{lang === 'ta' ? 'செயல்' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {inventory.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-gray-500 font-medium">
                      <Package className="w-10 h-10 mx-auto text-gray-300 mb-2" />
                      {lang === 'ta' ? 'பொருட்கள் எதுவும் கிடைக்கவில்லை' : 'No inventory items match your filter.'}
                    </td>
                  </tr>
                ) : (
                  inventory.map((item) => (
                    <tr key={`${item.branch_id}_${item.product_id}`} className="hover:bg-blue-50/40 transition-colors">
                      {/* Product Name & SKU */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {item.product_image ? (
                            <img
                              src={item.product_image}
                              alt=""
                              className="w-10 h-10 object-contain rounded-lg border border-gray-200 bg-white p-0.5 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 shrink-0">
                              <Package className="w-5 h-5 opacity-60" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-extrabold text-gray-900 text-xs sm:text-sm">
                              {item.product_name}
                            </p>
                            <p className="text-[11px] text-gray-500 flex items-center gap-2 mt-0.5">
                              {item.product_sku && <span className="font-mono bg-gray-100 px-1 rounded">{item.product_sku}</span>}
                              <span className="font-medium text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200">
                                {item.unit}
                              </span>
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Branch Badge */}
                      <td className="py-3 px-3">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#0B3B82]/10 text-[#0B3B82] border border-[#0B3B82]/20">
                          <GitBranch className="w-3 h-3" />
                          <span>{item.branch_name} ({item.branch_code})</span>
                        </span>
                      </td>

                      {/* Final Net Selling Price */}
                      <td className="py-3 px-3 text-right">
                        <span className="font-black text-gray-900 text-xs">
                          {formatCurrency(item.final_price)}
                        </span>
                        <span className="text-[10px] text-gray-400 block">
                          Base: {formatCurrency(item.base_price)}
                        </span>
                      </td>

                      {/* Current Stock */}
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-block px-3 py-1 rounded-xl text-sm font-black shadow-xs ${
                          item.quantity <= 0
                            ? 'bg-red-100 text-red-800 border border-red-300'
                            : item.quantity <= item.min_stock_alert
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        }`}>
                          {item.quantity} {item.unit}
                        </span>
                      </td>

                      {/* Min Alert Level */}
                      <td className="py-3 px-3 text-center text-gray-500 font-semibold text-xs">
                        {item.min_stock_alert} {item.unit}
                      </td>

                      {/* Stock Value */}
                      <td className="py-3 px-4 text-right">
                        <span className="font-black text-emerald-700 text-xs">
                          {formatCurrency(item.stock_final_value)}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 text-center">
                        {item.status === 'out_of_stock' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-700 border border-red-200">
                            <AlertCircle className="w-3 h-3" />
                            {lang === 'ta' ? 'தீர்ந்துவிட்டது' : 'Out of Stock'}
                          </span>
                        )}
                        {item.status === 'low_stock' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-700 border border-amber-200">
                            <AlertTriangle className="w-3 h-3" />
                            {lang === 'ta' ? 'குறைந்த இருப்பு' : 'Low Stock'}
                          </span>
                        )}
                        {item.status === 'in_stock' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            {lang === 'ta' ? 'போதுமான இருப்பு' : 'In Stock'}
                          </span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="py-3 px-4 text-center">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openItemHistory(item)}
                          className="px-2.5 py-1 text-[11px] font-bold text-[#0B3B82] border-blue-200 hover:bg-blue-50"
                        >
                          <History className="w-3 h-3 mr-1" />
                          <span>{lang === 'ta' ? 'வரலாறு' : 'Log'}</span>
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : viewMode === 'matrix' ? (
        /* Cross-Branch Comparison Matrix View */
        <Card className="overflow-hidden border border-gray-200">
          <div className="p-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
            <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-[#0B3B82]" />
              <span>{lang === 'ta' ? 'கிளை வாரியான இருப்பு ஒப்பீட்டு அட்டவணை' : 'Cross-Branch Stock Distribution Matrix'}</span>
            </span>
            <span className="text-[11px] text-gray-500">
              {lang === 'ta' ? 'ஒவ்வொரு கிளையிலும் உள்ள இருப்பு அளவு' : 'Units per branch'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-[#0B3B82] text-white uppercase text-[11px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">{lang === 'ta' ? 'தயாரிப்பு பெயர்' : 'Product'}</th>
                  <th className="py-3 px-3">{lang === 'ta' ? 'அளவு முறை' : 'Unit'}</th>
                  <th className="py-3 px-3 text-right">{lang === 'ta' ? 'விற்பனை விலை' : 'Final Price (₹)'}</th>
                  {branches.map(b => (
                    <th key={b.id} className="py-3 px-3 text-center">
                      {b.name} ({b.code})
                    </th>
                  ))}
                  <th className="py-3 px-4 text-right bg-[#072B63]">{lang === 'ta' ? 'மொத்த இருப்பு' : 'Company Total'}</th>
                  <th className="py-3 px-4 text-right bg-[#072B63]">{lang === 'ta' ? 'மொத்த மதிப்பு' : 'Total Value (₹)'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {matrixData.map(row => (
                  <tr key={row.product_id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="py-3 px-4 font-extrabold text-gray-900">
                      {row.product_name}
                      {row.product_sku && <span className="text-[10px] text-gray-400 font-mono block">{row.product_sku}</span>}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded text-[11px]">
                        {row.unit}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-gray-800">
                      {formatCurrency(row.final_price)}
                    </td>

                    {/* Per-Branch Stock Columns */}
                    {branches.map(b => {
                      const branchInfo = row.branches[b.id]
                      const qty = branchInfo ? branchInfo.qty : 0
                      const minAlert = branchInfo ? branchInfo.minAlert : 10
                      return (
                        <td key={b.id} className="py-3 px-3 text-center">
                          <span className={`inline-block px-2.5 py-0.5 rounded-lg font-black text-xs ${
                            qty <= 0
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : qty <= minAlert
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          }`}>
                            {qty}
                          </span>
                        </td>
                      )
                    })}

                    {/* Total Company Stock */}
                    <td className="py-3 px-4 text-right font-black text-blue-900 bg-blue-50/50">
                      {row.totalQty} {row.unit}
                    </td>

                    {/* Total Company Value */}
                    <td className="py-3 px-4 text-right font-black text-emerald-700 bg-emerald-50/30">
                      {formatCurrency(row.totalValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        /* Stock Movement Log Tab */
        <Card className="overflow-hidden border border-gray-200">
          <div className="p-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
            <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
              <History className="w-4 h-4 text-[#0B3B82]" />
              {lang === 'ta' ? 'அனைத்து கிளைகளின் இருப்பு மாற்றப் பதிவு (Audit Movements)' : 'Stock Movement History Log'}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={loadMovements}
              disabled={loadingMovements}
              className="text-xs py-1"
            >
              <RefreshCw className={`w-3 h-3 mr-1 ${loadingMovements ? 'animate-spin' : ''}`} />
              {lang === 'ta' ? 'புதுப்பி' : 'Refresh Log'}
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-[#0B3B82] text-white uppercase text-[11px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">{lang === 'ta' ? 'நேரம்' : 'Date & Time'}</th>
                  <th className="py-3 px-3">{lang === 'ta' ? 'கிளை' : 'Branch'}</th>
                  <th className="py-3 px-4">{lang === 'ta' ? 'தயாரிப்பு' : 'Product'}</th>
                  <th className="py-3 px-3 text-center">{lang === 'ta' ? 'வகை' : 'Type'}</th>
                  <th className="py-3 px-3 text-right">{lang === 'ta' ? 'மாற்றம்' : 'Change'}</th>
                  <th className="py-3 px-3 text-right">{lang === 'ta' ? 'புதிய இருப்பு' : 'New Stock'}</th>
                  <th className="py-3 px-4">{lang === 'ta' ? 'காரணம் / பயனர்' : 'Reason / By'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-gray-400">
                      {lang === 'ta' ? 'மாற்றப் பதிவுகள் எதுவும் இல்லை' : 'No stock movement records found.'}
                    </td>
                  </tr>
                ) : (
                  movements.map((m, idx) => (
                    <tr key={m.id || idx} className="hover:bg-gray-50">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-gray-500 whitespace-nowrap">
                        {new Date(m.created_at).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-gray-800 bg-gray-100 px-2 py-0.5 rounded text-[11px]">
                          {m.branch_name || 'Branch'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-gray-900">
                        {m.product_name}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          m.movement_type === 'inward'
                            ? 'bg-emerald-100 text-emerald-800'
                            : m.movement_type === 'sale'
                            ? 'bg-blue-100 text-blue-800'
                            : m.movement_type === 'damage'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-purple-100 text-purple-800'
                        }`}>
                          {m.movement_type}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-black">
                        <span className={m.quantity >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                          {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-gray-800">
                        {m.new_stock}
                      </td>
                      <td className="py-2.5 px-4 text-gray-600 text-xs">
                        <span className="font-medium">{m.reason || 'Manual Update'}</span>
                        <span className="text-[10px] text-gray-400 block">by {m.user_name || 'Staff'}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Single Item Movement History Modal */}
      {historyModalItem && (
        <Modal
          isOpen={true}
          onClose={() => setHistoryModalItem(null)}
          title={`${lang === 'ta' ? 'இருப்பு மாற்ற வரலாறு' : 'Stock History'}: ${historyModalItem.product_name}`}
          size="lg"
        >
          <div className="space-y-4">
            <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200 flex items-center justify-between text-xs">
              <div>
                <span className="text-gray-500">{lang === 'ta' ? 'கிளை:' : 'Branch:'}</span>
                <span className="font-bold text-[#0B3B82] ml-1.5">{historyModalItem.branch_name}</span>
              </div>
              <div>
                <span className="text-gray-500">{lang === 'ta' ? 'தற்போதைய இருப்பு:' : 'Current Stock:'}</span>
                <span className="font-black text-emerald-800 text-sm ml-1.5">
                  {historyModalItem.quantity} {historyModalItem.unit}
                </span>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto border border-gray-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-100 text-gray-700 uppercase text-[10px]">
                  <tr>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-2 text-center">Type</th>
                    <th className="py-2 px-2 text-right">Change</th>
                    <th className="py-2 px-2 text-right">New Stock</th>
                    <th className="py-2 px-3">Reason / Staff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-gray-400">
                        {lang === 'ta' ? 'பதிவுகள் எதுவும் இல்லை' : 'No movements found for this item.'}
                      </td>
                    </tr>
                  ) : (
                    movements.map((m, idx) => (
                      <tr key={idx} className="hover:bg-gray-50">
                        <td className="py-2 px-3 font-mono text-[11px] text-gray-500">
                          {new Date(m.created_at).toLocaleString()}
                        </td>
                        <td className="py-2 px-2 text-center">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                            m.movement_type === 'inward' ? 'bg-emerald-100 text-emerald-800' :
                            m.movement_type === 'sale' ? 'bg-blue-100 text-blue-800' :
                            'bg-amber-100 text-amber-800'
                          }`}>
                            {m.movement_type}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right font-black">
                          <span className={m.quantity >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                            {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right font-bold text-gray-800">
                          {m.new_stock}
                        </td>
                        <td className="py-2 px-3 text-gray-600 text-[11px]">
                          {m.reason} <span className="text-gray-400">({m.user_name})</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2">
              <Button onClick={() => setHistoryModalItem(null)} variant="outline">
                {lang === 'ta' ? 'மூடு' : 'Close'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
