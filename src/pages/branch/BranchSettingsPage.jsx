import { useState, useEffect } from 'react'
import {
  Building2, Hash, MapPin, Phone, Mail, Landmark,
  Save, RotateCcw, CheckCircle2, ShieldCheck, FileText,
  Receipt, Sparkles, AlertCircle, Layers, Check, ChevronRight
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { useToast } from '../../components/common/Toast'
import { getBranchSettings, saveBranchSettings, getDefaultBranchSettings } from '../../services/branchService'

export function BranchSettingsPage() {
  const { profile, branchName, branchCode } = useAuth()
  const { lang, t } = useLanguage()
  const toast = useToast()

  const effectiveBranchId = profile?.branch_id || (branchCode === 'CBE' || profile?.branch_code === 'CBE' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' : 'c9568dd2-9810-4b09-9917-438f6413d315')
  const effectiveBranchName = (branchName && branchName !== 'Branch' && branchName !== 'Branch branch')
    ? branchName
    : (profile?.branch_name && profile.branch_name !== 'Branch' && profile.branch_name !== 'Branch branch'
        ? profile.branch_name
        : (effectiveBranchId === 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' || profile?.full_name?.toLowerCase().includes('coimbatore') ? 'Coimbatore' : 'Madurai'))
  const effectiveBranchCode = (branchCode && branchCode !== 'Branch')
    ? branchCode
    : (profile?.branch_code || (effectiveBranchName === 'Coimbatore' ? 'CBE' : 'MDU'))

  const branchId = effectiveBranchId
  const fallbackObj = {
    name: effectiveBranchName,
    code: effectiveBranchCode
  }

  const [activeTab, setActiveTab] = useState('series')
  const [settings, setSettings] = useState(() => getBranchSettings(branchId, fallbackObj))
  const [saving, setSaving] = useState(false)
  const [savedSuccess, setSavedSuccess] = useState(false)

  useEffect(() => {
    const loaded = getBranchSettings(branchId, fallbackObj)
    setSettings(loaded)
  }, [branchId])

  const handleChange = (field, value) => {
    setSettings((prev) => ({
      ...prev,
      [field]: value
    }))
    setSavedSuccess(false)
  }

  const handleSeriesChange = (entityKey, field, value) => {
    setSettings((prev) => {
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
    setSavedSuccess(false)
  }

  const handleSave = async (e) => {
    if (e) e.preventDefault()
    setSaving(true)
    try {
      await saveBranchSettings(branchId, settings)
      setSavedSuccess(true)
      toast.success(
        lang === 'ta'
          ? 'கிளை அமைப்புகள் வெற்றிகரமாக சேமிக்கப்பட்டன!'
          : 'Branch settings saved successfully!'
      )
      setTimeout(() => setSavedSuccess(false), 3500)
    } catch (err) {
      console.error('Save error:', err)
      toast.error(
        lang === 'ta'
          ? 'அமைப்புகளைச் சேமிப்பதில் பிழை ஏற்பட்டது.'
          : 'Failed to save branch settings.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleResetDefaults = () => {
    if (window.confirm(lang === 'ta' ? 'அனைத்து அமைப்புகளையும் மீட்டமைக்கவா?' : 'Reset to default settings?')) {
      const def = getDefaultBranchSettings(branchId, fallbackObj)
      setSettings(def)
      setSavedSuccess(false)
      toast.success(lang === 'ta' ? 'அமைப்புகள் மீட்டமைக்கப்பட்டன' : 'Reset to defaults')
    }
  }

  // Format preview for an entity series
  const formatSamplePreview = (s, fallbackPrefix = '') => {
    if (!s) return '---'
    const prefix = (s.prefix != null ? s.prefix : fallbackPrefix).trim()
    const nextNum = Number(s.next_number) || 1
    const padding = Number(s.padding) || 0
    const separator = s.separator != null ? s.separator : (prefix ? '-' : '')
    const numStr = padding > 0 ? String(nextNum).padStart(padding, '0') : String(nextNum)
    return prefix ? `${prefix}${separator}${numStr}` : numStr
  }

  const seriesNS = settings.invoice_series?.ns || {}
  const seriesVermicelli = settings.invoice_series?.vermicelli || {}
  const seriesPasta = settings.invoice_series?.pasta || {}

  const tabs = [
    {
      id: 'series',
      icon: Hash,
      label: lang === 'ta' ? '3 பில் தொடர் எண்கள்' : '3 Invoice Series',
      sub: lang === 'ta' ? 'Prefix & Next Count' : 'Prefix & Next Count',
      badge: '3 Products'
    },
    {
      id: 'branch',
      icon: Building2,
      label: lang === 'ta' ? 'கிளை விவரங்கள்' : 'Branch Details',
      sub: lang === 'ta' ? 'முகவரி & GSTIN' : 'Address & GSTIN'
    },
    {
      id: 'bank',
      icon: Landmark,
      label: lang === 'ta' ? 'வங்கி கணக்கு' : 'Bank Account',
      sub: lang === 'ta' ? 'A4 இன்வாய்ஸ் விபரம்' : 'A4 Invoice Details'
    },
    {
      id: 'terms',
      icon: FileText,
      label: lang === 'ta' ? 'அறிவிப்பு விதிகள்' : 'Terms & Declaration',
      sub: lang === 'ta' ? 'விதிகள் & நிபந்தனைகள்' : 'Terms & Conditions'
    }
  ]

  return (
    <div className="space-y-5 pb-20 max-w-5xl mx-auto">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0B3B82] via-[#072B63] to-[#041738] rounded-3xl p-4 sm:p-6 text-white shadow-xl border-b-4 border-[#D31018] relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-white/10 rounded-2xl border border-white/20 shrink-0 shadow-inner">
              <Building2 className="w-8 h-8 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#D31018] text-white uppercase tracking-wider">
                  {lang === 'ta' ? 'கிளை கட்டமைப்பு' : 'BRANCH SETTINGS'}
                </span>
                <span className="text-xs text-white/80 font-bold">
                  {settings.name} {settings.code && `(${settings.code})`}
                </span>
              </div>
              <h1 className="text-lg sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                {lang === 'ta' ? 'கிளை அமைப்புகள் & பில்லிங் கட்டமைப்பு' : 'Branch Settings & Billing Configuration'}
              </h1>
              <p className="text-xs text-white/70 mt-0.5">
                {lang === 'ta'
                  ? '3 தயாரிப்புகளின் இன்வாய்ஸ் Prefix, அடுத்த பில் எண், கிளை முகவரி & வங்கி விவரங்களை நிர்வகிக்கவும்'
                  : 'Manage 3 product invoice prefixes, next billing counts, branch addresses, and bank accounts'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 border border-white/20 transition-all cursor-pointer shadow-xs active:scale-95"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{lang === 'ta' ? 'மீட்டமை' : 'Reset'}</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 bg-[#D31018] hover:bg-red-700 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center gap-2 shadow-lg transition-all cursor-pointer active:scale-95"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? (lang === 'ta' ? 'சேமிக்கிறது...' : 'Saving...') : (lang === 'ta' ? 'அமைப்புகளைச் சேமி' : 'Save Settings')}</span>
            </button>
          </div>
        </div>
      </div>

      {savedSuccess && (
        <div className="p-3.5 bg-emerald-50 border-2 border-emerald-400 rounded-2xl flex items-center gap-2 text-emerald-800 text-xs font-black animate-in fade-in duration-200 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            {lang === 'ta'
              ? 'கிளை அமைப்புகள் வெற்றிகரமாக சேமிக்கப்பட்டன! அடுத்த பில்கள் இந்த அமைப்பின்படி உருவாக்கப்படும்.'
              : 'Settings saved! Subsequent invoices created in this branch will use these custom prefixes and numbers.'}
          </span>
        </div>
      )}

      {/* Neat Tab Navigation Bar */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs p-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-[170px] sm:min-w-0 p-2.5 sm:p-3 rounded-xl flex items-center gap-2.5 transition-all cursor-pointer text-left ${
                isActive
                  ? 'bg-[#0B3B82] text-white shadow-sm ring-2 ring-[#0B3B82]/20'
                  : 'bg-transparent text-gray-700 hover:bg-gray-100/80 hover:text-gray-900'
              }`}
            >
              <div className={`p-2 rounded-lg shrink-0 ${
                isActive ? 'bg-white/15 text-white' : 'bg-gray-100 text-gray-500'
              }`}>
                <tab.icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-black truncate block">
                    {tab.label}
                  </span>
                  {tab.badge && (
                    <span className={`text-[9px] font-black px-1.5 py-0.2 rounded-full uppercase tracking-wider shrink-0 ${
                      isActive ? 'bg-amber-400 text-amber-950' : 'bg-blue-100 text-[#0B3B82]'
                    }`}>
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className={`text-[10px] truncate block ${isActive ? 'text-blue-100' : 'text-gray-400'}`}>
                  {tab.sub}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* ============================================================== */}
        {/* TAB 1: 3 INVOICE SERIES (NS ASAFOETIDA, VERMICELLI, PASTA)      */}
        {/* ============================================================== */}
        {activeTab === 'series' && (
          <div className="space-y-4 animate-in fade-in-50 duration-150">
            <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-[#0B3B82] shrink-0 mt-0.5" />
              <div className="text-xs text-blue-950 space-y-0.5">
                <p className="font-black text-sm text-[#0B3B82]">
                  {lang === 'ta'
                    ? '3 தயாரிப்புகளுக்கான தனித்தனி பில் எண் தொடர் அமைப்பு'
                    : 'Per-Product Invoice Prefix & Sequence Numbers (3 Separate Tax Invoices)'}
                </p>
                <p className="text-gray-600">
                  {lang === 'ta'
                    ? 'NS பெருங்காயம், சேமியா மற்றும் பாஸ்தா தயாரிப்புகளுக்கு தனித்தனி பில் எண்கள், முன்னொட்டு (Prefix) மற்றும் Next Bill Count-ஐ இங்கே விருப்பப்படி மாற்றிக்கொள்ளலாம்.'
                    : 'Configure independent prefixes, leading padding, and next invoice counts for NS Asafoetida, Vermicelli, and Pasta bills.'}
                </p>
              </div>
            </div>

            {/* 3 PRODUCT CARDS GRID */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* PRODUCT 1: NS ASAFOETIDA */}
              <div className="bg-white rounded-2xl border-2 border-blue-200 shadow-xs overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="p-3.5 bg-blue-50/80 border-b border-blue-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">⭐</span>
                      <div>
                        <h3 className="text-xs sm:text-sm font-black text-[#0B3B82]">
                          NS Asafoetida
                        </h3>
                        <p className="text-[10px] text-gray-500 font-bold">N.S. MUTHIAH & SONS</p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-blue-100 text-[#0B3B82] border border-blue-200">
                      CBE Prefix
                    </span>
                  </div>

                  <div className="p-4 space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'முன்னொட்டு (Prefix) *' : 'Invoice Prefix *'}
                      </label>
                      <input
                        type="text"
                        value={seriesNS.prefix != null ? seriesNS.prefix : 'NS-CBE'}
                        onChange={(e) => handleSeriesChange('ns', 'prefix', e.target.value.toUpperCase())}
                        placeholder="NS-CBE"
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                        required
                      />
                      <span className="text-[10px] text-gray-400 mt-0.5 block">
                        {lang === 'ta' ? 'எ.கா: NS-CBE அல்லது NS' : 'e.g. NS-CBE or NS'}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'அடுத்த பில் எண் (Next Number) *' : 'Next Invoice Count *'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={seriesNS.next_number != null ? seriesNS.next_number : 29}
                        onChange={(e) => handleSeriesChange('ns', 'next_number', Number(e.target.value) || 1)}
                        placeholder="29"
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                        required
                      />
                      <span className="text-[10px] text-gray-400 mt-0.5 block">
                        {lang === 'ta' ? 'அடுத்த பில் உருவாக்கப்படும் எண்' : 'Editable counter start number'}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'எண் இலக்கங்கள் (Padding)' : 'Padding Format'}
                      </label>
                      <select
                        value={seriesNS.padding != null ? seriesNS.padding : 6}
                        onChange={(e) => handleSeriesChange('ns', 'padding', Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                      >
                        <option value={0}>No Padding (e.g. 29)</option>
                        <option value={4}>4 Digits (e.g. 0029)</option>
                        <option value={5}>5 Digits (e.g. 00029)</option>
                        <option value={6}>6 Digits (e.g. 000029)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'இணைப்பு குறி (Separator)' : 'Separator'}
                      </label>
                      <select
                        value={seriesNS.separator != null ? seriesNS.separator : '-'}
                        onChange={(e) => handleSeriesChange('ns', 'separator', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                      >
                        <option value="-">Hyphen (-)</option>
                        <option value="/">Slash (/)</option>
                        <option value="">None (Empty)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-blue-50 border-t border-blue-100 m-3 rounded-xl">
                  <span className="text-[9px] font-black uppercase text-[#0B3B82] block tracking-wider">
                    {lang === 'ta' ? 'அடுத்த பில் மாதிரி' : 'Next Bill Preview'}
                  </span>
                  <span className="text-sm font-black text-[#0B3B82] font-mono tracking-wide break-all">
                    {formatSamplePreview(seriesNS, 'NS-CBE')}
                  </span>
                </div>
              </div>

              {/* PRODUCT 2: VERMICELLI (சேமியா) */}
              <div className="bg-white rounded-2xl border-2 border-amber-200 shadow-xs overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="p-3.5 bg-amber-50/80 border-b border-amber-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">🌾</span>
                      <div>
                        <h3 className="text-xs sm:text-sm font-black text-amber-950">
                          Vermicelli (சேமியா)
                        </h3>
                        <p className="text-[10px] text-gray-500 font-bold">R.Padmavathi & Co</p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-200">
                      Normal No
                    </span>
                  </div>

                  <div className="p-4 space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'முன்னொட்டு (Prefix)' : 'Invoice Prefix (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={seriesVermicelli.prefix != null ? seriesVermicelli.prefix : ''}
                        onChange={(e) => handleSeriesChange('vermicelli', 'prefix', e.target.value.toUpperCase())}
                        placeholder={lang === 'ta' ? 'எதுவுமில்லை (Empty) அல்லது CBE' : 'Leave empty or enter prefix'}
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono uppercase focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                      />
                      <span className="text-[10px] text-gray-400 mt-0.5 block">
                        {lang === 'ta' ? 'வெறும் எண் மட்டும் வர காலியாக விடவும்' : 'Leave empty for plain numbers (e.g. 79)'}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'அடுத்த பில் எண் (Next Number) *' : 'Next Invoice Count *'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={seriesVermicelli.next_number != null ? seriesVermicelli.next_number : 80}
                        onChange={(e) => handleSeriesChange('vermicelli', 'next_number', Number(e.target.value) || 1)}
                        placeholder="80"
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                        required
                      />
                      <span className="text-[10px] text-gray-400 mt-0.5 block">
                        {lang === 'ta' ? 'எ.கா: 80 (79-க்கு அடுத்து)' : 'e.g. 80 (following 79)'}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'எண் இலக்கங்கள் (Padding)' : 'Padding Format'}
                      </label>
                      <select
                        value={seriesVermicelli.padding != null ? seriesVermicelli.padding : 0}
                        onChange={(e) => handleSeriesChange('vermicelli', 'padding', Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                      >
                        <option value={0}>No Padding (e.g. 80)</option>
                        <option value={3}>3 Digits (e.g. 080)</option>
                        <option value={4}>4 Digits (e.g. 0080)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'இணைப்பு குறி (Separator)' : 'Separator'}
                      </label>
                      <select
                        value={seriesVermicelli.separator != null ? seriesVermicelli.separator : ''}
                        onChange={(e) => handleSeriesChange('vermicelli', 'separator', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                      >
                        <option value="">None (Empty)</option>
                        <option value="-">Hyphen (-)</option>
                        <option value="/">Slash (/)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-amber-50 border-t border-amber-100 m-3 rounded-xl">
                  <span className="text-[9px] font-black uppercase text-amber-950 block tracking-wider">
                    {lang === 'ta' ? 'அடுத்த பில் மாதிரி' : 'Next Bill Preview'}
                  </span>
                  <span className="text-sm font-black text-amber-950 font-mono tracking-wide break-all">
                    {formatSamplePreview(seriesVermicelli, '')}
                  </span>
                </div>
              </div>

              {/* PRODUCT 3: PASTA (பாஸ்தா) */}
              <div className="bg-white rounded-2xl border-2 border-orange-200 shadow-xs overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="p-3.5 bg-orange-50/80 border-b border-orange-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">🍝</span>
                      <div>
                        <h3 className="text-xs sm:text-sm font-black text-orange-950">
                          Pasta (பாஸ்தா)
                        </h3>
                        <p className="text-[10px] text-gray-500 font-bold">M.Ramachandran & Bror</p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-orange-100 text-orange-900 border border-orange-200">
                      Normal / CBE
                    </span>
                  </div>

                  <div className="p-4 space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'முன்னொட்டு (Prefix)' : 'Invoice Prefix'}
                      </label>
                      <input
                        type="text"
                        value={seriesPasta.prefix != null ? seriesPasta.prefix : 'CBE'}
                        onChange={(e) => handleSeriesChange('pasta', 'prefix', e.target.value.toUpperCase())}
                        placeholder="CBE அல்லது காலியாக"
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono uppercase focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                      />
                      <span className="text-[10px] text-gray-400 mt-0.5 block">
                        {lang === 'ta' ? 'எ.கா: CBE (அல்லது வெறும் எண் எனில் காலியாக விடவும்)' : 'e.g. CBE or leave empty'}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'அடுத்த பில் எண் (Next Number) *' : 'Next Invoice Count *'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={seriesPasta.next_number != null ? seriesPasta.next_number : 1002}
                        onChange={(e) => handleSeriesChange('pasta', 'next_number', Number(e.target.value) || 1)}
                        placeholder="1002"
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-black font-mono focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                        required
                      />
                      <span className="text-[10px] text-gray-400 mt-0.5 block">
                        {lang === 'ta' ? 'எ.கா: 1002 அல்லது 367' : 'e.g. 1002 or 367'}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'எண் இலக்கங்கள் (Padding)' : 'Padding Format'}
                      </label>
                      <select
                        value={seriesPasta.padding != null ? seriesPasta.padding : 0}
                        onChange={(e) => handleSeriesChange('pasta', 'padding', Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                      >
                        <option value={0}>No Padding (e.g. 1002)</option>
                        <option value={4}>4 Digits (e.g. 1002)</option>
                        <option value={5}>5 Digits (e.g. 01002)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        {lang === 'ta' ? 'இணைப்பு குறி (Separator)' : 'Separator'}
                      </label>
                      <select
                        value={seriesPasta.separator != null ? seriesPasta.separator : ''}
                        onChange={(e) => handleSeriesChange('pasta', 'separator', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                      >
                        <option value="">None (Empty, e.g. CBE366)</option>
                        <option value="-">Hyphen (-)</option>
                        <option value="/">Slash (/)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-orange-50 border-t border-orange-100 m-3 rounded-xl">
                  <span className="text-[9px] font-black uppercase text-orange-950 block tracking-wider">
                    {lang === 'ta' ? 'அடுத்த பில் மாதிரி' : 'Next Bill Preview'}
                  </span>
                  <span className="text-sm font-black text-orange-950 font-mono tracking-wide break-all">
                    {formatSamplePreview(seriesPasta, 'CBE')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 2: BRANCH DETAILS & ADDRESS (BRANCH INFO, GSTIN)            */}
        {/* ============================================================== */}
        {activeTab === 'branch' && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden animate-in fade-in-50 duration-150">
            <div className="p-4 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-[#D31018] text-white rounded-lg">
                  <MapPin className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-gray-900">
                    {lang === 'ta' ? 'கிளை முகவரி & ஜி.எஸ்.டி விவரங்கள் (Billing Invoice Details)' : 'Branch Address & GST Details'}
                  </h2>
                  <p className="text-[11px] text-gray-500">
                    {lang === 'ta' ? 'இன்வாய்ஸ் தலைப்பில் விற்பனையாளர் முகவரியாக அச்சிடப்படும்' : 'Printed on Sales Invoice header in Seller Information block'}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'கிளை பெயர் (Branch Name) *' : 'Branch Name *'}
                  </label>
                  <input
                    type="text"
                    value={settings.name || ''}
                    onChange={(e) => handleChange('name', e.target.value)}
                    placeholder="Coimbatore Branch"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'கிளை குறியீடு (Branch Code) *' : 'Branch Code *'}
                  </label>
                  <input
                    type="text"
                    value={settings.code || ''}
                    onChange={(e) => handleChange('code', e.target.value.toUpperCase())}
                    placeholder="CBE"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-bold uppercase focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  {lang === 'ta' ? 'முழு அஞ்சல் முகவரி (Full Address for Invoice) *' : 'Full Postal Address (for Invoice) *'}
                </label>
                <textarea
                  rows={2}
                  value={settings.address || ''}
                  onChange={(e) => handleChange('address', e.target.value)}
                  placeholder="124, Raja Street, Coimbatore - 641001, Tamil Nadu, India"
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'தொலைபேசி எண் (Phone / Mobile)' : 'Phone / Mobile Numbers'}
                  </label>
                  <input
                    type="text"
                    value={settings.phone || ''}
                    onChange={(e) => handleChange('phone', e.target.value)}
                    placeholder="0422-2391234 / 9443212345"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'மின்னஞ்சல் (Email)' : 'Email Address'}
                  </label>
                  <input
                    type="email"
                    value={settings.email || ''}
                    onChange={(e) => handleChange('email', e.target.value)}
                    placeholder="cbe@nsmuthiah.com"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'ஜி.எஸ்.டி எண் (GSTIN/UIN)' : 'GSTIN / UIN'}
                  </label>
                  <input
                    type="text"
                    value={settings.gstin || ''}
                    onChange={(e) => handleChange('gstin', e.target.value.toUpperCase())}
                    placeholder="33AAAAA0000A1Z5"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'மாநில பெயர் (State Name)' : 'State Name'}
                  </label>
                  <input
                    type="text"
                    value={settings.state_name || 'Tamil Nadu'}
                    onChange={(e) => handleChange('state_name', e.target.value)}
                    placeholder="Tamil Nadu"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'மாநில குறியீடு (State Code)' : 'State Code'}
                  </label>
                  <input
                    type="text"
                    value={settings.state_code || '33'}
                    onChange={(e) => handleChange('state_code', e.target.value)}
                    placeholder="33"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'நீதி வரம்பு (Jurisdiction)' : 'Jurisdiction City'}
                  </label>
                  <input
                    type="text"
                    value={settings.jurisdiction || ''}
                    onChange={(e) => handleChange('jurisdiction', e.target.value)}
                    placeholder="Coimbatore"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 3: BANK DETAILS                                             */}
        {/* ============================================================== */}
        {activeTab === 'bank' && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden animate-in fade-in-50 duration-150">
            <div className="p-4 border-b border-gray-100 bg-amber-50/50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-[#0B3B82] text-white rounded-lg">
                  <Landmark className="w-4 h-4 text-amber-300" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-gray-900">
                    {lang === 'ta' ? 'வங்கிக் கணக்கு விவரங்கள் (Invoice Bank Details)' : 'Branch Bank Account Details'}
                  </h2>
                  <p className="text-[11px] text-gray-500">
                    {lang === 'ta' ? 'A4 இன்வாய்ஸ் அடிப்பகுதியில் வாடிக்கையாளர் பணம் செலுத்துவதற்காக அச்சிடப்படும் (Thermal Receipt-ல் காட்டப்படாது)' : 'Printed on A4 Sales Invoice footer for NEFT/RTGS payments (omitted on Thermal rolls)'}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'வங்கி பெயர் (Bank Name)' : 'Bank Name'}
                  </label>
                  <input
                    type="text"
                    value={settings.bank_name || ''}
                    onChange={(e) => handleChange('bank_name', e.target.value)}
                    placeholder="Tamilnad Mercantile Bank (TMB)"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'வங்கி கணக்கு எண் (A/c Number)' : 'Bank Account Number'}
                  </label>
                  <input
                    type="text"
                    value={settings.bank_account_no || ''}
                    onChange={(e) => handleChange('bank_account_no', e.target.value)}
                    placeholder="106539655222660"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'வங்கி கிளை பெயர் (Branch Name)' : 'Bank Branch Name'}
                  </label>
                  <input
                    type="text"
                    value={settings.bank_branch || ''}
                    onChange={(e) => handleChange('bank_branch', e.target.value)}
                    placeholder="Raja Street, Coimbatore"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {lang === 'ta' ? 'IFSC குறியீடு (IFSC Code)' : 'IFSC Code'}
                  </label>
                  <input
                    type="text"
                    value={settings.bank_ifsc || ''}
                    onChange={(e) => handleChange('bank_ifsc', e.target.value.toUpperCase())}
                    placeholder="TMBL0000001"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 4: PRINT & TERMS                                            */}
        {/* ============================================================== */}
        {activeTab === 'terms' && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden animate-in fade-in-50 duration-150">
            <div className="p-4 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-[#0B3B82] text-white rounded-lg">
                  <FileText className="w-4 h-4 text-amber-300" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-gray-900">
                    {lang === 'ta' ? 'பிரிண்ட் விதிகள் & நிபந்தனைகள் (Declaration & Terms)' : 'Invoice Declaration & Terms of Sale'}
                  </h2>
                  <p className="text-[11px] text-gray-500">
                    {lang === 'ta' ? 'விற்பனை ரசீதுகளின் கீழ் அச்சிடப்படும் சட்டப்பூர்வ வாசகங்கள்' : 'Legal declaration and print terms shown on generated invoices'}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  {lang === 'ta' ? 'உறுதிமொழி வாசகம் (Declaration)' : 'Invoice Declaration'}
                </label>
                <textarea
                  rows={2}
                  value={settings.declaration || ''}
                  onChange={(e) => handleChange('declaration', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  {lang === 'ta' ? 'விதிகள் & நிபந்தனைகள் (Terms & Conditions)' : 'Terms & Conditions'}
                </label>
                <textarea
                  rows={4}
                  value={settings.terms_conditions || ''}
                  onChange={(e) => handleChange('terms_conditions', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82]"
                />
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  )
}
export default BranchSettingsPage