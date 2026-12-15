import { useState, useEffect, useMemo, useCallback } from 'react'
import { Plus, Pencil, Trash2, Users, Phone, MapPin, Mail, GitBranch, Filter, DollarSign, Wallet, Clock } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { getCustomers, createCustomer, updateCustomer, deleteCustomer } from '../../services/customerService'
import { getBranches } from '../../services/branchService'
import { getInvoices, extractInvoicePaymentDetails } from '../../services/billingService'
import { PayLaterSettlementModal } from '../../components/billing/PayLaterSettlementModal'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Modal } from '../../components/common/Modal'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { Input, Textarea } from '../../components/common/Form'
import { SearchInput } from '../../components/common/SearchInput'
import { EmptyState } from '../../components/common/EmptyState'
import { InlineLoader } from '../../components/common/Spinner'
import { useToast } from '../../components/common/Toast'
import { getInitials, formatCurrency } from '../../utils/format'

export function CustomersPage() {
  const { companyId, branchId: userBranchId, isCompanyAdmin, branchName, branchCode, profile } = useAuth()
  const { lang, t } = useLanguage()
  const toast = useToast()

  const effectiveBranchId = userBranchId || profile?.branch_id || (profile?.branch_code === 'CBE' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' : 'c9568dd2-9810-4b09-9917-438f6413d315')
  const effectiveBranchName = (branchName && branchName !== 'Branch' && branchName !== 'Branch branch')
    ? branchName
    : (profile?.branch_name && profile.branch_name !== 'Branch' && profile.branch_name !== 'Branch branch'
        ? profile.branch_name
        : (effectiveBranchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'Coimbatore' : 'Madurai'))
  const effectiveBranchCode = (branchCode && branchCode !== 'Branch')
    ? branchCode
    : (profile?.branch_code || (effectiveBranchName === 'Coimbatore' ? 'CBE' : 'MDU'))

  // If not company admin (e.g. branch manager or counter operator), lock completely to their branch!
  const isBranchRestricted = !isCompanyAdmin && !!effectiveBranchId

  const [customers, setCustomers] = useState([])
  const [branches, setBranches] = useState([])
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)

  // Pay Later Settlement State
  const [showSettlementModal, setShowSettlementModal] = useState(false)
  const [settlementCustomer, setSettlementCustomer] = useState(null)

  useEffect(() => {
    async function loadBranches() {
      try {
        const b = await getBranches()
        setBranches(b || [])
      } catch (e) {}
    }
    loadBranches()
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const activeFilter = isBranchRestricted ? effectiveBranchId : branchFilter
      const [custList, invList] = await Promise.all([
        getCustomers(companyId || null, search, activeFilter),
        getInvoices({ branchId: isBranchRestricted ? effectiveBranchId : (branchFilter || null) })
      ])
      setCustomers(custList || [])
      setInvoices(invList || [])
    } catch (err) {
      toast.error(lang === 'ta' ? 'வாடிக்கையாளர்களை ஏற்ற முடியவில்லை' : 'Failed to load customers')
    } finally {
      setLoading(false)
    }
  }, [companyId, search, isBranchRestricted, effectiveBranchId, branchFilter, lang, toast])

  useEffect(() => {
    const handleSettled = () => {
      load()
    }
    window.addEventListener('ns_paylater_settled', handleSettled)
    window.addEventListener('ns_local_invoice_created', handleSettled)
    return () => {
      window.removeEventListener('ns_paylater_settled', handleSettled)
      window.removeEventListener('ns_local_invoice_created', handleSettled)
    }
  }, [load])

  useEffect(() => {
    const timer = setTimeout(load, 300)
    return () => clearTimeout(timer)
  }, [load])

  // Map each customer to their total outstanding due across Pay Later bills
  const customerDuesMap = useMemo(() => {
    const map = {}
    invoices.forEach(inv => {
      const isPayLater = inv.payment_method === 'pay_later' || inv.payment_method === 'credit'
      if (!isPayLater) return
      const details = extractInvoicePaymentDetails(inv)
      const curDue = Math.max(0, Math.round(details.due_amount !== undefined ? details.due_amount : (Number(inv.grand_total || 0) - (details.paid_amount || 0))))
      if (curDue > 0) {
        if (inv.customer_id) {
          map[inv.customer_id] = (map[inv.customer_id] || 0) + curDue
        }
        if (inv.customer_name) {
          map[inv.customer_name.toLowerCase()] = (map[inv.customer_name.toLowerCase()] || 0) + curDue
        }
      }
    })
    return map
  }, [invoices])

  const openSettlementForCustomer = (cust) => {
    setSettlementCustomer(cust)
    setShowSettlementModal(true)
  }

  const openSettlementGeneral = () => {
    setSettlementCustomer(null)
    setShowSettlementModal(true)
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-[#0B3B82] tracking-tight">
            {lang === 'ta' ? 'வாடிக்கையாளர்கள்' : 'Customer Database'}
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            {lang === 'ta' ? 'வாடிக்கையாளர் விவரங்கள், தொடர்பு எண்கள் மற்றும் முகவரிகளை நிர்வகிக்கவும்' : 'Manage your store customer records, phone numbers, and addresses'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
          <Button
            onClick={openSettlementGeneral}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-1.5 shadow-sm text-xs py-2 px-3 rounded-xl shrink-0"
          >
            <Wallet className="w-4 h-4 text-emerald-200" />
            <span>{lang === 'ta' ? 'கடன் வசூல்' : 'Credit Settlement'}</span>
          </Button>

          <Button onClick={() => { setEditing(null); setShowForm(true) }} className="bg-[#D31018] hover:bg-red-700 text-white font-black text-xs py-2 px-3.5 rounded-xl shrink-0 shadow-sm flex items-center gap-1.5">
            <Plus className="w-4 h-4" />
            <span>{lang === 'ta' ? 'வாடிக்கையாளர் சேர்க்க' : 'Add Customer'}</span>
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-gray-200 p-3 sm:p-3.5 rounded-2xl shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-xl">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={lang === 'ta' ? 'பெயர் அல்லது தொலைபேசி எண் மூலம் தேடவும்...' : 'Search by customer name or phone...'}
          />
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          {/* Branch Filter Dropdown (Hidden for branch managers & operators: locked to their own branch) */}
          {isBranchRestricted ? (
            <div className="flex items-center gap-1.5 px-3 py-2 text-xs font-black text-[#0B3B82] bg-blue-50 border border-blue-200 rounded-xl shadow-2xs">
              <GitBranch className="w-3.5 h-3.5 text-[#D31018]" />
              <span>{effectiveBranchName || 'Coimbatore'} {effectiveBranchCode ? `(${effectiveBranchCode})` : '(CBE)'}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="relative">
                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="px-3 py-2 text-xs font-bold text-[#0B3B82] rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82] shadow-xs cursor-pointer"
                >
                  <option value="">{lang === 'ta' ? 'அனைத்து கிளைகள் (All Branches)' : 'All Branches'}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
              {branchFilter && (
                <button
                  onClick={() => setBranchFilter('')}
                  className="px-2 py-1.5 text-[11px] font-bold text-gray-500 hover:text-[#D31018] rounded-lg hover:bg-gray-100 transition-colors"
                >
                  {lang === 'ta' ? 'அழி' : 'Clear'}
                </button>
              )}
            </div>
          )}

          <div className="px-3 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-black">
            {customers.length} {lang === 'ta' ? 'நபர்கள்' : 'Customers'}
          </div>
        </div>
      </div>

      {loading ? (
        <InlineLoader message={lang === 'ta' ? 'வாடிக்கையாளர்கள் ஏற்றப்படுகிறார்கள்...' : 'Loading customers...'} />
      ) : customers.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={Users}
            title={lang === 'ta' ? 'வாடிக்கையாளர்கள் இல்லை' : 'No customers found'}
            message={lang === 'ta' ? 'புதிய வாடிக்கையாளரைச் சேர்த்து பில்லிங் தொடங்கவும்.' : 'Add your first customer to build your sales and customer records.'}
            action={
              <Button onClick={() => setShowForm(true)} className="bg-[#0B3B82] text-white">
                <Plus className="w-4 h-4 mr-1.5" /> {lang === 'ta' ? 'வாடிக்கையாளர் சேர்க்க' : 'Add Customer'}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {customers.map((c) => (
            <Card key={c.id} className="p-4 sm:p-5 hover:shadow-md transition-shadow border-t-2 border-t-[#0B3B82] flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-blue-100 text-[#0B3B82] flex items-center justify-center text-sm font-bold shrink-0">
                      {getInitials(c.name)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-navy-900 truncate">{c.name}</h3>
                      {c.phone ? (
                        <p className="text-xs text-navy-600 flex items-center gap-1 font-medium mt-0.5">
                          <Phone className="w-3 h-3 text-[#D31018] shrink-0" />
                          <span>{c.phone}</span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-gray-400 italic">
                          {lang === 'ta' ? 'எண் இல்லை' : 'No phone'}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button
                      onClick={() => { setEditing(c); setShowForm(true) }}
                      className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-700 transition-colors"
                      title={lang === 'ta' ? 'திருத்து' : 'Edit'}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setConfirmDelete(c)}
                      className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 transition-colors"
                      title={lang === 'ta' ? 'நீக்கு' : 'Delete'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-navy-600 bg-gray-50 p-2.5 rounded-xl">
                  {c.gst_number && (
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-gray-500 text-[10px]">GSTIN:</span>
                      <span className="font-black text-[#0B3B82] text-[11px] bg-blue-100/70 px-1.5 py-0.5 rounded border border-blue-200">
                        {c.gst_number}
                      </span>
                    </div>
                  )}
                  {c.address && (
                    <p className="flex items-start gap-1.5 text-gray-600">
                      <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-gray-400" />
                      <span className="line-clamp-2">{c.address}</span>
                    </p>
                  )}
                  {c.email && (
                    <p className="flex items-center gap-1.5 text-gray-500">
                      <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      <span className="truncate">{c.email}</span>
                    </p>
                  )}
                </div>

                {/* Outstanding Due Amount Box if any */}
                {(() => {
                  const due = customerDuesMap[c.id] || customerDuesMap[c.name?.toLowerCase()] || 0
                  if (due <= 0) return null
                  return (
                    <div className="mt-2.5 p-2 sm:p-2.5 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between shadow-2xs gap-2">
                      <div className="min-w-0">
                        <span className="text-[9px] text-amber-800 uppercase font-black block leading-tight">
                          {lang === 'ta' ? 'கடன் நிலுவை' : 'Credit Due'}
                        </span>
                        <span className="text-xs sm:text-sm font-black text-red-700 truncate block">{formatCurrency(due)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openSettlementForCustomer(c)}
                        className="px-2.5 py-1 text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-2xs flex items-center gap-1 cursor-pointer transition-all shrink-0"
                      >
                        <DollarSign className="w-3.5 h-3.5" />
                        <span>{lang === 'ta' ? 'வசூல்' : 'Settle'}</span>
                      </button>
                    </div>
                  )
                })()}

                {/* Branch Indicator Badge */}
                <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-black bg-blue-50 text-[#0B3B82] border border-blue-200 shadow-2xs min-w-0 truncate">
                    <GitBranch className="w-3.5 h-3.5 text-[#D31018] shrink-0" />
                    <span className="truncate">
                      {c.branch_name
                        ? `${c.branch_name}${c.branch_code ? ` (${c.branch_code})` : ''}`
                        : (lang === 'ta' ? 'அனைத்து கிளைகள்' : 'All Branches')}
                    </span>
                  </span>
                  <span className="text-[10px] text-gray-400 font-bold shrink-0">
                    {c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}
                  </span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {showForm && (
        <CustomerFormModal
          customer={editing}
          branches={branches}
          userBranchId={effectiveBranchId}
          effectiveBranchName={effectiveBranchName}
          effectiveBranchCode={effectiveBranchCode}
          isBranchRestricted={isBranchRestricted}
          lang={lang}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); load() }}
        />
      )}

      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async () => {
          try {
            await deleteCustomer(confirmDelete.id)
            toast.success(lang === 'ta' ? 'வாடிக்கையாளர் நீக்கப்பட்டார்' : 'Customer deleted')
            load()
          } catch (err) {
            toast.error(lang === 'ta' ? 'நீக்குவதில் பிழை ஏற்பட்டது' : 'Failed to delete customer')
          }
        }}
        title={lang === 'ta' ? 'வாடிக்கையாளரை நீக்கவா?' : 'Delete Customer?'}
        message={
          lang === 'ta'
            ? `"${confirmDelete?.name}" வாடிக்கையாளரை நீக்க விரும்புகிறீர்களா? இவர்களின் முந்தைய பில்கள் பாதுகாக்கப்படும்.`
            : `Delete customer "${confirmDelete?.name}"? Past invoices associated with this customer will be preserved.`
        }
        confirmLabel={lang === 'ta' ? 'நீக்கு' : 'Delete'}
        danger
      />

      {/* Pay Later Customer Dues Settlement Modal */}
      <PayLaterSettlementModal
        isOpen={showSettlementModal}
        onClose={() => {
          setShowSettlementModal(false)
          setSettlementCustomer(null)
        }}
        customers={customers}
        invoices={invoices}
        initialCustomer={settlementCustomer}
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

function CustomerFormModal({
  customer,
  branches = [],
  userBranchId = '',
  effectiveBranchName = '',
  effectiveBranchCode = '',
  isBranchRestricted = false,
  lang,
  onClose,
  onSaved
}) {
  const toast = useToast()
  const initialBranch = branches.find(b => b.id === (customer?.branch_id || userBranchId))
  const [form, setForm] = useState({
    name: customer?.name || '',
    phone: customer?.phone || '',
    gst_number: customer?.gst_number || '',
    address: customer?.address || '',
    email: customer?.email || '',
    branch_id: isBranchRestricted ? userBranchId : (customer?.branch_id || userBranchId || ''),
    branch_name: isBranchRestricted ? effectiveBranchName : (customer?.branch_name || initialBranch?.name || ''),
    branch_code: isBranchRestricted ? effectiveBranchCode : (customer?.branch_code || initialBranch?.code || ''),
  })
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) {
      toast.error(lang === 'ta' ? 'வாடிக்கையாளர் பெயர் அவசியம்' : 'Customer name is required')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        gst_number: form.gst_number ? form.gst_number.trim().toUpperCase() : null,
        address: form.address.trim() || null,
        email: form.email.trim() || null,
        branch_id: isBranchRestricted ? userBranchId : (form.branch_id || null),
        branch_name: isBranchRestricted ? effectiveBranchName : (form.branch_name || null),
        branch_code: isBranchRestricted ? effectiveBranchCode : (form.branch_code || null),
      }
      if (customer) {
        await updateCustomer(customer.id, payload)
        toast.success(lang === 'ta' ? 'வாடிக்கையாளர் விவரம் புதுப்பிக்கப்பட்டது' : 'Customer updated successfully')
      } else {
        await createCustomer(payload)
        toast.success(lang === 'ta' ? 'புதிய வாடிக்கையாளர் சேர்க்கப்பட்டார்' : 'Customer added successfully')
      }
      onSaved()
    } catch (err) {
      toast.error(err.message || (lang === 'ta' ? 'சேமிப்பதில் பிழை ஏற்பட்டது' : 'Failed to save customer'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={
        customer
          ? (lang === 'ta' ? 'வாடிக்கையாளர் விவரம் திருத்து' : 'Edit Customer')
          : (lang === 'ta' ? 'புதிய வாடிக்கையாளர் சேர்க்க' : 'Add New Customer')
      }
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Branch Display / Selection */}
        {isBranchRestricted ? (
          <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-xs flex items-center justify-between shadow-2xs">
            <span className="font-bold text-gray-700">{lang === 'ta' ? 'நியமிக்கப்படும் கிளை:' : 'Assigned Branch:'}</span>
            <span className="font-black text-[#0B3B82] flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-[#D31018]" />
              {effectiveBranchName} ({effectiveBranchCode})
            </span>
          </div>
        ) : (
          <div className="space-y-1">
            <label className="block text-xs font-bold text-gray-700">
              {lang === 'ta' ? 'கிளை (Branch)' : 'Associated Branch'}
            </label>
            <select
              value={form.branch_id}
              onChange={(e) => {
                const b = branches.find((item) => item.id === e.target.value)
                setForm({
                  ...form,
                  branch_id: e.target.value,
                  branch_name: b?.name || '',
                  branch_code: b?.code || '',
                })
              }}
              className="w-full px-3 py-2 text-xs font-bold text-[#0B3B82] rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82] shadow-xs cursor-pointer"
            >
              <option value="">{lang === 'ta' ? 'அனைத்து கிளைகள் (General / All Branches)' : 'All Branches / General'}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>
        )}

        <Input
          label={lang === 'ta' ? 'வாடிக்கையாளர் பெயர் *' : 'Customer Name *'}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="e.g. Meenakshi Stores"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label={lang === 'ta' ? 'தொலைபேசி எண்' : 'Phone / Mobile'}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="+91 98421 00000"
          />
          <Input
            label={lang === 'ta' ? 'ஜிஎஸ்டி எண் (GSTIN / GST No)' : 'GSTIN / GST Number'}
            value={form.gst_number}
            onChange={(e) => setForm({ ...form, gst_number: e.target.value.toUpperCase() })}
            placeholder="e.g. 33AAAAA0000A1Z5"
            maxLength={15}
          />
        </div>
        <Input
          label={lang === 'ta' ? 'மின்னஞ்சல் (Email)' : 'Email'}
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          placeholder="customer@example.com"
        />
        <Textarea
          label={lang === 'ta' ? 'முகவரி' : 'Address'}
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
          placeholder="Door No, Street, City, Pincode"
          rows={2}
        />
        <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
          <Button type="button" variant="outline" onClick={onClose}>
            {lang === 'ta' ? 'ரத்து' : 'Cancel'}
          </Button>
          <Button
            type="submit"
            disabled={saving}
            className="bg-[#0B3B82] hover:bg-[#072B63] text-white font-bold"
          >
            {saving
              ? (lang === 'ta' ? 'சேமிக்கப்படுகிறது...' : 'Saving...')
              : customer
              ? (lang === 'ta' ? 'புதுப்பிக்க' : 'Update')
              : (lang === 'ta' ? 'சேர்க்க' : 'Add Customer')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
