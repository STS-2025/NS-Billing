import { useState, useEffect } from 'react'
import {
  Plus, Power, PowerOff, UserCheck, Users, GitBranch,
  Phone, Receipt, Key, Search, Lock, Edit2, Trash2, Lightbulb
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import {
  getBranchSalespersons,
  createSalespersonAccount,
  updateSalespersonAccount,
  deleteSalespersonAccount
} from '../../services/authService'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Badge } from '../../components/common/Badge'
import { Modal } from '../../components/common/Modal'
import { Input, PasswordInput } from '../../components/common/Form'
import { EmptyState } from '../../components/common/EmptyState'
import { InlineLoader } from '../../components/common/Spinner'
import { useToast } from '../../components/common/Toast'
import { formatDate, formatCurrency, getInitials } from '../../utils/format'

export function BranchSalespersonsPage() {
  const { branchId, branchName, branchCode, profile } = useAuth()
  const { t, lang } = useLanguage()
  const toast = useToast()

  const currentBranchId = branchId || profile?.branch_id || (branchCode === 'CBE' || profile?.branch_code === 'CBE' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' : 'c9568dd2-9810-4b09-9917-438f6413d315')
  const currentBranchName = (branchName && branchName !== 'Branch' && branchName !== 'Branch branch')
    ? branchName
    : (profile?.branch_name && profile.branch_name !== 'Branch' && profile.branch_name !== 'Branch branch'
        ? profile.branch_name
        : (currentBranchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'Coimbatore' : 'Madurai'))
  const currentBranchCode = (branchCode && branchCode !== 'Branch')
    ? branchCode
    : (profile?.branch_code || (currentBranchName === 'Coimbatore' ? 'CBE' : 'MDU'))

  const [salespersons, setSalespersons] = useState([])
  const [loading, setLoading] = useState(true)
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingSp, setEditingSp] = useState(null)
  const [deletingSp, setDeletingSp] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [search, setSearch] = useState('')

  const loadData = async () => {
    setLoading(true)
    try {
      const list = await getBranchSalespersons(currentBranchId)
      setSalespersons(list || [])
    } catch (err) {
      console.error('Failed to load branch salespersons:', err)
      toast.error(lang === 'ta' ? 'விற்பனையாளர்கள் தகவலை ஏற்றுவதில் பிழை' : 'Failed to load salespersons')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    const handleUpdate = () => loadData()
    window.addEventListener('ns_local_staff_updated', handleUpdate)
    window.addEventListener('storage', handleUpdate)
    return () => {
      window.removeEventListener('ns_local_staff_updated', handleUpdate)
      window.removeEventListener('storage', handleUpdate)
    }
  }, [currentBranchId])

  const handleToggleStatus = async (sp) => {
    try {
      await updateSalespersonAccount(sp.id, { is_active: !sp.is_active })
      toast.success(
        sp.is_active
          ? (lang === 'ta' ? 'விற்பனையாளர் முடக்கப்பட்டது' : 'Salesperson deactivated')
          : (lang === 'ta' ? 'விற்பனையாளர் இயக்கப்பட்டது' : 'Salesperson activated')
      )
      loadData()
    } catch (err) {
      toast.error('Failed to update status')
    }
  }

  const handleDelete = async () => {
    if (!deletingSp) return
    setDeleting(true)
    try {
      await deleteSalespersonAccount(deletingSp.id)
      toast.success(lang === 'ta' ? 'விற்பனையாளர் நீக்கப்பட்டார்' : 'Salesperson deleted successfully')
      setDeletingSp(null)
      loadData()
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
      (s.login_id && s.login_id.toLowerCase().includes(q)) ||
      (s.phone && s.phone.includes(q))
    )
  })

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-100 text-[#0B3B82] text-xs font-bold mb-1">
            <GitBranch className="w-3.5 h-3.5" />
            {currentBranchName} {currentBranchCode && `(${currentBranchCode})`}
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#0B3B82] tracking-tight">
            {lang === 'ta' ? 'கிளை விற்பனையாளர்கள் மேலாண்மை' : 'Branch Salespersons & Credentials'}
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            {lang === 'ta'
              ? 'உங்கள் கிளையில் பணிபுரியும் விற்பனையாளர்களைச் சேர்க்கவும், அவர்களின் கடவுச்சொல் மற்றும் உள்நுழைவு விபரங்களை உருவாக்கவும்'
              : 'Add salespersons for your branch and manage their login credentials'}
          </p>
        </div>

        <Button
          onClick={() => { setEditingSp(null); setShowAddModal(true) }}
          className="bg-[#D31018] hover:bg-red-700 text-white font-bold"
        >
          <Plus className="w-4 h-4" /> {t('sp_add_btn')}
        </Button>
      </div>

      {/* Search */}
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

      {/* Main Table */}
      {loading ? (
        <InlineLoader message={lang === 'ta' ? 'விற்பனையாளர்கள் ஏற்றப்படுகிறார்கள்...' : 'Loading salespersons...'} />
      ) : filtered.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={UserCheck}
            title={lang === 'ta' ? 'விற்பனையாளர்கள் இன்னும் இல்லை' : 'No salespersons added in this branch'}
            message={lang === 'ta' ? 'விற்பனையாளரின் பெயர் மற்றும் உள்நுழைவு கடவுச்சொல்லை அமைத்து புதிய கணக்கை உருவாக்கவும்.' : 'Click Add Salesperson to create login credentials for your branch counter operators.'}
            action={
              <Button onClick={() => setShowAddModal(true)} className="bg-[#D31018] text-white">
                <Plus className="w-4 h-4" /> {t('sp_add_btn')}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[550px] text-xs text-left">
              <thead className="bg-[#0B3B82] text-white uppercase font-black tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">{t('col_salesperson')}</th>
                  <th className="py-3.5 px-4">{lang === 'ta' ? 'உள்நுழைவு ஐடி / கைபேசி' : 'Login ID / Phone'}</th>
                  <th className="py-3.5 px-4">{lang === 'ta' ? 'கடவுச்சொல்' : 'Password'}</th>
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
                          <p className="text-[10px] text-gray-400">
                            {t('sp_joined')} {formatDate(s.created_at)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-gray-800">
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-gray-400" />
                        <span>{s.login_id || s.phone || '-'}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-gray-100 text-gray-700 font-bold border border-gray-200">
                        {s.password ? '••••••••' : '123456 (Default)'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <Badge variant={s.is_active ? 'success' : 'error'}>
                        {s.is_active ? t('status_active') : t('status_inactive')}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() => { setEditingSp(s); setShowAddModal(true) }}
                          className="px-2.5 py-1.5 text-xs font-bold text-[#0B3B82] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>{lang === 'ta' ? 'திருத்து' : 'Edit'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleStatus(s)}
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
        </div>
      )}

      {/* Add / Edit Salesperson Modal */}
      {showAddModal && (
        <SalespersonCredentialsModal
          salesperson={editingSp}
          branchId={currentBranchId}
          branchName={currentBranchName}
          branchCode={currentBranchCode}
          onClose={() => setShowAddModal(false)}
          onSaved={() => {
            setShowAddModal(false)
            loadData()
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
                <p className="text-[11px] font-bold text-[#0B3B82] mt-1.5">
                  {lang === 'ta' ? 'உள்நுழைவு ஐடி' : 'Login ID'}: {deletingSp.login_id || deletingSp.phone}
                </p>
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

function SalespersonCredentialsModal({ salesperson, branchId, branchName, branchCode, onClose, onSaved }) {
  const { t, lang } = useLanguage()
  const toast = useToast()

  const [fullName, setFullName] = useState(salesperson?.full_name || '')
  const [loginId, setLoginId] = useState(salesperson?.login_id || salesperson?.phone || '')
  const [password, setPassword] = useState(salesperson?.password || '')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!fullName.trim()) {
      toast.error(t('enter_name_error'))
      return
    }
    if (!loginId.trim()) {
      toast.error(lang === 'ta' ? 'உள்நுழைவு ஐடி / கைபேசி எண் தேவை' : 'Login ID / Phone is required')
      return
    }
    if (!password.trim() || password.length < 4) {
      toast.error(lang === 'ta' ? 'கடவுச்சொல் குறைந்தது 4 எழுத்துக்கள் இருக்க வேண்டும்' : 'Password must be at least 4 characters')
      return
    }

    setSaving(true)
    try {
      if (salesperson) {
        await updateSalespersonAccount(salesperson.id, {
          full_name: fullName.trim(),
          login_id: loginId.trim(),
          phone: loginId.trim(),
          password: password.trim(),
          branch_id: branchId,
          branch_name: branchName,
          branch_code: branchCode
        })
        toast.success(lang === 'ta' ? 'விற்பனையாளர் விபரங்கள் புதுப்பிக்கப்பட்டன' : 'Salesperson updated successfully')
      } else {
        await createSalespersonAccount({
          branchId,
          branchName,
          branchCode,
          fullName: fullName.trim(),
          loginId: loginId.trim(),
          phone: loginId.trim(),
          password: password.trim()
        })
        toast.success(lang === 'ta' ? 'விற்பனையாளர் கணக்கு உருவாக்கப்பட்டது' : 'Salesperson created successfully')
      }
      onSaved()
    } catch (err) {
      toast.error(err.message || 'Failed to save salesperson')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={salesperson ? (lang === 'ta' ? 'விற்பனையாளர் விபரங்களை மாற்றுக' : 'Edit Salesperson Credentials') : (lang === 'ta' ? 'புதிய விற்பனையாளர் சேர்க்க' : 'Add Branch Salesperson')}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Fixed Branch Indicator */}
        <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl text-xs flex items-center justify-between">
          <span className="font-bold text-gray-700">{lang === 'ta' ? 'நியமிக்கப்படும் கிளை:' : 'Assigned Branch:'}</span>
          <span className="font-black text-[#0B3B82] flex items-center gap-1">
            <GitBranch className="w-3.5 h-3.5" />
            {branchName || currentBranchName || 'Coimbatore'} {branchCode ? `(${branchCode})` : (currentBranchCode ? `(${currentBranchCode})` : '')}
          </span>
        </div>

        <Input
          label={`${t('field_full_name')} *`}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="e.g. K. Murugan"
          required
          autoFocus
        />

        <Input
          label={lang === 'ta' ? 'உள்நுழைவு ஐடி / மொபைல் எண் *' : 'Login ID / Mobile Number *'}
          value={loginId}
          onChange={(e) => setLoginId(e.target.value)}
          placeholder="e.g. 9842100000 or murugan_mdu"
          required
        />

        <PasswordInput
          label={`${t('field_password')} *`}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="e.g. pass123"
          required
        />

        <p className="text-[11px] text-gray-500 flex items-center gap-1.5">
          <Lightbulb className="w-3.5 h-3.5 shrink-0 text-amber-600" />
          <span>
            {lang === 'ta'
              ? 'இந்த உள்நுழைவு ஐடி மற்றும் கடவுச்சொல்லைப் பயன்படுத்தி விற்பனையாளர் உள்நுழைந்து பில்லிங் செய்யலாம்.'
              : 'The salesperson will use this Login ID and password to sign into the POS counter.'}
          </span>
        </p>

        <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('btn_cancel')}
          </Button>
          <Button
            type="submit"
            disabled={saving}
            className="bg-[#0B3B82] hover:bg-[#072B63] text-white font-bold"
          >
            {saving ? (lang === 'ta' ? 'சேமிக்கப்படுகிறது...' : 'Saving...') : (lang === 'ta' ? 'சேமிக்க' : 'Save Credentials')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
