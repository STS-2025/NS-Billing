import { useState, useEffect, useCallback } from 'react'
import {
  Package, Boxes, TrendingUp, AlertTriangle, AlertCircle, CheckCircle2,
  Search, Filter, RefreshCw, History, Plus, Minus, Edit3,
  GitBranch, ArrowUpRight, ArrowDownRight, Layers, Save, X
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { useToast } from '../../components/common/Toast'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Input, Select } from '../../components/common/Form'
import { Modal } from '../../components/common/Modal'
import { formatCurrency } from '../../utils/format'
import { getStockInventory, updateBranchStock, getStockMovements } from '../../services/stockService'

export function BranchStockPage() {
  const { profile, branchId, branchName, branchCode } = useAuth()
  const { t, lang } = useLanguage()
  const toast = useToast()

  const currentBranchId = branchId || profile?.branch_id || (branchCode === 'CBE' || profile?.branch_code === 'CBE' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' : 'c9568dd2-9810-4b09-9917-438f6413d315')
  const displayBranchName = (branchName && branchName !== 'Branch' && branchName !== 'Branch branch')
    ? branchName
    : (profile?.branch_name && profile.branch_name !== 'Branch' && profile.branch_name !== 'Branch branch'
        ? profile.branch_name
        : (currentBranchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'Coimbatore' : 'Madurai'))
  const displayBranchCode = (branchCode && branchCode !== 'Branch')
    ? branchCode
    : (profile?.branch_code || (displayBranchName === 'Coimbatore' ? 'CBE' : 'MDU'))

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [items, setItems] = useState([])
  const [categories, setCategories] = useState([])
  const [summary, setSummary] = useState({
    totalProducts: 0,
    totalStockQty: 0,
    totalStockValue: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  })

  // Filters
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [lowStockOnly, setLowStockOnly] = useState(false)

  // Update Stock Modal State
  const [editingItem, setEditingItem] = useState(null)
  const [updateMode, setUpdateMode] = useState('inward') // 'inward' | 'damage' | 'set'
  const [inputQty, setInputQty] = useState('')
  const [minAlertVal, setMinAlertVal] = useState('10')
  const [reasonVal, setReasonVal] = useState('')
  const [saving, setSaving] = useState(false)

  // Movement history state
  const [historyItem, setHistoryItem] = useState(null)
  const [itemMovements, setItemMovements] = useState([])
  const [loadingMovements, setLoadingMovements] = useState(false)

  const loadStock = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)

    try {
      const data = await getStockInventory({
        branchId: currentBranchId,
        search,
        categoryId: selectedCategory,
        lowStockOnly,
      })

      setItems(data.items || [])
      setCategories(data.categories || [])
      setSummary(data.summary || {})
    } catch (err) {
      console.error('Failed to load branch stock:', err)
      toast.error(lang === 'ta' ? 'கிளை இருப்பை ஏற்றுவதில் பிழை' : 'Failed to load branch stock')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [currentBranchId, search, selectedCategory, lowStockOnly, lang])

  useEffect(() => {
    loadStock()
  }, [loadStock])

  const openUpdateModal = (item, defaultMode = 'inward') => {
    setEditingItem(item)
    setUpdateMode(defaultMode)
    setInputQty('')
    setMinAlertVal(String(item.min_stock_alert || 10))
    setReasonVal('')
  }

  const handleUpdateStockSubmit = async (e) => {
    e.preventDefault()
    if (!inputQty || Number(inputQty) <= 0) {
      toast.error(lang === 'ta' ? 'சரியான அளவை உள்ளிடவும்' : 'Please enter a valid quantity greater than 0')
      return
    }

    setSaving(true)
    try {
      const result = await updateBranchStock({
        branchId: editingItem.branch_id,
        productId: editingItem.product_id,
        type: updateMode,
        quantity: Number(inputQty),
        minStockAlert: Number(minAlertVal) || 10,
        reason: reasonVal.trim() || (
          updateMode === 'inward'
            ? 'Stock received at branch'
            : updateMode === 'damage'
            ? 'Damaged / expired reduction'
            : 'Physical inventory audit'
        ),
        userName: profile?.full_name || profile?.email || 'Branch Manager',
      })

      // Immediate local state update for zero lag
      const targetMinAlert = Number(minAlertVal) || 10
      setItems(prev => prev.map(it => {
        if (it.product_id === editingItem.product_id && it.branch_id === editingItem.branch_id) {
          const newQ = result.newQty
          return {
            ...it,
            quantity: newQ,
            status: newQ === 0 ? 'out_of_stock' : newQ <= targetMinAlert ? 'low_stock' : 'in_stock',
            min_stock_alert: targetMinAlert,
            stock_final_value: Math.round(newQ * (it.final_price || 0))
          }
        }
        return it
      }))

      toast.success(
        lang === 'ta'
          ? `இருப்பு வெற்றிகரமாக புதுப்பிக்கப்பட்டது! புதிய இருப்பு: ${result.newQty} ${editingItem.unit}`
          : `Stock updated successfully! New Stock: ${result.newQty} ${editingItem.unit}`
      )

      setEditingItem(null)
      // Background sync without full page spinner
      loadStock(true)
    } catch (err) {
      console.error('Failed to update stock:', err)
      toast.error(lang === 'ta' ? 'இருப்பை புதுப்பிப்பதில் தோல்வி' : 'Failed to update stock')
    } finally {
      setSaving(false)
    }
  }

  const openHistory = async (item) => {
    setHistoryItem(item)
    setLoadingMovements(true)
    try {
      const movs = await getStockMovements({
        branchId: item.branch_id,
        productId: item.product_id,
        limit: 30,
      })
      setItemMovements(movs || [])
    } catch (err) {
      console.error('Failed to load item movements:', err)
    } finally {
      setLoadingMovements(false)
    }
  }

  // Live calculation for modal preview
  const currentQtyNum = editingItem ? Number(editingItem.quantity) || 0 : 0
  const inputQtyNum = Number(inputQty) || 0
  let calculatedNewQty = currentQtyNum
  if (updateMode === 'inward') calculatedNewQty = currentQtyNum + inputQtyNum
  else if (updateMode === 'damage') calculatedNewQty = Math.max(0, currentQtyNum - inputQtyNum)
  else if (updateMode === 'set') calculatedNewQty = Math.max(0, inputQtyNum)

  return (
    <div className="space-y-6">
      {/* Branch Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-gray-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#D31018] text-white rounded-xl shadow-xs">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-gray-900 tracking-tight flex items-center gap-2">
                {lang === 'ta' ? 'கிளை சரக்கு இருப்பு மேலாண்மை' : 'Branch Stock Management'}
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#D31018]/10 text-[#D31018] border border-[#D31018]/20 flex items-center gap-1">
                  <GitBranch className="w-3 h-3" />
                  {displayBranchName} ({displayBranchCode})
                </span>
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">
                {lang === 'ta'
                  ? 'உங்கள் கிளையின் நேரடி சரக்கு வரவுகள், கழிவுகள் மற்றும் விற்பனை மாற்றங்களை எளிதாக நிர்வகிக்கவும்.'
                  : 'Update live counter inventory, record factory shipments, adjust damaged items, and audit physical counts.'}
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
        {/* Total Branch Stock Units */}
        <div className="bg-gradient-to-br from-[#0B3B82] to-[#072B63] text-white p-4 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="absolute right-2 bottom-2 text-white/10">
            <Boxes className="w-16 h-16" />
          </div>
          <p className="text-xs font-medium text-blue-200 uppercase tracking-wider">
            {lang === 'ta' ? 'கிளை இருப்பு (அலகுகள்)' : 'Branch Units in Stock'}
          </p>
          <p className="text-2xl sm:text-3xl font-black mt-1">
            {summary.totalStockQty.toLocaleString()}
          </p>
          <p className="text-[11px] text-blue-200 mt-2">
            {summary.totalTrackedRecords} {lang === 'ta' ? 'தயாரிப்புகள் இருப்பில்' : 'Products Available'}
          </p>
        </div>

        {/* Branch Stock Value */}
        <div className="bg-gradient-to-br from-emerald-600 to-emerald-800 text-white p-4 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="absolute right-2 bottom-2 text-white/10">
            <TrendingUp className="w-16 h-16" />
          </div>
          <p className="text-xs font-medium text-emerald-100 uppercase tracking-wider">
            {lang === 'ta' ? 'கிளை இருப்பு மதிப்பு' : 'Branch Stock Value'}
          </p>
          <p className="text-2xl sm:text-3xl font-black mt-1">
            {formatCurrency(summary.totalStockValue)}
          </p>
          <p className="text-[11px] text-emerald-100 mt-2">
            {lang === 'ta' ? 'வரியுடன் மொத்த மதிப்பு' : 'Incl. 5% GST MRP'}
          </p>
        </div>

        {/* Low Stock Warning */}
        <div className="bg-gradient-to-br from-amber-500 to-amber-700 text-white p-4 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="absolute right-2 bottom-2 text-white/10">
            <AlertTriangle className="w-16 h-16" />
          </div>
          <p className="text-xs font-medium text-amber-100 uppercase tracking-wider">
            {lang === 'ta' ? 'குறைந்த இருப்பு எச்சரிக்கை' : 'Low Stock Warning'}
          </p>
          <p className="text-2xl sm:text-3xl font-black mt-1">
            {summary.lowStockCount}
          </p>
          <p className="text-[11px] text-amber-100 mt-2">
            {lang === 'ta' ? 'மறு-ஆர்டர் தேவை' : 'Reorder recommended'}
          </p>
        </div>

        {/* Out of Stock Warning */}
        <div className="bg-gradient-to-br from-red-600 to-red-800 text-white p-4 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="absolute right-2 bottom-2 text-white/10">
            <AlertCircle className="w-16 h-16" />
          </div>
          <p className="text-xs font-medium text-red-100 uppercase tracking-wider">
            {lang === 'ta' ? 'இருப்பில்லாதவை' : 'Out of Stock'}
          </p>
          <p className="text-2xl sm:text-3xl font-black mt-1">
            {summary.outOfStockCount}
          </p>
          <p className="text-[11px] text-red-100 mt-2">
            {lang === 'ta' ? 'உடனடி வரவு தேவை' : 'Immediate inward required'}
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full sm:w-2/3">
            {/* Search */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'ta' ? 'தயாரிப்பு பெயர் அல்லது SKU தேடுக...' : 'Search product name or SKU...'}
                className="w-full pl-9 pr-3 py-2 text-xs font-medium rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#0B3B82] focus:border-transparent bg-white"
              />
            </div>

            {/* Category */}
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

          <label className="flex items-center gap-2 text-xs font-bold text-amber-900 bg-amber-50 px-3 py-2 rounded-xl border border-amber-200 cursor-pointer self-start sm:self-auto shrink-0">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
              className="rounded text-amber-600 focus:ring-amber-500"
            />
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>{lang === 'ta' ? 'குறைந்த இருப்பு மட்டும்' : 'Low Stock Only'}</span>
            </span>
          </label>
        </div>
      </div>

      {/* Stock Table */}
      {loading ? (
        <Card className="p-12 text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#D31018] border-t-transparent mb-3" />
          <p className="text-xs font-bold text-gray-600">
            {lang === 'ta' ? 'கிளை சரக்கு இருப்பு ஏற்றப்படுகிறது...' : 'Loading branch stock...'}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden border border-gray-200 shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-xs">
              <thead className="bg-[#0B3B82] text-white uppercase text-[11px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">{lang === 'ta' ? 'தயாரிப்பு' : 'Product'}</th>
                  <th className="py-3 px-3">{lang === 'ta' ? 'அளவு முறை' : 'Unit'}</th>
                  <th className="py-3 px-3 text-right">{lang === 'ta' ? 'விற்பனை விலை' : 'Final Price (₹)'}</th>
                  <th className="py-3 px-4 text-center">{lang === 'ta' ? 'தற்போதைய இருப்பு' : 'Branch Stock'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'ta' ? 'இருப்பு மதிப்பு' : 'Stock Value (₹)'}</th>
                  <th className="py-3 px-3 text-center">{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                  <th className="py-3 px-4 text-center">{lang === 'ta' ? 'இருப்பு புதுப்பி' : 'Update Stock'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-gray-500 font-medium">
                      <Package className="w-10 h-10 mx-auto text-gray-300 mb-2" />
                      {lang === 'ta' ? 'பொருட்கள் எதுவும் கிடைக்கவில்லை' : 'No products found.'}
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.product_id} className="hover:bg-red-50/20 transition-colors">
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
                              <span className="text-gray-400">•</span>
                              <span className="text-gray-600 font-medium">{item.category_name}</span>
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Packaging Unit */}
                      <td className="py-3 px-3">
                        <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200 text-xs">
                          {item.unit}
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
                        <span className={`inline-block px-3.5 py-1 rounded-xl text-sm font-black shadow-xs ${
                          item.quantity <= 0
                            ? 'bg-red-100 text-red-800 border border-red-300'
                            : item.quantity <= item.min_stock_alert
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        }`}>
                          {item.quantity} {item.unit}
                        </span>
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

                      {/* Primary Action: Update Stock */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <Button
                            size="sm"
                            onClick={() => openUpdateModal(item, 'inward')}
                            className="bg-[#0B3B82] hover:bg-[#072B63] text-white px-3 py-1 text-xs font-bold shadow-xs flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{lang === 'ta' ? 'இருப்பு புதுப்பி' : 'Update Stock'}</span>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openHistory(item)}
                            className="px-2 py-1 text-[11px] text-gray-600 hover:text-gray-900"
                            title={lang === 'ta' ? 'மாற்ற வரலாறு' : 'Movement Log'}
                          >
                            <History className="w-3 h-3" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Stock Update Modal */}
      {editingItem && (
        <Modal
          isOpen={true}
          onClose={() => setEditingItem(null)}
          title={`${lang === 'ta' ? 'கிளை இருப்பை புதுப்பிக்கவும்' : 'Update Branch Stock'}: ${editingItem.product_name}`}
          size="md"
        >
          <form onSubmit={handleUpdateStockSubmit} className="space-y-4">
            {/* Product Summary Header Card */}
            <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-200 flex items-center justify-between">
              <div className="min-w-0">
                <p className="font-extrabold text-gray-900 text-sm truncate">{editingItem.product_name}</p>
                <p className="text-xs text-gray-500 flex items-center gap-1.5 mt-0.5">
                  <span>{editingItem.unit}</span>
                  <span>•</span>
                  <span>Final Price: {formatCurrency(editingItem.final_price)}</span>
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[10px] text-gray-500 uppercase font-bold block">{lang === 'ta' ? 'தற்போதைய இருப்பு' : 'Current Stock'}</span>
                <span className="text-base font-black text-gray-900 bg-white px-2.5 py-0.5 rounded-lg border border-gray-200 shadow-xs">
                  {editingItem.quantity} {editingItem.unit}
                </span>
              </div>
            </div>

            {/* Adjustment Mode Selector Tabs */}
            <div>
              <label className="text-xs font-bold text-gray-700 mb-1.5 block">
                {lang === 'ta' ? 'மாற்ற வகை (Operation Type)' : 'Select Stock Action'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {/* 1. Inward */}
                <button
                  type="button"
                  onClick={() => setUpdateMode('inward')}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    updateMode === 'inward'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-black shadow-xs ring-2 ring-emerald-500/20'
                      : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <Plus className="w-4 h-4 mx-auto mb-1 text-emerald-600" />
                  <span className="text-xs block font-bold leading-tight">
                    {lang === 'ta' ? 'சரக்கு வரவு (+)' : 'Inward (+)'}
                  </span>
                  <span className="text-[10px] text-gray-500 block mt-0.5">
                    {lang === 'ta' ? 'ஆலையிலிருந்து வரவு' : 'Factory shipment'}
                  </span>
                </button>

                {/* 2. Damage / Reduction */}
                <button
                  type="button"
                  onClick={() => setUpdateMode('damage')}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    updateMode === 'damage'
                      ? 'bg-red-50 border-red-500 text-red-900 font-black shadow-xs ring-2 ring-red-500/20'
                      : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <Minus className="w-4 h-4 mx-auto mb-1 text-red-600" />
                  <span className="text-xs block font-bold leading-tight">
                    {lang === 'ta' ? 'சேதம் / கழிவு (-)' : 'Damage (-)'}
                  </span>
                  <span className="text-[10px] text-gray-500 block mt-0.5">
                    {lang === 'ta' ? 'இருப்பு குறைத்தல்' : 'Deduction'}
                  </span>
                </button>

                {/* 3. Physical Count / Set */}
                <button
                  type="button"
                  onClick={() => setUpdateMode('set')}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    updateMode === 'set'
                      ? 'bg-blue-50 border-[#0B3B82] text-blue-900 font-black shadow-xs ring-2 ring-[#0B3B82]/20'
                      : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <Edit3 className="w-4 h-4 mx-auto mb-1 text-[#0B3B82]" />
                  <span className="text-xs block font-bold leading-tight">
                    {lang === 'ta' ? 'நேரடி எண்ணிக்கை (=)' : 'Set Count (=)'}
                  </span>
                  <span className="text-[10px] text-gray-500 block mt-0.5">
                    {lang === 'ta' ? 'தணிக்கை இருப்பு' : 'Physical audit'}
                  </span>
                </button>
              </div>
            </div>

            {/* Quantity Input */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-gray-700 mb-1 block">
                  {updateMode === 'inward'
                    ? (lang === 'ta' ? 'சேர்க்கும் அளவு (Quantity) *' : 'Quantity to Add *')
                    : updateMode === 'damage'
                    ? (lang === 'ta' ? 'குறைக்கும் அளவு (Quantity) *' : 'Quantity to Deduct *')
                    : (lang === 'ta' ? 'நேரடி மொத்த இருப்பு *' : 'Exact Count Value *')}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={inputQty}
                  onChange={(e) => setInputQty(e.target.value)}
                  placeholder="e.g. 50"
                  required
                  autoFocus
                  className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#0B3B82] bg-white shadow-inner"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 mb-1 block">
                  {lang === 'ta' ? 'குறைந்த இருப்பு எச்சரிக்கை அளவு' : 'Min Alert Threshold'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={minAlertVal}
                  onChange={(e) => setMinAlertVal(e.target.value)}
                  placeholder="10"
                  className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#0B3B82] bg-white shadow-inner"
                />
              </div>
            </div>

            {/* Live Calculation Preview Banner */}
            <div className="p-3 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200 flex items-center justify-between text-xs">
              <span className="font-semibold text-gray-700">
                {lang === 'ta' ? 'கணக்கீட்டு விளைவு:' : 'Resulting Calculation:'}
              </span>
              <div className="flex items-center gap-2 font-bold">
                <span className="text-gray-500">
                  {currentQtyNum}
                </span>
                <span className="text-gray-400">
                  {updateMode === 'inward' ? '+' : updateMode === 'damage' ? '-' : '→'}
                </span>
                <span className={updateMode === 'inward' ? 'text-emerald-700' : updateMode === 'damage' ? 'text-red-700' : 'text-blue-700'}>
                  {inputQtyNum}
                </span>
                <span className="text-gray-400">=</span>
                <span className="text-sm font-black text-gray-900 bg-white px-2 py-0.5 rounded border border-blue-300 shadow-xs">
                  {calculatedNewQty} {editingItem.unit}
                </span>
              </div>
            </div>

            {/* Reason / Reference Note */}
            <div>
              <label className="text-xs font-bold text-gray-700 mb-1 block">
                {lang === 'ta' ? 'காரணம் / குறிப்பு (Reason / Reference)' : 'Reason / Reference Note'}
              </label>
              <input
                type="text"
                value={reasonVal}
                onChange={(e) => setReasonVal(e.target.value)}
                placeholder={
                  updateMode === 'inward'
                    ? (lang === 'ta' ? 'எ.கா. தலைமை ஆலையிலிருந்து வரவு #108' : 'e.g. Received shipment #108 from Madurai HO')
                    : (lang === 'ta' ? 'எ.கா. சேதம் அல்லது தணிக்கை சரிசெய்தல்' : 'e.g. Counter physical audit adjustment')
                }
                className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#0B3B82] bg-white"
              />
            </div>

            {/* Submit / Cancel Buttons */}
            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button type="button" variant="outline" onClick={() => setEditingItem(null)}>
                {t('btn_cancel')}
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-[#0B3B82] hover:bg-[#072B63] text-white font-bold flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? (lang === 'ta' ? 'சேமிக்கிறது...' : 'Saving...') : (lang === 'ta' ? 'இருப்பைச் சேமி' : 'Save Stock Update')}</span>
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Movement History Log Modal */}
      {historyItem && (
        <Modal
          isOpen={true}
          onClose={() => setHistoryItem(null)}
          title={`${lang === 'ta' ? 'இருப்பு மாற்ற வரலாறு' : 'Movement History'}: ${historyItem.product_name}`}
          size="lg"
        >
          <div className="space-y-4">
            <div className="p-3 bg-red-50/60 rounded-xl border border-red-200 flex items-center justify-between text-xs">
              <div>
                <span className="text-gray-500">{lang === 'ta' ? 'தயாரிப்பு:' : 'Product:'}</span>
                <span className="font-bold text-[#D31018] ml-1.5">{historyItem.product_name}</span>
              </div>
              <div>
                <span className="text-gray-500">{lang === 'ta' ? 'தற்போதைய இருப்பு:' : 'Current Stock:'}</span>
                <span className="font-black text-emerald-800 text-sm ml-1.5">
                  {historyItem.quantity} {historyItem.unit}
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
                  {loadingMovements ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-gray-400">
                        {lang === 'ta' ? 'ஏற்றப்படுகிறது...' : 'Loading history...'}
                      </td>
                    </tr>
                  ) : itemMovements.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-gray-400">
                        {lang === 'ta' ? 'பதிவுகள் எதுவும் இல்லை' : 'No movements found for this item.'}
                      </td>
                    </tr>
                  ) : (
                    itemMovements.map((m, idx) => (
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
              <Button onClick={() => setHistoryItem(null)} variant="outline">
                {lang === 'ta' ? 'மூடு' : 'Close'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
