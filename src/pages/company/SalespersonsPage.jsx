import { useState, useEffect } from 'react'
import {
  Plus, Power, PowerOff, UserCheck, Users, GitBranch,
  Phone, Receipt, IndianRupee, ShieldCheck, Search, Trash2, Edit2
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { getSalespersonsWithStats, toggleUserActive, deleteSalesperson } from '../../services/companyService'
import { getBranches } from '../../services/branchService'
import { createUserAccount, updateSalespersonAccount } from '../../services/authService'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Badge } from '../../components/common/Badge'
import { Modal } from '../../components/common/Modal'
import { Input, Select, PasswordInput } from '../../components/common/Form'
import { EmptyState } from '../../components/common/EmptyState'
import { InlineLoader } from '../../components/common/Spinner'
import { useToast } from '../../components/common/Toast'
import { formatDate, formatCurrency, getInitials } from '../../utils/format'

export function SalespersonsPage() {
  const { companyId } = useAuth()
  const { t, lang } = useLanguage()
  const toast = useToast()
  const [salespersons, setSalespersons] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingSp, setEditingSp] = useState(null)
  const [search, setSearch] = useState('')
  const [deletingSp, setDeletingSp] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const [list, bList] = await Promise.all([
        getSalespersonsWithStats(),
        getBranches()
      ])
      setSalespersons(list || [])
      setBranches(bList || [])
    } catch (err) {
      console.error('Failed to load salespersons:', err)
      toast.error(lang === 'ta' ? 'விற்பனையாளர்கள் தகவலை ஏற்றுவதில் பிழை' : 'Failed to load salespersons')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    const onUpdated = () => load()
    window.addEventListener('ns_local_staff_updated', onUpdated)
    window.addEventListener('storage', onUpdated)
    return () => {
      window.removeEventListener('ns_local_staff_updated', onUpdated)
      window.removeEventListener('storage', onUpdated)
    }
  }, [])

  const handleToggle = async (user) => {
    try {
      await toggleUserActive(user.id, companyId, !user.is_active)
      toast.success(
        user.is_active
          ? (lang === 'ta' ? 'விற்பனையாளர் முடக்கப்பட்டது' : 'Salesperson deactivated')
          : (lang === 'ta' ? 'விற்பனையாளர் இயக்கப்பட்டது' : 'Salesperson activated')
      )
      load()
    } catch (err) {
      toast.error(lang === 'ta' ? 'நிலை மாற்றத்தில் பிழை ஏற்பட்டது' : 'Failed to update salesperson status')
    }
  }

  const handleDelete = async () => {
    if (!deletingSp) return
    setDeleting(true)
    try {
      await deleteSalesperson(deletingSp.id)
      toast.success(lang === 'ta' ? 'விற்பனையாளர் நீக்கப்பட்டார்' : 'Salesperson deleted successfully')
      setDeletingSp(null)
      load()
    } catch (err) {
      toast.error(lang === 'ta' ? 'நீக்குவதில் பிழை ஏற்பட்டது' : 'Failed to delete salesperson')
    } finally {
      setDeleting(false)
    }
  }

  const filtered = salespersons.filter((s) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      (s.full_name && s.full_name.toLowerCase().includes(q)) ||
      (s.phone && s.phone.includes(q)) ||
      (s.branchName && s.branchName.toLowerCase().includes(q))
    )
  })

  const totalBillsAll = salespersons.reduce((sum, s) => sum + (s.billsCount || 0), 0)
  const activeCount = salespersons.filter((s) => s.is_active).length

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-[#0B3B82] tracking-tight flex items-center gap-2">
            {t('sp_page_title')}
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            {t('sp_page_sub')}
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingSp(null)
            setShowForm(true)
          }}
          className="bg-[#D31018] hover:bg-red-700 text-white font-bold"
        >
          <Plus className="w-4 h-4" /> {t('sp_add_btn')}
        </Button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-gray-200 shadow-xs flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#0B3B82] flex items-center justify-center font-bold">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-gray-500 font-bold uppercase">{t('sp_total_operators')}</p>
            <p className="text-xl font-black text-gray-900">{salespersons.length}</p>
            <p className="text-[10px] text-emerald-600 font-bold">{activeCount} {t('sp_active_counters')}</p>
          </div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-gray-200 shadow-xs flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-[#D31018] flex items-center justify-center font-bold">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-gray-500 font-bold uppercase">{t('sp_total_bills_billed')}</p>
            <p className="text-xl font-black text-[#D31018]">{totalBillsAll}</p>
            <p className="text-[10px] text-gray-500 font-medium">{t('col_bills_created')}</p>
          </div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-gray-200 shadow-xs flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
            <GitBranch className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-gray-500 font-bold uppercase">{t('sp_covered_branches')}</p>
            <p className="text-xl font-black text-gray-900">{branches.length}</p>
            <p className="text-[10px] text-gray-500 font-medium">{t('nav_branches')}</p>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="max-w-md">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('sp_search_placeholder')}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82]"
          />
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <InlineLoader message={lang === 'ta' ? 'விபரங்கள் ஏற்றப்படுகின்றன...' : 'Loading salespersons & billing statistics...'} />
      ) : filtered.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={UserCheck}
            title={t('sp_no_found')}
            message={t('sp_no_found_desc')}
            action={
              <Button onClick={() => setShowForm(true)} className="bg-[#D31018] text-white">
                <Plus className="w-4 h-4" /> {t('sp_add_btn')}
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden md:block bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#0B3B82] text-white uppercase font-black tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">{t('col_salesperson')}</th>
                  <th className="py-3.5 px-4">{t('col_mobile')}</th>
                  <th className="py-3.5 px-4">{t('col_branch')}</th>
                  <th className="py-3.5 px-4 text-center">{t('col_bills_created')}</th>
                  <th className="py-3.5 px-4 text-right">{t('col_total_sales')}</th>
                  <th className="py-3.5 px-4 text-center">{t('col_status')}</th>
                  <th className="py-3.5 px-4 text-right">{t('col_action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-medium">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-blue-50/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-black shadow-xs ${
                            s.is_active ? 'bg-[#0B3B82] text-white' : 'bg-gray-200 text-gray-500'
                          }`}
                        >
                          {getInitials(s.full_name)}
                        </div>
                        <div>
                          <p className="font-black text-gray-900 text-sm">{s.full_name}</p>
                          <p className="text-[10px] text-gray-400">{t('sp_joined')} {formatDate(s.created_at)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 text-gray-700 font-bold">
                        <Phone className="w-3.5 h-3.5 text-gray-400" />
                        <span>{s.phone || '-'}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-[#0B3B82] font-bold border border-blue-200">
                        <GitBranch className="w-3.5 h-3.5" />
                        <span>{s.branchName}</span>
                        {s.branchCode && (
                          <span className="text-[9px] bg-[#0B3B82] text-white px-1.5 py-0.2 rounded font-mono">
                            {s.branchCode}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-red-50 text-[#D31018] font-black text-xs border border-red-200">
                        <Receipt className="w-3.5 h-3.5" />
                        {s.billsCount}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span className="font-black text-gray-900 text-sm">
                        {formatCurrency(s.totalSales)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <Badge variant={s.is_active ? 'success' : 'error'}>
                        {s.is_active ? t('status_active') : t('status_inactive')}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggle(s)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-xs cursor-pointer ${
                            s.is_active
                              ? 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                          title={s.is_active ? 'Deactivate account' : 'Activate account'}
                        >
                          {s.is_active ? (
                            <>
                              <PowerOff className="w-3.5 h-3.5 text-red-600 stroke-[2.5]" />
                              <span>{t('btn_deactivate')}</span>
                            </>
                          ) : (
                            <>
                              <Power className="w-3.5 h-3.5 stroke-[2.5]" />
                              <span>{t('btn_activate')}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingSp(s)
                            setShowForm(true)
                          }}
                          className="p-1.5 rounded-xl text-[#0B3B82] hover:bg-blue-50 transition-colors cursor-pointer"
                          title={lang === 'ta' ? 'திருத்துக' : 'Edit Salesperson'}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeletingSp(s)}
                          className="p-1.5 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Delete Salesperson"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile / Small Screens Card Grid */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filtered.map((s) => (
              <Card key={s.id} className="p-4 border border-gray-200 shadow-xs">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center text-xs font-black ${
                        s.is_active ? 'bg-[#0B3B82] text-white' : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      {getInitials(s.full_name)}
                    </div>
                    <div>
                      <h3 className="font-black text-gray-900 text-sm">{s.full_name}</h3>
                      <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5 font-medium">
                        <Phone className="w-3 h-3 text-gray-400" />
                        {s.phone || '-'}
                      </p>
                    </div>
                  </div>
                  <Badge variant={s.is_active ? 'success' : 'error'}>
                    {s.is_active ? t('status_active') : t('status_inactive')}
                  </Badge>
                </div>

                {/* Branch and stats pill */}
                <div className="grid grid-cols-2 gap-2 my-3 p-2.5 bg-gray-50 rounded-xl text-xs">
                  <div>
                    <span className="text-[10px] text-gray-400 block font-bold uppercase">{t('col_branch')}</span>
                    <span className="font-bold text-[#0B3B82] flex items-center gap-1 truncate">
                      <GitBranch className="w-3 h-3" />
                      {s.branchName}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-gray-400 block font-bold uppercase">{t('col_bills_created')}</span>
                    <span className="font-black text-[#D31018]">{s.billsCount}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                  <div>
                    <span className="text-[10px] text-gray-400 block">{t('col_total_sales')}</span>
                    <span className="font-black text-gray-900">{formatCurrency(s.totalSales)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggle(s)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 transition-all shadow-xs cursor-pointer ${
                        s.is_active
                          ? 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {s.is_active ? (
                        <>
                          <PowerOff className="w-3.5 h-3.5" />
                          <span>{t('btn_deactivate')}</span>
                        </>
                      ) : (
                        <>
                          <Power className="w-3.5 h-3.5" />
                          <span>{t('btn_activate')}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSp(s)
                        setShowForm(true)
                      }}
                      className="p-1.5 rounded-xl text-[#0B3B82] hover:bg-blue-50 transition-colors cursor-pointer"
                      title={lang === 'ta' ? 'திருத்துக' : 'Edit Salesperson'}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingSp(s)}
                      className="p-1.5 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      title="Delete Salesperson"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Admin Add / Edit Salesperson Modal */}
      {showForm && (
        <SalespersonFormModal
          branches={branches}
          companyId={companyId}
          editingSp={editingSp}
          onClose={() => {
            setShowForm(false)
            setEditingSp(null)
          }}
          onCreated={() => {
            setShowForm(false)
            setEditingSp(null)
            load()
          }}
        />
      )}

      {/* Delete Salesperson Confirmation Modal */}
      {deletingSp && (
        <Modal
          isOpen={true}
          onClose={() => setDeletingSp(null)}
          title={lang === 'ta' ? 'விற்பனையாளரை நீக்கவா?' : 'Delete Salesperson'}
          size="sm"
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <p className="text-sm font-black text-gray-900">{deletingSp.full_name}</p>
                <p className="text-xs text-gray-500 mt-1">
                  {lang === 'ta'
                    ? 'இந்த விற்பனையாளரை நிரந்தரமாக நீக்க விரும்புகிறீர்களா? இவர்கள் இனி உள்நுழையவோ பில் போடவோ முடியாது.'
                    : 'Are you sure you want to permanently delete this salesperson? They will no longer be able to log in or create bills.'}
                </p>
                {deletingSp.branchName && (
                  <p className="text-[11px] font-bold text-[#0B3B82] mt-1.5">
                    {lang === 'ta' ? 'கிளை' : 'Branch'}: {deletingSp.branchName}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-gray-100">
              <Button
                variant="outline"
                onClick={() => setDeletingSp(null)}
                disabled={deleting}
              >
                {lang === 'ta' ? 'ரத்து' : 'Cancel'}
              </Button>
              <Button
                variant="danger"
                onClick={handleDelete}
                disabled={deleting}
                className="bg-red-600 hover:bg-red-700 text-white font-black"
              >
                <Trash2 className="w-4 h-4" />
                <span>{deleting ? (lang === 'ta' ? 'நீக்கப்படுகிறது...' : 'Deleting...') : (lang === 'ta' ? 'நீக்குக' : 'Delete')}</span>
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

function SalespersonFormModal({ branches, companyId, editingSp, onClose, onCreated }) {
  const { t, lang } = useLanguage()
  const toast = useToast()
  const [form, setForm] = useState({
    fullName: editingSp?.full_name || '',
    phone: editingSp?.phone || '',
    branchId: editingSp?.branch_id || (branches && branches.length > 0 ? branches[0].id : ''),
    email: editingSp?.login_id || '',
    password: '',
  })
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.fullName.trim()) {
      toast.error(t('enter_name_error'))
      return
    }
    if (!form.phone.trim()) {
      toast.error(t('enter_phone_error'))
      return
    }
    if (!editingSp && (!form.password || form.password.length < 4)) {
      toast.error(lang === 'ta' ? 'கடவுச்சொல் குறைந்தது 4 எழுத்துக்கள் இருக்க வேண்டும்' : 'Password must be at least 4 characters')
      return
    }
    if (editingSp && form.password && form.password.length < 4) {
      toast.error(lang === 'ta' ? 'கடவுச்சொல் குறைந்தது 4 எழுத்துக்கள் இருக்க வேண்டும்' : 'Password must be at least 4 characters')
      return
    }

    setSaving(true)
    try {
      const cleanPhone = form.phone.replace(/[^0-9]/g, '')
      const finalEmail = form.email.trim() || ''

      if (editingSp) {
        const branchObj = branches.find(b => b.id === form.branchId)
        const updates = {
          full_name: form.fullName.trim(),
          phone: cleanPhone,
          branch_id: form.branchId || editingSp.branch_id,
          branch_name: branchObj?.name || editingSp.branchName || '',
          branch_code: branchObj?.code || editingSp.branchCode || '',
        }
        if (finalEmail) updates.login_id = finalEmail.toLowerCase()
        if (form.password.trim()) updates.password = form.password.trim()

        await updateSalespersonAccount(editingSp.id, updates)
        toast.success(lang === 'ta' ? 'விற்பனையாளர் விவரம் புதுப்பிக்கப்பட்டது' : 'Salesperson updated successfully')
      } else {
        await createUserAccount(
          finalEmail,
          form.password,
          form.fullName.trim(),
          cleanPhone,
          companyId,
          'billing_operator',
          form.branchId || null
        )
        toast.success(lang === 'ta' ? 'விற்பனையாளர் கணக்கு உருவாக்கப்பட்டது' : 'Salesperson account created successfully')
      }

      onCreated()
    } catch (err) {
      toast.error(err.message || (lang === 'ta' ? 'விற்பனையாளர் சேமிக்க முடியவில்லை' : 'Failed to save salesperson'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={editingSp ? (lang === 'ta' ? 'விற்பனையாளரைத் திருத்துக' : 'Edit Salesperson') : t('sp_add_btn')}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label={`${t('field_full_name')} *`}
          value={form.fullName}
          onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          placeholder="e.g. K. Ramesh"
          required
          autoFocus
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label={`${t('field_mobile')} *`}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="10-digit number"
            required
          />

          <div>
            <label className="text-xs font-bold text-gray-700 mb-1.5 block">
              {t('field_select_branch')} *
            </label>
            <select
              value={form.branchId}
              onChange={(e) => setForm({ ...form, branchId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-bold text-[#0B3B82] bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B82]"
              required
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label={lang === 'ta' ? 'உள்நுழைவு ஐடி / மின்னஞ்சல்' : 'Login ID / Email'}
            type="text"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder={lang === 'ta' ? 'விருப்பத்தேர்வு (தேவைப்பட்டால் மட்டும்)' : 'Optional (defaults to phone)'}
          />
          <PasswordInput
            label={`${t('field_password')} ${editingSp ? '' : '*'}`}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder={editingSp ? (lang === 'ta' ? 'மாற்ற வேண்டுமெனில் மட்டும்' : 'Leave blank to keep current') : 'Min 4 characters'}
            required={!editingSp}
          />
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('btn_cancel')}
          </Button>
          <Button
            type="submit"
            disabled={saving}
            className="bg-[#0B3B82] hover:bg-[#072B63] text-white font-bold"
          >
            {saving
              ? (lang === 'ta' ? 'சேமிக்கப்படுகிறது...' : 'Saving...')
              : editingSp
                ? (lang === 'ta' ? 'புதுப்பிக்க' : 'Update Salesperson')
                : t('btn_create_sp')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
