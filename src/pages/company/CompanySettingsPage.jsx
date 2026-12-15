import { useState, useEffect } from 'react'
import {
  Settings, Save, Building2, Image as ImageIcon, FileText, Lock,
  Upload, Check, ShieldCheck, Eye, RefreshCw, Sparkles, Hash, Lightbulb, GitBranch
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { useCompany } from '../../context/CompanyContext'
import { getCompanySettings, updateCompanySettings } from '../../services/companyService'
import { uploadProductImage } from '../../services/productService'
import { getAdminPassword, saveAdminPassword } from '../../services/authService'
import { getBranches, getBranchSettings, saveBranchSettings, getDefaultBranchSettings } from '../../services/branchService'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Input, Textarea, PasswordInput } from '../../components/common/Form'
import { InlineLoader } from '../../components/common/Spinner'
import { useToast } from '../../components/common/Toast'
import nsLogo from '../../assets/ns-logo.png'

export function CompanySettingsPage() {
  const { profile, refreshProfile } = useAuth()
  const { company, updateCompany } = useCompany()
  const { t, lang } = useLanguage()
  const toast = useToast()

  const [activeTab, setActiveTab] = useState('general') // 'general' | 'logo' | 'invoice' | 'security'
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Company Details Form State
  const [form, setForm] = useState({
    name: company?.name || 'N.S. Muthiah & Sons - NS Asafoetida',
    brand_name: company?.brand_name || 'NS Asafoetida',
    heritage_text: company?.heritage_text || '72 ஆண்டு பாரம்பரியம் (72 Years of Tradition)',
    address: company?.address || '43-43A, Chitrakara Street, Madurai-625001, Tamil Nadu',
    phone: company?.phone || '+91 (452) 2323966',
    email: company?.email || 'info@nsasafoetida.com',
    gst_number: company?.gst_number || '33AABCN1234F1Z5',
    logo_url: company?.logo_url || '',
    invoice_prefix: company?.invoice_prefix || 'NS',
  })

  // Password Change State
  const [securityForm, setSecurityForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [savingPassword, setSavingPassword] = useState(false)

  // Branch Invoice Series Management State (For editing each branch's invoice prefix and next number)
  const [branches, setBranches] = useState([])
  const [selectedBranchId, setSelectedBranchId] = useState('')
  const [branchSettings, setBranchSettings] = useState(null)
  const [savingBranchSettings, setSavingBranchSettings] = useState(false)

  // Load initial settings from DB & Branches
  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const [compData, branchList] = await Promise.all([
          getCompanySettings().catch(() => null),
          getBranches().catch(() => [])
        ])

        if (compData) {
          setForm({
            name: compData.name || 'N.S. Muthiah & Sons - NS Asafoetida',
            brand_name: compData.brand_name || 'NS Asafoetida',
            heritage_text: compData.heritage_text || '72 ஆண்டு பாரம்பரியம் (72 Years of Tradition)',
            address: compData.address || '',
            phone: compData.phone || '',
            email: compData.email || '',
            gst_number: compData.gst_number || '',
            logo_url: compData.logo_url || '',
            invoice_prefix: compData.invoice_prefix || 'NS',
          })
        }

        const activeBranches = (branchList || []).filter(b => b.is_active !== false)
        setBranches(activeBranches)

        if (activeBranches.length > 0) {
          const firstBranch = activeBranches[0]
          setSelectedBranchId(firstBranch.id)
          const bSettings = getBranchSettings(firstBranch.id, { name: firstBranch.name, code: firstBranch.code })
          setBranchSettings(bSettings)
        }
      } catch (err) {
        console.warn('Could not load company settings from DB, using current profile:', err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  // Switch selected branch and load that branch's exact settings
  const handleSelectBranch = (bId) => {
    setSelectedBranchId(bId)
    const targetBranch = branches.find(b => b.id === bId)
    if (targetBranch) {
      const bSettings = getBranchSettings(bId, { name: targetBranch.name, code: targetBranch.code })
      setBranchSettings(bSettings)
    }
  }

  // Update a field inside selected branch's invoice series
  const handleBranchSeriesChange = (entityKey, field, value) => {
    setBranchSettings((prev) => {
      if (!prev) return prev
      const currentSeries = prev.invoice_series || {}
      const targetEntity = currentSeries[entityKey] || {}
      const updatedEntity = {
        ...targetEntity,
        [field]: value
      }
      return {
        ...prev,
        invoice_series: {
          ...currentSeries,
          [entityKey]: updatedEntity
        }
      }
    })
  }

  // Save selected branch's invoice series
  const handleSaveBranchInvoiceSeries = async (e) => {
    e?.preventDefault()
    if (!selectedBranchId || !branchSettings) return
    const targetBranch = branches.find(b => b.id === selectedBranchId)
    const branchLabel = targetBranch ? `${targetBranch.name} (${targetBranch.code})` : 'Branch'

    setSavingBranchSettings(true)
    try {
      await saveBranchSettings(selectedBranchId, branchSettings)
      toast.success(
        lang === 'ta'
          ? `${branchLabel} கிளை இன்வாய்ஸ் தொடர் மற்றும் முன்னொட்டு வெற்றிகரமாக சேமிக்கப்பட்டது!`
          : `${branchLabel} invoice prefix and counter sequence saved successfully!`
      )
    } catch (err) {
      toast.error(err.message || 'Failed to save branch invoice settings')
    } finally {
      setSavingBranchSettings(false)
    }
  }

  // Format sample preview
  const formatSamplePreview = (s, fallbackPrefix = '') => {
    if (!s) return '---'
    const prefix = (s.prefix != null ? s.prefix : fallbackPrefix).trim()
    const nextNum = Number(s.next_number) || 1
    const padding = Number(s.padding) || 0
    const separator = s.separator != null ? s.separator : (prefix ? '-' : '')
    const numStr = padding > 0 ? String(nextNum).padStart(padding, '0') : String(nextNum)
    return prefix ? `${prefix}${separator}${numStr}` : numStr
  }

  // Handle Logo Upload
  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      toast.info(lang === 'ta' ? 'லோகோ பதிவேற்றப்படுகிறது...' : 'Uploading company logo...')
      const uploadedUrl = await uploadProductImage(file)
      if (uploadedUrl) {
        setForm((prev) => ({ ...prev, logo_url: uploadedUrl }))
        toast.success(lang === 'ta' ? 'லோகோ தேர்ந்தெடுக்கப்பட்டது. Save அழுத்தவும்.' : 'Logo uploaded! Click Save to apply.')
      }
    } catch (err) {
      toast.error('Failed to process logo image')
    }
  }

  // Handle Company Info Save
  const handleSaveCompany = async (e) => {
    e?.preventDefault()
    if (!form.name.trim()) {
      toast.error(lang === 'ta' ? 'நிறுவனத்தின் பெயர் தேவை' : 'Company name is required')
      return
    }

    setSaving(true)
    try {
      await updateCompany({
        name: form.name.trim(),
        brand_name: form.brand_name.trim(),
        heritage_text: form.heritage_text.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        gst_number: form.gst_number.trim(),
        logo_url: form.logo_url,
        invoice_prefix: form.invoice_prefix.trim().toUpperCase() || 'NS',
      })
      toast.success(lang === 'ta' ? 'அமைப்புகள் வெற்றிகரமாக சேமிக்கப்பட்டன' : 'Company settings updated successfully!')
      if (refreshProfile) await refreshProfile()
    } catch (err) {
      toast.error(err.message || 'Failed to update company settings')
    } finally {
      setSaving(false)
    }
  }

  // Handle Admin Password Change
  const handleChangePassword = async (e) => {
    e.preventDefault()
    const currentStored = getAdminPassword()

    if (securityForm.currentPassword !== currentStored) {
      toast.error(lang === 'ta' ? 'தற்போதைய கடவுச்சொல் தவறானது' : 'Current password is incorrect')
      return
    }
    if (!securityForm.newPassword || securityForm.newPassword.length < 4) {
      toast.error(lang === 'ta' ? 'புதிய கடவுச்சொல் குறைந்தது 4 எழுத்துக்கள் இருக்க வேண்டும்' : 'New password must be at least 4 characters')
      return
    }
    if (securityForm.newPassword !== securityForm.confirmPassword) {
      toast.error(lang === 'ta' ? 'புதிய கடவுச்சொல் உறுதிப்படுத்தலில் பொருந்தவில்லை' : 'New passwords do not match')
      return
    }

    setSavingPassword(true)
    try {
      await saveAdminPassword(securityForm.newPassword)
      toast.success(lang === 'ta' ? 'நிர்வாக கடவுச்சொல் வெற்றிகரமாக மாற்றப்பட்டது' : 'Admin password changed successfully!')
      setSecurityForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
    } catch (err) {
      toast.error(err.message || 'Failed to update password')
    } finally {
      setSavingPassword(false)
    }
  }

  if (loading) {
    return <InlineLoader message={lang === 'ta' ? 'அமைப்புகள் ஏற்றப்படுகின்றன...' : 'Loading settings...'} />
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-black text-[#0B3B82] tracking-tight flex items-center gap-2">
          <Settings className="w-6 h-6 text-[#D31018]" />
          {lang === 'ta' ? 'நிறுவன அமைப்புகள் (NS Settings)' : 'NS Company Settings'}
        </h2>
        <p className="text-xs sm:text-sm text-gray-500 mt-1">
          {lang === 'ta'
            ? 'நிறுவனத்தின் பெயர், லோகோ, பில் முன்னொட்டு (Invoice Prefix) மற்றும் கடவுச்சொல்லை மாற்றவும்'
            : 'Manage NS Asafoetida brand info, logo branding, invoice sequence, and admin security'}
        </p>
      </div>

      {/* Tabs Navigation (in tag) */}
      <div className="flex border-b border-gray-200 gap-1 sm:gap-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab('general')}
          className={`flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'general'
              ? 'border-[#D31018] text-[#D31018] bg-red-50/40 rounded-t-xl'
              : 'border-transparent text-gray-500 hover:text-[#0B3B82] hover:bg-gray-50 rounded-t-xl'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>{lang === 'ta' ? 'நிறுவன விவரங்கள்' : 'Company Details'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('logo')}
          className={`flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'logo'
              ? 'border-[#D31018] text-[#D31018] bg-red-50/40 rounded-t-xl'
              : 'border-transparent text-gray-500 hover:text-[#0B3B82] hover:bg-gray-50 rounded-t-xl'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          <span>{lang === 'ta' ? 'லோகோ & முத்திரை' : 'Logo & Branding'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('invoice')}
          className={`flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'invoice'
              ? 'border-[#D31018] text-[#D31018] bg-red-50/40 rounded-t-xl'
              : 'border-transparent text-gray-500 hover:text-[#0B3B82] hover:bg-gray-50 rounded-t-xl'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>{lang === 'ta' ? 'கிளை இன்வாய்ஸ் அமைப்புகள்' : 'Branch Invoice Series'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('security')}
          className={`flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'security'
              ? 'border-[#D31018] text-[#D31018] bg-red-50/40 rounded-t-xl'
              : 'border-transparent text-gray-500 hover:text-[#0B3B82] hover:bg-gray-50 rounded-t-xl'
          }`}
        >
          <Lock className="w-4 h-4" />
          <span>{lang === 'ta' ? 'கடவுச்சொல் மாற்றம்' : 'Change Password'}</span>
        </button>
      </div>

      {/* TAB 1: General Company Information */}
      {activeTab === 'general' && (
        <Card className="p-6">
          <form onSubmit={handleSaveCompany} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label={lang === 'ta' ? 'நிறுவனத்தின் முழுப் பெயர் *' : 'Company Legal Name *'}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. N.S. Muthiah & Sons - NS Asafoetida"
                required
              />
              <Input
                label={lang === 'ta' ? 'பிராண்ட் பெயர் *' : 'Brand Display Name *'}
                value={form.brand_name}
                onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
                placeholder="e.g. NS Asafoetida"
                required
              />
            </div>

            <Input
              label={lang === 'ta' ? 'பாரம்பரிய முத்திரை வாசகம்' : 'Heritage Badge Subtitle'}
              value={form.heritage_text}
              onChange={(e) => setForm({ ...form, heritage_text: e.target.value })}
              placeholder="e.g. 72 ஆண்டு பாரம்பரியம் (72 Years of Tradition)"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label={lang === 'ta' ? 'தொடர்பு தொலைபேசி எண்' : 'Official Phone Number'}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 (452) 2323966"
              />
              <Input
                label={lang === 'ta' ? 'மின்னஞ்சல் முகவரி' : 'Official Email Address'}
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="info@nsasafoetida.com"
              />
            </div>

            <Textarea
              label={lang === 'ta' ? 'தலைமை அலுவலக முகவரி' : 'Head Office Address'}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="e.g. 43-43A, Chitrakara Street, Madurai-625001, Tamil Nadu"
              rows={2}
            />

            <Input
              label={lang === 'ta' ? 'GSTIN வரி எண்' : 'GSTIN Number'}
              value={form.gst_number}
              onChange={(e) => setForm({ ...form, gst_number: e.target.value.toUpperCase() })}
              placeholder="33AABCN1234F1Z5"
            />

            <div className="flex justify-end pt-4 border-t border-gray-100">
              <Button type="submit" disabled={saving} className="bg-[#D31018] hover:bg-red-700 text-white font-bold">
                <Save className="w-4 h-4" />
                <span>{saving ? (lang === 'ta' ? 'சேமிக்கப்படுகிறது...' : 'Saving...') : (lang === 'ta' ? 'மாற்றங்களை சேமிக்கவும்' : 'Save Company Details')}</span>
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* TAB 2: Logo & Branding */}
      {activeTab === 'logo' && (
        <Card className="p-6">
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-bold text-gray-900 mb-1">
                {lang === 'ta' ? 'நிறுவன லோகோ மற்றும் முத்திரை' : 'Company Logo & Brand Identity'}
              </h3>
              <p className="text-xs text-gray-500">
                {lang === 'ta'
                  ? 'இந்த லோகோ பில்கள் (Invoices), Dashboard மற்றும் பக்கத்தின் மேற்பகுதியில் தோன்றும்.'
                  : 'This logo is displayed in headers, billing counters, and customer invoices (PDF).'}
              </p>
            </div>

            {/* Current Logo Preview */}
            <div className="flex flex-col sm:flex-row items-center gap-6 p-4 bg-gray-50 rounded-2xl border border-gray-200">
              <div className="w-24 h-24 rounded-2xl bg-white border border-gray-300 shadow-md p-2 flex items-center justify-center shrink-0">
                <img
                  src={form.logo_url || nsLogo}
                  alt="Company Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="space-y-2 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  <Check className="w-3 h-3" />
                  {form.logo_url ? (lang === 'ta' ? 'தனிப்பயன் லோகோ' : 'Custom Logo Active') : (lang === 'ta' ? 'அசல் NS லோகோ' : 'Default NS Heritage Logo')}
                </div>
                <h4 className="text-sm font-black text-[#0B3B82]">{form.brand_name || 'NS Asafoetida'}</h4>
                <p className="text-xs text-gray-500">
                  {lang === 'ta' ? 'பரிந்துரைக்கப்படும் அளவு: 500x500 PNG / JPEG' : 'Recommended resolution: 500x500 px with transparent background'}
                </p>

                {form.logo_url && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, logo_url: '' })}
                    className="text-xs font-bold text-red-600 hover:underline block cursor-pointer"
                  >
                    {lang === 'ta' ? 'அசல் NS லோகோவிற்கு மாற்றவும்' : 'Reset to Default NS Heritage Logo'}
                  </button>
                )}
              </div>
            </div>

            {/* Upload Button */}
            <div className="space-y-3">
              <label className="text-xs font-bold text-gray-700 block">
                {lang === 'ta' ? 'புதிய லோகோவை பதிவேற்றவும் (Upload New Logo):' : 'Upload New Logo Image:'}
              </label>
              <div className="flex items-center gap-3">
                <label className="px-4 py-2.5 bg-[#0B3B82] hover:bg-[#072B63] text-white text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer shadow-sm transition-all">
                  <Upload className="w-4 h-4 text-amber-300" />
                  <span>{lang === 'ta' ? 'படத்தை தேர்வு செய்க' : 'Choose Image File'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                <span className="text-xs text-gray-400">PNG, JPG, WEBP up to 5MB</span>
              </div>
            </div>

            {/* Custom URL Input */}
            <div className="space-y-1 pt-3 border-t border-gray-100">
              <Input
                label={lang === 'ta' ? 'அல்லது லோகோ இணைய முகவரி (Image URL):' : 'Or enter custom Logo Image URL:'}
                value={form.logo_url}
                onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                placeholder="https://example.com/logo.png"
              />
            </div>

            <div className="flex justify-end pt-4 border-t border-gray-100">
              <Button onClick={handleSaveCompany} disabled={saving} className="bg-[#D31018] hover:bg-red-700 text-white font-bold">
                <Save className="w-4 h-4" />
                <span>{saving ? (lang === 'ta' ? 'சேமிக்கப்படுகிறது...' : 'Saving...') : (lang === 'ta' ? 'லோகோவை சேமிக்கவும்' : 'Save Logo')}</span>
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* TAB 3: Branch Invoice Series Configuration */}
      {activeTab === 'invoice' && (
        <Card className="p-6 space-y-6">
          {/* Header & Branch Selector Chips */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
            <div>
              <h3 className="text-sm font-black text-gray-900 mb-0.5 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#0B3B82]" />
                <span>{lang === 'ta' ? 'கிளை வாரியான இன்வாய்ஸ் தொடர் & முன்னொட்டு' : 'Branch Invoice Prefix & Sequence Settings'}</span>
              </h3>
              <p className="text-xs text-gray-500">
                {lang === 'ta'
                  ? 'ஒவ்வொரு கிளையின் 3 தயாரிப்புகளுக்கான (NS பெருங்காயம், சேமியா, பாஸ்தா) பில் முன்னொட்டு மற்றும் அடுத்த பில் எண்ணை மாற்றவும்.'
                  : 'Configure independent prefixes, counters, and padding for NS Asafoetida, Vermicelli, and Pasta for each branch.'}
              </p>
            </div>

            {/* Branch Selector Chips */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {branches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleSelectBranch(b.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    selectedBranchId === b.id
                      ? 'bg-[#0B3B82] text-white shadow-xs'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                  }`}
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>{b.name} ({b.code})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Active Branch Info Banner */}
          {(() => {
            const activeBranch = branches.find((b) => b.id === selectedBranchId) || { name: 'Branch', code: '' }
            const seriesNS = branchSettings?.invoice_series?.ns || {}
            const seriesVermicelli = branchSettings?.invoice_series?.vermicelli || {}
            const seriesPasta = branchSettings?.invoice_series?.pasta || {}

            return (
              <form onSubmit={handleSaveBranchInvoiceSeries} className="space-y-5">
                <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-3.5 flex items-start gap-3">
                  <Sparkles className="w-5 h-5 text-[#0B3B82] shrink-0 mt-0.5" />
                  <div className="text-xs text-blue-950 space-y-0.5">
                    <p className="font-black text-sm text-[#0B3B82]">
                      {lang === 'ta'
                        ? `${activeBranch.name} (${activeBranch.code}) கிளையின் 3 பில் தொடர் அமைப்புகள்`
                        : `Editing Invoice Series for: ${activeBranch.name} (${activeBranch.code})`}
                    </p>
                    <p className="text-gray-600">
                      {lang === 'ta'
                        ? 'இங்கு மாற்றப்படும் முன்னொட்டு மற்றும் பில் எண்கள் இந்த கிளையின் விற்பனையாளர் மற்றும் மேலாளர் புதிய பில் போடும்போது தானாக வரிசையாக எடுத்துக்கொள்ளப்படும்.'
                        : 'Custom prefixes and next sequence numbers configured here apply directly to billing operations at this branch.'}
                    </p>
                  </div>
                </div>

                {/* 3 PRODUCT CARDS GRID */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* PRODUCT 1: NS ASAFOETIDA */}
                  <div className="bg-white rounded-2xl border-2 border-blue-200 shadow-xs overflow-hidden flex flex-col justify-between">
                    <div>
                      <div className="p-3 bg-blue-50/80 border-b border-blue-100 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">⭐</span>
                          <div>
                            <h4 className="text-xs sm:text-sm font-black text-[#0B3B82]">NS Asafoetida</h4>
                            <p className="text-[10px] text-gray-500 font-bold">N.S. MUTHIAH & SONS</p>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-black bg-blue-100 text-[#0B3B82] border border-blue-200">
                          {activeBranch.code || 'NS'} Prefix
                        </span>
                      </div>

                      <div className="p-3.5 space-y-3">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'முன்னொட்டு (Prefix) *' : 'Invoice Prefix *'}
                          </label>
                          <input
                            type="text"
                            value={seriesNS.prefix != null ? seriesNS.prefix : `NS-${activeBranch.code || 'CBE'}`}
                            onChange={(e) => handleBranchSeriesChange('ns', 'prefix', e.target.value.toUpperCase())}
                            placeholder={`NS-${activeBranch.code || 'CBE'}`}
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'அடுத்த பில் எண் (Next Number) *' : 'Next Invoice Count *'}
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={seriesNS.next_number != null ? seriesNS.next_number : 1}
                            onChange={(e) => handleBranchSeriesChange('ns', 'next_number', Number(e.target.value) || 1)}
                            placeholder="1"
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'இலக்கங்கள் (Padding)' : 'Padding Format'}
                          </label>
                          <select
                            value={seriesNS.padding != null ? seriesNS.padding : 6}
                            onChange={(e) => handleBranchSeriesChange('ns', 'padding', Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                          >
                            <option value={0}>No Padding (e.g. 1)</option>
                            <option value={4}>4 Digits (e.g. 0001)</option>
                            <option value={5}>5 Digits (e.g. 00001)</option>
                            <option value={6}>6 Digits (e.g. 000001)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'இணைப்பு குறி (Separator)' : 'Separator'}
                          </label>
                          <select
                            value={seriesNS.separator != null ? seriesNS.separator : '-'}
                            onChange={(e) => handleBranchSeriesChange('ns', 'separator', e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                          >
                            <option value="-">Hyphen (-)</option>
                            <option value="/">Slash (/)</option>
                            <option value="">None (Empty)</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-gray-50 border-t border-gray-100">
                      <span className="text-[10px] uppercase font-bold text-gray-400 block mb-1">
                        {lang === 'ta' ? 'மாதிரி பில் எண் (Preview):' : 'Sample Live Preview:'}
                      </span>
                      <div className="font-mono font-black text-xs sm:text-sm text-[#0B3B82] bg-white px-2.5 py-1.5 rounded-lg border border-blue-200 truncate">
                        {formatSamplePreview(seriesNS, `NS-${activeBranch.code || 'CBE'}`)}
                      </div>
                    </div>
                  </div>

                  {/* PRODUCT 2: VERMICELLI */}
                  <div className="bg-white rounded-2xl border-2 border-amber-200 shadow-xs overflow-hidden flex flex-col justify-between">
                    <div>
                      <div className="p-3 bg-amber-50/80 border-b border-amber-100 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">🌾</span>
                          <div>
                            <h4 className="text-xs sm:text-sm font-black text-amber-950">Vermicelli</h4>
                            <p className="text-[10px] text-gray-500 font-bold">NS FOOD PRODUCTS</p>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-200">
                          VER Prefix
                        </span>
                      </div>

                      <div className="p-3.5 space-y-3">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'முன்னொட்டு (Prefix) *' : 'Invoice Prefix *'}
                          </label>
                          <input
                            type="text"
                            value={seriesVermicelli.prefix != null ? seriesVermicelli.prefix : `VER-${activeBranch.code || 'CBE'}`}
                            onChange={(e) => handleBranchSeriesChange('vermicelli', 'prefix', e.target.value.toUpperCase())}
                            placeholder={`VER-${activeBranch.code || 'CBE'}`}
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono uppercase focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-500"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'அடுத்த பில் எண் (Next Number) *' : 'Next Invoice Count *'}
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={seriesVermicelli.next_number != null ? seriesVermicelli.next_number : 1}
                            onChange={(e) => handleBranchSeriesChange('vermicelli', 'next_number', Number(e.target.value) || 1)}
                            placeholder="1"
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-500"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'இலக்கங்கள் (Padding)' : 'Padding Format'}
                          </label>
                          <select
                            value={seriesVermicelli.padding != null ? seriesVermicelli.padding : 6}
                            onChange={(e) => handleBranchSeriesChange('vermicelli', 'padding', Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-500"
                          >
                            <option value={0}>No Padding (e.g. 1)</option>
                            <option value={4}>4 Digits (e.g. 0001)</option>
                            <option value={5}>5 Digits (e.g. 00001)</option>
                            <option value={6}>6 Digits (e.g. 000001)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'இணைப்பு குறி (Separator)' : 'Separator'}
                          </label>
                          <select
                            value={seriesVermicelli.separator != null ? seriesVermicelli.separator : '-'}
                            onChange={(e) => handleBranchSeriesChange('vermicelli', 'separator', e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-500"
                          >
                            <option value="-">Hyphen (-)</option>
                            <option value="/">Slash (/)</option>
                            <option value="">None (Empty)</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-gray-50 border-t border-gray-100">
                      <span className="text-[10px] uppercase font-bold text-gray-400 block mb-1">
                        {lang === 'ta' ? 'மாதிரி பில் எண் (Preview):' : 'Sample Live Preview:'}
                      </span>
                      <div className="font-mono font-black text-xs sm:text-sm text-amber-900 bg-white px-2.5 py-1.5 rounded-lg border border-amber-200 truncate">
                        {formatSamplePreview(seriesVermicelli, `VER-${activeBranch.code || 'CBE'}`)}
                      </div>
                    </div>
                  </div>

                  {/* PRODUCT 3: PASTA */}
                  <div className="bg-white rounded-2xl border-2 border-orange-200 shadow-xs overflow-hidden flex flex-col justify-between">
                    <div>
                      <div className="p-3 bg-orange-50/80 border-b border-orange-100 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">🍝</span>
                          <div>
                            <h4 className="text-xs sm:text-sm font-black text-orange-950">Pasta</h4>
                            <p className="text-[10px] text-gray-500 font-bold">NS FOOD PRODUCTS</p>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-black bg-orange-100 text-orange-900 border border-orange-200">
                          PAS Prefix
                        </span>
                      </div>

                      <div className="p-3.5 space-y-3">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'முன்னொட்டு (Prefix) *' : 'Invoice Prefix *'}
                          </label>
                          <input
                            type="text"
                            value={seriesPasta.prefix != null ? seriesPasta.prefix : `PAS-${activeBranch.code || 'CBE'}`}
                            onChange={(e) => handleBranchSeriesChange('pasta', 'prefix', e.target.value.toUpperCase())}
                            placeholder={`PAS-${activeBranch.code || 'CBE'}`}
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono uppercase focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-500"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'அடுத்த பில் எண் (Next Number) *' : 'Next Invoice Count *'}
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={seriesPasta.next_number != null ? seriesPasta.next_number : 1}
                            onChange={(e) => handleBranchSeriesChange('pasta', 'next_number', Number(e.target.value) || 1)}
                            placeholder="1"
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-500"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'இலக்கங்கள் (Padding)' : 'Padding Format'}
                          </label>
                          <select
                            value={seriesPasta.padding != null ? seriesPasta.padding : 6}
                            onChange={(e) => handleBranchSeriesChange('pasta', 'padding', Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-500"
                          >
                            <option value={0}>No Padding (e.g. 1)</option>
                            <option value={4}>4 Digits (e.g. 0001)</option>
                            <option value={5}>5 Digits (e.g. 00001)</option>
                            <option value={6}>6 Digits (e.g. 000001)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {lang === 'ta' ? 'இணைப்பு குறி (Separator)' : 'Separator'}
                          </label>
                          <select
                            value={seriesPasta.separator != null ? seriesPasta.separator : '-'}
                            onChange={(e) => handleBranchSeriesChange('pasta', 'separator', e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-500"
                          >
                            <option value="-">Hyphen (-)</option>
                            <option value="/">Slash (/)</option>
                            <option value="">None (Empty)</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-gray-50 border-t border-gray-100">
                      <span className="text-[10px] uppercase font-bold text-gray-400 block mb-1">
                        {lang === 'ta' ? 'மாதிரி பில் எண் (Preview):' : 'Sample Live Preview:'}
                      </span>
                      <div className="font-mono font-black text-xs sm:text-sm text-orange-950 bg-white px-2.5 py-1.5 rounded-lg border border-orange-200 truncate">
                        {formatSamplePreview(seriesPasta, `PAS-${activeBranch.code || 'CBE'}`)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                  <span className="text-xs text-gray-500 font-medium">
                    {lang === 'ta'
                      ? `தேர்ந்தெடுக்கப்பட்ட கிளை: ${activeBranch.name} (${activeBranch.code})`
                      : `Target Branch: ${activeBranch.name} (${activeBranch.code})`}
                  </span>
                  <Button type="submit" disabled={savingBranchSettings} className="bg-[#D31018] hover:bg-red-700 text-white font-bold flex items-center gap-1.5">
                    <Save className="w-4 h-4" />
                    <span>
                      {savingBranchSettings
                        ? (lang === 'ta' ? 'சேமிக்கப்படுகிறது...' : 'Saving...')
                        : (lang === 'ta' ? `${activeBranch.name} பில் தொடரை சேமிக்கவும்` : `Save ${activeBranch.name} Invoice Series`)}
                    </span>
                  </Button>
                </div>
              </form>
            )
          })()}
        </Card>
      )}

      {/* TAB 4: Change Admin Password */}
      {activeTab === 'security' && (
        <Card className="p-6">
          <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
            <div>
              <h3 className="text-sm font-bold text-gray-900 mb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                {lang === 'ta' ? 'நிர்வாக உள்நுழைவு கடவுச்சொல் மாற்றம்' : 'Change NS Admin Password'}
              </h3>
              <p className="text-xs text-gray-500">
                {lang === 'ta'
                  ? 'NS Admin கணக்கிற்கான புதிய கடவுச்சொல்லை அமைக்கவும்.'
                  : 'Update the master password used to log into the NS Admin Portal.'}
              </p>
            </div>

            <PasswordInput
              label={lang === 'ta' ? 'தற்போதைய கடவுச்சொல் *' : 'Current Password *'}
              value={securityForm.currentPassword}
              onChange={(e) => setSecurityForm({ ...securityForm, currentPassword: e.target.value })}
              placeholder={lang === 'ta' ? 'தற்போதைய கடவுச்சொல்லை உள்ளிடவும்' : 'Enter current password'}
              required
            />

            <PasswordInput
              label={lang === 'ta' ? 'புதிய கடவுச்சொல் *' : 'New Password *'}
              value={securityForm.newPassword}
              onChange={(e) => setSecurityForm({ ...securityForm, newPassword: e.target.value })}
              placeholder={lang === 'ta' ? 'குறைந்தது 4 எழுத்துக்கள்' : 'At least 4 characters'}
              required
            />

            <PasswordInput
              label={lang === 'ta' ? 'புதிய கடவுச்சொல்லை உறுதிப்படுத்தவும் *' : 'Confirm New Password *'}
              value={securityForm.confirmPassword}
              onChange={(e) => setSecurityForm({ ...securityForm, confirmPassword: e.target.value })}
              placeholder={lang === 'ta' ? 'மீண்டும் உள்ளிடவும்' : 'Re-enter new password'}
              required
            />

            <div className="pt-2">
              <Button type="submit" disabled={savingPassword} className="bg-[#0B3B82] hover:bg-[#072B63] text-white font-bold">
                <Lock className="w-4 h-4 text-amber-300" />
                <span>{savingPassword ? (lang === 'ta' ? 'மாற்றப்படுகிறது...' : 'Updating...') : (lang === 'ta' ? 'கடவுச்சொல்லை மாற்றவும்' : 'Update Password')}</span>
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  )
}
