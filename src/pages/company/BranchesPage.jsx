import { useState, useEffect } from 'react'
import {
  Plus, Building2, MapPin, Phone, CheckCircle, Power, Edit2,
  Key, ShieldCheck, User, Lock, AlertCircle
} from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import { getBranches, createBranch, updateBranch } from '../../services/branchService'
import { getBranchManagerAccount, saveBranchManagerAccount } from '../../services/authService'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Badge } from '../../components/common/Badge'
import { Modal } from '../../components/common/Modal'
import { Input, PasswordInput } from '../../components/common/Form'
import { InlineLoader } from '../../components/common/Spinner'
import { useToast } from '../../components/common/Toast'

export function BranchesPage() {
  const toast = useToast()
  const { t, lang } = useLanguage()
  const [branches, setBranches] = useState([])
  const [managers, setManagers] = useState({})
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingBranch, setEditingBranch] = useState(null)
  const [managingLoginBranch, setManagingLoginBranch] = useState(null)

  const [form, setForm] = useState({
    name: '',
    code: '',
    address: '',
    phone: '',
    is_head_office: false,
  })
  const [saving, setSaving] = useState(false)

  const loadBranches = async () => {
    setLoading(true)
    try {
      const data = await getBranches()
      const bList = data || []
      setBranches(bList)

      // Load branch manager accounts for each branch
      const mgrMap = {}
      for (const b of bList) {
        try {
          const mgr = await getBranchManagerAccount(b.id)
          if (mgr) mgrMap[b.id] = mgr
        } catch (e) {
          // ignore
        }
      }
      setManagers(mgrMap)
    } catch (err) {
      toast.error(lang === 'ta' ? 'கிளைகள் ஏற்றப்படவில்லை' : 'Failed to load branches')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadBranches()
  }, [])

  const handleOpenAdd = () => {
    setEditingBranch(null)
    setForm({ name: '', code: '', address: '', phone: '', is_head_office: false })
    setShowModal(true)
  }

  const handleOpenEdit = (b) => {
    setEditingBranch(b)
    setForm({
      name: b.name,
      code: b.code,
      address: b.address || '',
      phone: b.phone || '',
      is_head_office: b.is_head_office || false
    })
    setShowModal(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!form.name || !form.code) {
      toast.error(lang === 'ta' ? 'கிளையின் பெயர் மற்றும் குறியீடு தேவை' : 'Branch name and code are required')
      return
    }

    setSaving(true)
    try {
      if (editingBranch) {
        await updateBranch(editingBranch.id, form)
        toast.success(lang === 'ta' ? 'கிளை புதுப்பிக்கப்பட்டது' : 'Branch updated successfully')
      } else {
        await createBranch(form)
        toast.success(lang === 'ta' ? 'புதிய கிளை சேர்க்கப்பட்டது' : 'New Branch added successfully')
      }
      setShowModal(false)
      loadBranches()
    } catch (err) {
      toast.error(err.message || (lang === 'ta' ? 'சேமிப்பதில் பிழை ஏற்பட்டது' : 'Failed to save branch'))
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (b) => {
    try {
      await updateBranch(b.id, { is_active: !b.is_active })
      toast.success(
        b.is_active
          ? (lang === 'ta' ? 'கிளை முடக்கப்பட்டது' : 'Branch deactivated')
          : (lang === 'ta' ? 'கிளை இயக்கப்பட்டது' : 'Branch activated')
      )
      loadBranches()
    } catch (err) {
      toast.error(lang === 'ta' ? 'நிலை மாற்றத்தில் பிழை ஏற்பட்டது' : 'Failed to update branch status')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-navy-900">{t('branch_page_title')}</h2>
          <p className="text-sm text-navy-400 mt-1">
            {lang === 'ta'
              ? 'கிளைகள் மற்றும் ஒவ்வொரு கிளைக்கான உள்நுழைவு கணக்குகளை (Branch Login) நிர்வகிக்கவும்'
              : 'Manage store locations and assign Branch Manager login credentials'}
          </p>
        </div>
        <Button onClick={handleOpenAdd} className="bg-nsred-600 hover:bg-nsred-700 text-white font-bold">
          <Plus className="w-4 h-4 mr-1.5" /> {t('branch_add_btn')}
        </Button>
      </div>

      {loading ? (
        <InlineLoader message={lang === 'ta' ? 'கிளைகள் ஏற்றப்படுகின்றன...' : 'Loading branches...'} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {branches.map((b) => {
            const mgr = managers[b.id]
            return (
              <Card key={b.id} className="p-5 border-t-4 border-t-[#D31018] hover:shadow-md transition-shadow flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-red-50 text-[#D31018] flex items-center justify-center font-bold">
                        {b.code}
                      </div>
                      <div>
                        <h3 className="font-semibold text-navy-900 flex items-center gap-1.5">
                          {b.name}
                          {b.is_head_office && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-100 text-amber-800 font-bold">
                              HO
                            </span>
                          )}
                        </h3>
                        <p className="text-xs text-navy-400">Prefix Code: {b.code}</p>
                      </div>
                    </div>

                    <Badge variant={b.is_active ? 'success' : 'error'}>
                      {b.is_active ? t('status_active') : t('status_inactive')}
                    </Badge>
                  </div>

                  <div className="space-y-1.5 text-xs text-navy-600 mb-3 bg-gray-50 p-2.5 rounded-xl">
                    <p className="flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
                      <span>{b.address || (lang === 'ta' ? 'முகவரி குறிப்பிடப்படவில்லை' : 'Address not configured')}</span>
                    </p>
                    {b.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span>{b.phone}</span>
                      </p>
                    )}
                  </div>

                  {/* Branch Login Details Box (Created by NS Admin) */}
                  <div className="mb-4 p-3 rounded-xl border transition-all bg-gradient-to-br from-blue-50/50 to-white border-blue-200">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-black uppercase text-[#0B3B82] flex items-center gap-1">
                        <Key className="w-3 h-3 text-amber-500" />
                        {lang === 'ta' ? 'கிளை உள்நுழைவு விபரம்' : 'Branch Login Account'}
                      </span>
                      {mgr ? (
                        <Badge variant="success" size="sm">{lang === 'ta' ? 'இயங்குகிறது' : 'Configured'}</Badge>
                      ) : (
                        <Badge variant="warning" size="sm">{lang === 'ta' ? 'இல்லை' : 'Not Set'}</Badge>
                      )}
                    </div>

                    {mgr ? (
                      <div className="text-xs space-y-0.5">
                        <p className="font-bold text-gray-900 flex items-center justify-between">
                          <span>ID: {mgr.login_id || mgr.phone}</span>
                          <span className="text-[10px] text-gray-400 font-mono">••••••••</span>
                        </p>
                        <p className="text-[11px] text-gray-500">
                          {lang === 'ta' ? 'மேலாளர்:' : 'Manager:'} {mgr.full_name}
                        </p>
                        <button
                          onClick={() => setManagingLoginBranch(b)}
                          className="mt-2 w-full py-1.5 px-2 bg-[#0B3B82] hover:bg-[#072B63] text-white text-[11px] font-bold rounded-lg flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <Key className="w-3 h-3" />
                          <span>{lang === 'ta' ? 'உள்நுழைவு விபரம் மாற்றுக' : 'Manage Login Credentials'}</span>
                        </button>
                      </div>
                    ) : (
                      <div>
                        <p className="text-[11px] text-gray-500 mb-2">
                          {lang === 'ta' ? 'இந்த கிளைக்கு இன்னும் உள்நுழைவு விபரங்கள் உருவாக்கப்படவில்லை.' : 'No login credentials assigned for this branch yet.'}
                        </p>
                        <button
                          onClick={() => setManagingLoginBranch(b)}
                          className="w-full py-1.5 px-2 bg-[#D31018] hover:bg-red-700 text-white text-[11px] font-bold rounded-lg flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-xs"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{lang === 'ta' ? 'கிளை உள்நுழைவை உருவாக்குக' : 'Create Branch Login'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                  <button
                    onClick={() => handleOpenEdit(b)}
                    className="text-xs text-navy-600 hover:text-navy-900 font-medium flex items-center gap-1"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> {lang === 'ta' ? 'திருத்துக' : 'Edit'}
                  </button>
                  <button
                    onClick={() => handleToggleActive(b)}
                    className={`text-xs font-medium flex items-center gap-1 ${
                      b.is_active ? 'text-error-600 hover:text-error-700' : 'text-success-600 hover:text-success-700'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {b.is_active ? t('btn_deactivate') : t('btn_activate')}
                  </button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Branch Form Modal */}
      {showModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowModal(false)}
          title={editingBranch ? (lang === 'ta' ? 'கிளையைத் திருத்துக' : 'Edit Branch') : (lang === 'ta' ? 'புதிய கிளை சேர்க்க' : 'Add New Branch')}
          size="md"
        >
          <form onSubmit={handleSave} className="space-y-4">
            <Input
              label={lang === 'ta' ? 'கிளையின் பெயர் *' : 'Branch Name *'}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Periyakulam Branch"
              required
            />
            <Input
              label={lang === 'ta' ? 'கிளை குறியீடு (பில் எண்ணுக்கு பயன்படும்) *' : 'Branch Code (Used for Invoice Prefix) *'}
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="e.g. PKM or MDU"
              required
            />
            <Input
              label={lang === 'ta' ? 'முகவரி' : 'Address'}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Street, City, Pincode"
            />
            <Input
              label={lang === 'ta' ? 'தொடர்பு தொலைபேசி' : 'Contact Phone'}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+91 94431 00000"
            />
            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="is_ho"
                checked={form.is_head_office}
                onChange={(e) => setForm({ ...form, is_head_office: e.target.checked })}
                className="w-4 h-4 rounded text-nsred-600 focus:ring-nsred-500"
              />
              <label htmlFor="is_ho" className="text-xs font-medium text-navy-700">
                {lang === 'ta' ? 'முதன்மை கிளை / தலைமைக் கிளை' : 'Mark as Head Office / Main Branch'}
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-3">
              <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
                {t('btn_cancel')}
              </Button>
              <Button type="submit" disabled={saving} className="bg-nsred-600 hover:bg-nsred-700 text-white">
                {saving ? (lang === 'ta' ? 'சேமிக்கப்படுகிறது...' : 'Saving...') : editingBranch ? (lang === 'ta' ? 'புதுப்பிக்க' : 'Update Branch') : (lang === 'ta' ? 'உருவாக்குக' : 'Create Branch')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* NS Admin Branch Login Credentials Modal */}
      {managingLoginBranch && (
        <BranchLoginModal
          branch={managingLoginBranch}
          existingManager={managers[managingLoginBranch.id]}
          onClose={() => setManagingLoginBranch(null)}
          onSaved={() => {
            setManagingLoginBranch(null)
            loadBranches()
          }}
        />
      )}
    </div>
  )
}

function BranchLoginModal({ branch, existingManager, onClose, onSaved }) {
  const { lang, t } = useLanguage()
  const toast = useToast()

  const [fullName, setFullName] = useState(existingManager?.full_name || `${branch.name} Manager`)
  const [loginId, setLoginId] = useState(existingManager?.login_id || `${branch.code.toLowerCase()}_branch`)
  const [password, setPassword] = useState(existingManager?.password || 'ns@123')
  const [phone, setPhone] = useState(existingManager?.phone || branch.phone || '')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!loginId.trim()) {
      toast.error(lang === 'ta' ? 'உள்நுழைவு ஐடி தேவை' : 'Login ID is required')
      return
    }
    if (!password.trim() || password.length < 4) {
      toast.error(lang === 'ta' ? 'கடவுச்சொல் குறைந்தது 4 எழுத்துக்கள் இருக்க வேண்டும்' : 'Password must be at least 4 characters')
      return
    }

    setSaving(true)
    try {
      await saveBranchManagerAccount({
        branchId: branch.id,
        fullName: fullName.trim(),
        loginId: loginId.trim(),
        password: password.trim(),
        phone: phone.trim(),
        isActive: true
      })

      toast.success(
        lang === 'ta'
          ? `${branch.name} கிளைக்கான உள்நுழைவு விபரம் சேமிக்கப்பட்டது!`
          : `Branch login credentials created for ${branch.name}!`
      )
      onSaved()
    } catch (err) {
      toast.error(err.message || 'Failed to save branch credentials')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={lang === 'ta' ? `கிளை உள்நுழைவு: ${branch.name} (${branch.code})` : `Branch Login: ${branch.name} (${branch.code})`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950">
          <p className="font-bold flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-amber-600" />
            {lang === 'ta'
              ? 'இந்த விபரங்களை கிளை மேலாளருக்கு வழங்கவும். அவர்கள் உள்நுழைந்து தங்கள் விற்பனையாளர்களைச் சேர்க்கலாம்.'
              : 'Provide these credentials to the branch manager. They can sign in and manage their salespersons.'}
          </p>
        </div>

        <Input
          label={lang === 'ta' ? 'கிளை மேலாளர் பெயர் *' : 'Branch Manager Name *'}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="e.g. M. Sundaram"
          required
        />

        <Input
          label={lang === 'ta' ? 'உள்நுழைவு ஐடி (Username / Mobile / Email) *' : 'Login ID (Username / Mobile / Email) *'}
          value={loginId}
          onChange={(e) => setLoginId(e.target.value)}
          placeholder="e.g. mdu_branch or 9842100000"
          required
        />

        <PasswordInput
          label={lang === 'ta' ? 'கடவுச்சொல் *' : 'Password *'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="e.g. ns@mdu123"
          required
        />

        <Input
          label={lang === 'ta' ? 'தொடர்பு தொலைபேசி எண்' : 'Contact Phone'}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+91 94431 00000"
        />

        <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('btn_cancel')}
          </Button>
          <Button
            type="submit"
            disabled={saving}
            className="bg-[#0B3B82] hover:bg-[#072B63] text-white font-bold"
          >
            {saving ? (lang === 'ta' ? 'சேமிக்கப்படுகிறது...' : 'Saving...') : (lang === 'ta' ? 'உள்நுழைவைச் சேமிக்க' : 'Save Branch Login')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
