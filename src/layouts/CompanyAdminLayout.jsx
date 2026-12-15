import { useState, useMemo } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Building2, LogOut, Menu, X,
  ShoppingCart, Users, FileText, Settings, BarChart3, Layers,
  GitBranch, Calculator as CalcIcon, Boxes, Award
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useCompany } from '../context/CompanyContext'
import { signOut } from '../services/authService'
import { getInitials } from '../utils/format'
import { POSCalculator } from '../components/common/POSCalculator'
import { LanguageToggle } from '../components/common/LanguageToggle'
import nsLogo from '../assets/ns-logo.png'

export function CompanyAdminLayout() {
  const { profile, user } = useAuth()
  const { company, companyLogo } = useCompany()
  const { t, lang } = useLanguage()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [calcOpen, setCalcOpen] = useState(false)

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  const navItems = useMemo(() => [
    { to: '/company', icon: LayoutDashboard, label: t('nav_dashboard'), end: true },
    { to: '/company/analyzer', icon: BarChart3, label: t('nav_analyzer'), highlight: true },
    { to: '/company/branches', icon: GitBranch, label: t('nav_branches') },
    { to: '/company/products', icon: ShoppingCart, label: t('nav_products') },
    { to: '/company/stock', icon: Boxes, label: t('nav_stock') },
    { to: '/company/categories', icon: Layers, label: t('nav_categories') },
    { to: '/company/customers', icon: Users, label: t('nav_customers') },
    { to: '/company/invoices', icon: FileText, label: t('nav_invoices') },
    { to: '/company/salespersons', icon: Users, label: t('nav_salespersons') },
    { to: '/company/settings', icon: Settings, label: t('nav_settings') },
  ], [lang, t])

  const companyName = company?.brand_name || 'NS Asafoetida'
  const companyFullName = company?.name || 'N.S. Muthiah & Sons - NS Asafoetida'

  return (
    <div className="h-screen max-h-screen overflow-hidden bg-[#F8FAFC] flex">
      {/* Desktop & Mobile Sidebar in NS Box Royal Blue (Permanently Fixed on Desktop) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 h-full w-72 max-w-[85vw] shrink-0 bg-[#0B3B82] text-white flex flex-col border-r border-[#072B63] transition-all duration-300 shadow-2xl overflow-hidden ${
          sidebarOpen
            ? 'translate-x-0 opacity-100 pointer-events-auto visible'
            : '-translate-x-full opacity-0 pointer-events-none invisible lg:visible lg:opacity-100 lg:pointer-events-auto lg:translate-x-0'
        }`}
      >
        {/* Brand Header with real NS Logo & Mobile Close */}
        <div className="px-4 py-3.5 border-b border-white/10 bg-[#072B63]/60 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-1 bg-white rounded-xl shadow-md shrink-0">
                <img
                  src={companyLogo}
                  alt="NS Logo"
                  className="w-9 h-9 object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-black text-white tracking-wide truncate">NS Admin</p>
                <p className="text-[10px] text-red-300 font-bold uppercase tracking-wider truncate">
                  {lang === 'ta' ? 'தலைமை நிர்வாகம் (HO)' : 'Head Office Admin'}
                </p>
              </div>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="mt-2 px-2.5 py-0.5 rounded-md bg-[#D31018] text-white text-center font-bold text-[10px] shadow-xs truncate flex items-center justify-center gap-1">
            <Award className="w-3 h-3 text-amber-300 shrink-0" />
            <span className="truncate">{company?.heritage_text || t('heritage_badge')}</span>
          </div>
        </div>

        {/* Navigation - min-h-0 allows proper scrolling on all device dimensions */}
        <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-1 overscroll-contain">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-[#D31018] text-white shadow-md border-l-4 border-white'
                    : item.highlight
                    ? 'bg-white/15 text-white hover:bg-white/25 border border-white/20'
                    : 'text-white/80 hover:bg-[#072B63] hover:text-white'
                }`
              }
            >
              <item.icon className="w-4 h-4" />
              {item.label}
              {item.highlight && (
                <span className="ml-auto text-[9px] bg-[#D31018] text-white px-1.5 py-0.5 rounded font-black">
                  {lang === 'ta' ? 'ஆய்வாளர்' : 'ANALYZER'}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* User Card & Always-Visible Sign Out Section */}
        <div className="px-3 py-3 border-t border-white/10 bg-[#072B63]/95 shrink-0 pb-6 lg:pb-3">
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0B3B82] rounded-xl border border-white/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#D31018] text-white flex items-center justify-center text-xs font-black shadow-xs shrink-0">
                {getInitials(profile?.full_name || 'Admin')}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">NS Admin</p>
                <p className="text-[10px] text-white/70 truncate">{profile?.email || (lang === 'ta' ? 'முதன்மை நிர்வாகி' : 'Head Office Admin')}</p>
              </div>
            </div>
          </div>
          <button
            onClick={handleSignOut}
            className="w-full mt-2 flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-[#D31018] text-white hover:bg-red-700 transition-colors cursor-pointer shadow-sm"
          >
            <LogOut className="w-4 h-4" /> {t('btn_sign_out')}
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Main Content - Fixed Header & Independent Scroll Container */}
      <div className="flex-1 flex flex-col h-[100dvh] min-h-[100dvh] min-w-0 overflow-hidden">
        <header className="shrink-0 z-20 bg-white border-b-2 border-[#D31018] px-3 sm:px-6 py-2.5 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden p-2 rounded-xl hover:bg-gray-100 text-[#0B3B82]"
              aria-label="Toggle menu"
            >
              {sidebarOpen ? <X className="w-5 h-5 text-[#0B3B82]" /> : <Menu className="w-5 h-5 text-[#0B3B82]" />}
            </button>
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <img src={companyLogo} alt="NS Logo" className="w-7 h-7 object-contain shrink-0" />
              <h1 className="text-xs sm:text-base font-black text-[#0B3B82] flex items-center gap-1.5 truncate">
                <span className="truncate">{companyFullName}</span>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] bg-red-50 text-[#D31018] font-bold border border-red-200 shrink-0">
                  {t('branch_ho')}
                </span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Dedicated Language Selector Switch: EN / TA */}
            <LanguageToggle />

            <button
              onClick={() => setCalcOpen(true)}
              className="px-2.5 sm:px-3 py-1.5 bg-[#0B3B82] hover:bg-[#072B63] text-white text-xs font-bold rounded-xl flex items-center gap-1 shadow-xs transition-all cursor-pointer"
              title="Open Calculator (Alt+C)"
            >
              <CalcIcon className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">{t('btn_calculator')}</span>
            </button>

            {/* Direct Mobile Sign Out Button */}
            <button
              onClick={handleSignOut}
              className="lg:hidden p-1.5 rounded-xl text-[#D31018] bg-red-50 hover:bg-red-100 border border-red-200 transition-colors"
              title={t('btn_sign_out')}
            >
              <LogOut className="w-4 h-4" />
            </button>

            <div className="text-right text-xs hidden md:block">
              <span className="text-gray-500 hidden sm:inline">Ph: +91 (452) 2323966 | </span>
              <span className="font-bold text-[#D31018]">NS Asafoetida</span>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 lg:p-6 pb-24 sm:pb-20 lg:pb-6 touch-pan-y" style={{ WebkitOverflowScrolling: 'touch' }}>
          <Outlet />
        </main>

        <POSCalculator isOpen={calcOpen} onClose={() => setCalcOpen(false)} />
      </div>
    </div>
  )
}
