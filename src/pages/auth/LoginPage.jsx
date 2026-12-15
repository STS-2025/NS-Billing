import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Lock, User, Eye, EyeOff, ArrowRight, ShieldCheck,
  Building2, Store, Award, Phone
} from 'lucide-react'
import { signIn, getUserProfile } from '../../services/authService'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { useCompany } from '../../context/CompanyContext'
import { LanguageToggle } from '../../components/common/LanguageToggle'
import { useToast } from '../../components/common/Toast'
import nsLogo from '../../assets/ns-logo.png'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const { t, lang } = useLanguage()
  const { company, companyLogo } = useCompany()
  const { login } = useAuth()

  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(location.state?.error || '')

  const handleSignIn = async (e) => {
    e.preventDefault()
    if (!loginId || !password) {
      setError(lang === 'ta' ? 'உள்நுழைவு ஐடி மற்றும் கடவுச்சொல்லை உள்ளிடவும்' : 'Please enter your Login ID and password')
      return
    }

    setLoading(true)
    setError('')

    try {
      const result = await login(loginId, password)
      const profile = result.profile || (await getUserProfile(result.user?.id))

      if (!profile) {
        setError(
          lang === 'ta'
            ? 'உங்கள் கணக்கு என்.எஸ் நிறுவனத்தில் பதிவு செய்யப்படவில்லை. நிர்வாகியை அணுகவும்.'
            : 'Your account is not registered. Please contact your administrator.'
        )
        setLoading(false)
        return
      }

      if (!profile.is_active) {
        setError(
          lang === 'ta'
            ? 'உங்கள் கணக்கு முடக்கப்பட்டுள்ளது. நிர்வாகியை அணுகவும்.'
            : 'Your account has been deactivated. Please contact your administrator.'
        )
        setLoading(false)
        return
      }

      toast.success(lang === 'ta' ? 'நல்வரவு!' : 'Welcome back!')

      const dashboardMap = {
        company_admin: '/company',
        branch_admin: '/branch',
        billing_operator: '/billing/new',
      }
      navigate(dashboardMap[profile.role] || '/login', { replace: true })
    } catch (err) {
      setError(err.message || (lang === 'ta' ? 'உள்நுழைவு தோல்வியடைந்தது. விபரங்களைச் சரிபார்க்கவும்.' : 'Failed to sign in. Please verify your credentials.'))
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-between relative selection:bg-[#D31018] selection:text-white">
      {/* Background Decor */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[25%] -left-[10%] w-[50%] h-[50%] rounded-full bg-[#0B3B82]/30 blur-[130px]" />
        <div className="absolute -bottom-[20%] -right-[10%] w-[50%] h-[50%] rounded-full bg-[#D31018]/25 blur-[140px]" />
      </div>

      {/* Top Header / Branding Bar */}
      <header className="relative z-10 w-full px-4 sm:px-8 py-3.5 border-b border-white/10 bg-black/20 backdrop-blur-md flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white p-1 shadow-md border border-white/20 flex items-center justify-center shrink-0">
            <img src={companyLogo} alt="NS Asafoetida Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="text-white font-black text-xs sm:text-sm tracking-wider uppercase flex items-center gap-2">
              <span>{company?.brand_name || t('brand_name')}</span>
              <span className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#D31018] text-white">
                {company?.heritage_text || t('heritage_badge')}
              </span>
            </h1>
            <p className="text-[10px] sm:text-[11px] text-gray-400 font-medium truncate">{company?.name || 'N.S. Muthiah & Sons, Madurai'}</p>
          </div>
        </div>

        {/* Language Switcher Button (TA / EN) */}
        <div className="flex items-center gap-2">
          <LanguageToggle variant="dark" />
        </div>
      </header>

      {/* Main Login Form Container */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-3.5 sm:p-6 my-auto">
        <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-gray-100 grid grid-cols-1 md:grid-cols-12 min-h-[480px]">
          
          {/* Left Side: Brand Visual Showcase (Desktop only) */}
          <div className="hidden md:flex md:col-span-5 bg-gradient-to-br from-[#0B3B82] via-[#072B63] to-[#041738] p-6 sm:p-8 text-white flex-col justify-between relative overflow-hidden">
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-amber-400/20 rounded-full blur-2xl pointer-events-none" />
            <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-[#D31018]/30 rounded-full blur-2xl pointer-events-none" />

            <div className="relative z-10">
              <div className="w-20 h-20 bg-white rounded-2xl p-2 shadow-xl mb-5 flex items-center justify-center">
                <img src={companyLogo} alt="NS Logo" className="w-full h-full object-contain" />
              </div>

              <div className="inline-block px-2.5 py-1 rounded-full bg-amber-400 text-amber-950 font-black text-xs uppercase tracking-wider mb-2">
                {company?.heritage_text || t('heritage_badge')}
              </div>
              <h2 className="text-2xl font-black tracking-tight leading-tight">
                {company?.brand_name || t('brand_name')}
              </h2>
              <p className="text-xs text-blue-200 mt-1 font-medium">
                {company?.name || t('company_subtitle')}
              </p>
              <p className="text-[11px] text-gray-300 mt-1">
                {company?.address || t('address')}
              </p>
            </div>

            {/* Portal Role Badges */}
            <div className="relative z-10 my-6 space-y-2.5">
              <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/10 backdrop-blur-xs border border-white/10 text-xs">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{lang === 'ta' ? 'தலைமை நிர்வாகம் (Company Admin)' : 'Company Head Office Admin'}</span>
              </div>
              <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/10 backdrop-blur-xs border border-white/10 text-xs">
                <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{lang === 'ta' ? 'கிளை மேலாளர் (Branch Manager)' : 'Branch Manager Portal'}</span>
              </div>
              <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/10 backdrop-blur-xs border border-white/10 text-xs">
                <Store className="w-4 h-4 text-blue-300 shrink-0" />
                <span>{lang === 'ta' ? 'விற்பனையாளர் பிரிவு (Salesperson)' : 'Salesperson Counter Hub'}</span>
              </div>
            </div>

            <div className="relative z-10 text-[11px] text-blue-200/80 border-t border-white/10 pt-3">
              {t('founder_title')}
            </div>
          </div>

          {/* Right Side: Clean Login Form (Mobile Optimized) */}
          <div className="md:col-span-7 p-5 sm:p-8 md:p-10 flex flex-col justify-center bg-white">
            <div className="max-w-md mx-auto w-full">
              
              {/* Mobile Only Brand Header */}
              <div className="md:hidden flex items-center gap-3 mb-5 p-3 rounded-2xl bg-gradient-to-r from-blue-50 to-amber-50/50 border border-blue-100">
                <div className="w-12 h-12 rounded-xl bg-white p-1 shadow-sm border border-gray-200 flex items-center justify-center shrink-0">
                  <img src={companyLogo} alt="Logo" className="w-full h-full object-contain" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-[#0B3B82] uppercase tracking-wide leading-tight">
                    {company?.brand_name || t('brand_name')}
                  </h2>
                  <span className="text-[10px] font-bold text-[#D31018] flex items-center gap-1">
                    <Award className="w-3 h-3 text-[#D31018] shrink-0" />
                    <span>{company?.heritage_text || t('heritage_badge')}</span>
                  </span>
                </div>
              </div>

              <div className="mb-5 sm:mb-6">
                <h3 className="text-xl sm:text-2xl font-black text-[#0B3B82] tracking-tight">
                  {t('welcome_login')}
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  {t('login_desc')}
                </p>
              </div>

              {error && (
                <div className="p-3.5 mb-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-[#D31018] font-bold">
                  {error}
                </div>
              )}

              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label className="block text-xs font-black text-gray-700 uppercase tracking-wider mb-1.5">
                    {lang === 'ta' ? 'உள்நுழைவு ஐடி / கைபேசி / மின்னஞ்சல்' : 'Login ID / Mobile / Email'} *
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="text"
                      value={loginId}
                      onChange={(e) => setLoginId(e.target.value)}
                      placeholder={lang === 'ta' ? 'எ.கா: info@nsasafoetida.com அல்லது கிளை / விற்பனையாளர் ஐடி' : 'e.g. info@nsasafoetida.com or branch / salesperson ID'}
                      required
                      autoFocus
                      className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-gray-200 text-sm font-bold text-gray-900 bg-gray-50 focus:bg-white focus:outline-none focus:border-[#0B3B82] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-gray-700 uppercase tracking-wider mb-1.5">
                    {t('field_password')} *
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="w-full pl-10 pr-10 py-3 rounded-xl border-2 border-gray-200 text-sm font-bold text-gray-900 bg-gray-50 focus:bg-white focus:outline-none focus:border-[#0B3B82] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 bg-[#D31018] hover:bg-red-700 active:scale-[0.99] text-white rounded-xl text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-red-600/30 transition-all cursor-pointer disabled:opacity-50 mt-3"
                >
                  {loading ? (
                    <span className="inline-block animate-pulse">
                      {lang === 'ta' ? 'சரிபார்க்கப்படுகிறது...' : 'Signing in...'}
                    </span>
                  ) : (
                    <>
                      <span>{t('btn_sign_in')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Informative Security Footer */}
              <div className="mt-5 pt-4 border-t border-gray-100 bg-gray-50/80 p-3 rounded-2xl">
                <p className="text-[11px] text-gray-600 font-medium leading-relaxed flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                  <span>
                    {lang === 'ta' 
                      ? 'கிளை மற்றும் விற்பனையாளர் கணக்குகள் நிர்வாகத்தால் உருவாக்கப்படும்.'
                      : 'Branch & Salesperson credentials are assigned by Management.'}
                  </span>
                </p>
              </div>

            </div>
          </div>
        </div>
      </main>

      {/* Footer copyright */}
      <footer className="relative z-10 py-2.5 text-center text-xs text-gray-400 border-t border-white/5">
        {t('rights_reserved')}
      </footer>
    </div>
  )
}
