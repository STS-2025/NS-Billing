import { useState, useEffect, useMemo } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, FilePlus2, Receipt, LogOut, Menu, X, CloudOff, Cloud,
  Calculator as CalcIcon
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useCompany } from '../context/CompanyContext'
import { signOut } from '../services/authService'
import { getInitials } from '../utils/format'
import { POSCalculator } from '../components/common/POSCalculator'
import { LanguageToggle } from '../components/common/LanguageToggle'
import nsLogo from '../assets/ns-logo.png'

export function BillingLayout() {
  const { profile, user, branchName, branchCode } = useAuth()
  const { company, companyLogo } = useCompany()
  const { t, lang } = useLanguage()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [calcOpen, setCalcOpen] = useState(false)
  const [isOnline, setIsOnline] = useState(navigator.onLine)

  const displayBranch = branchName || profile?.branch_name || (profile?.branch_code === 'CBE' ? 'Coimbatore' : (profile?.branch_code === 'MDU' ? 'Madurai' : 'Branch'))
  const displayCode = branchCode || profile?.branch_code || (displayBranch === 'Coimbatore' ? 'CBE' : (displayBranch === 'Madurai' ? 'MDU' : ''))

  const navItems = useMemo(() => [
    { to: '/billing', icon: LayoutDashboard, label: t('nav_dashboard'), end: true },
    { to: '/billing/new', icon: FilePlus2, label: t('nav_new_bill') },
    { to: '/billing/history', icon: Receipt, label: t('nav_my_bills') },
  ], [lang, t])

  // Global Alt+C shortcut to toggle calculator
  useEffect(() => {
    const handleGlobalKey = (e) => {
      if (e.altKey && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault()
        setCalcOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handleGlobalKey)
    return () => window.removeEventListener('keydown', handleGlobalKey)
  }, [])

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  const companyName = company?.brand_name || 'NS Asafoetida'

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#F8FAFC] flex flex-col lg:flex-row pb-20 md:pb-0">
      {/* Desktop & Tablet Sidebar in Royal Blue */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-[100dvh] max-h-[100dvh] w-72 max-w-[85vw] bg-[#0B3B82] text-white flex flex-col border-r border-[#072B63] transition-all duration-300 shadow-2xl overflow-hidden ${
          sidebarOpen
            ? 'translate-x-0 opacity-100 pointer-events-auto visible'
            : '-translate-x-full opacity-0 pointer-events-none invisible lg:visible lg:opacity-100 lg:pointer-events-auto lg:translate-x-0'
        }`}
      >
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
                <p className="text-sm font-black text-white tracking-wide truncate">{company?.brand_name || 'NS Asafoetida'}</p>
                <p className="text-[10px] text-blue-200 font-bold uppercase tracking-wider truncate">
                  {lang === 'ta' ? 'விற்பனையாளர் பிரிவு' : 'Salesperson Portal'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Online / Offline status */}
        <div className="px-4 py-2 border-b border-white/10 bg-[#0B3B82] shrink-0">
          <div className="flex items-center gap-2">
            {isOnline ? (
              <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <Cloud className="w-3.5 h-3.5" /> {t('status_online')}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <CloudOff className="w-3.5 h-3.5" /> {t('offline_draft_notice')}
              </span>
            )}
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-1.5 overscroll-contain">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-3 rounded-xl text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-[#D31018] text-white shadow-md border-l-4 border-white'
                    : 'text-white/80 hover:bg-[#072B63] hover:text-white'
                }`
              }
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* User Card & Always-Visible Sign Out Section */}
        <div className="px-3 py-3 border-t border-white/10 bg-[#072B63]/95 shrink-0 pb-6 md:pb-3">
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0B3B82] rounded-xl border border-white/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#D31018] text-white flex items-center justify-center text-xs font-black shadow-xs shrink-0">
                {getInitials(profile?.full_name || 'SalesPerson')}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{profile?.full_name || 'Sales Operator'}</p>
                <p className="text-[10px] text-white/70 truncate">{displayBranch} • {lang === 'ta' ? 'விற்பனையாளர்' : 'Salesperson'}</p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full mt-2 flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-[#D31018] text-white hover:bg-red-700 transition-colors cursor-pointer shadow-sm"
          >
            <LogOut className="w-4 h-4" /> {t('btn_sign_out')}
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Drawer Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-xs transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white border-b-2 border-[#D31018] px-2.5 sm:px-4 lg:px-5 py-2 flex items-center justify-between shadow-xs gap-2">
          {/* Brand & Left Navigation */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setSidebarOpen((prev) => !prev)
              }}
              className="md:hidden p-2 rounded-xl hover:bg-gray-100 text-[#0B3B82] active:scale-95 transition-all touch-manipulation cursor-pointer shrink-0"
              aria-label="Toggle navigation menu"
            >
              {sidebarOpen ? <X className="w-5 h-5 text-[#0B3B82]" /> : <Menu className="w-5 h-5 text-[#0B3B82]" />}
            </button>
            <div className="flex items-center gap-2">
              <img src={companyLogo} alt="NS Logo" className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0" />
              <div className="flex items-center gap-1.5">
                <h1 className="text-xs sm:text-sm font-black text-[#0B3B82] whitespace-nowrap">{companyName}</h1>
                <span className="px-1.5 sm:px-2 py-0.5 rounded text-[10px] bg-red-50 text-[#D31018] font-black border border-red-200 shrink-0 whitespace-nowrap">
                  {displayCode || displayBranch}
                </span>
              </div>
            </div>
          </div>

          {/* Tablet Quick-Nav Tabs (Visible on Tablet 768px-1023px) */}
          <div className="hidden md:flex lg:hidden items-center gap-1 bg-gray-100 p-1 rounded-xl shrink-0">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-black transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-[#D31018] text-white shadow-xs'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/60'
                  }`
                }
              >
                <item.icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Language Selector: EN / TA */}
            <LanguageToggle />

            <button
              type="button"
              onClick={() => setCalcOpen(true)}
              className="p-1.5 sm:px-2.5 sm:py-1.5 bg-[#0B3B82] hover:bg-[#072B63] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition-all cursor-pointer shrink-0"
              title="Open Calculator (Alt+C)"
            >
              <CalcIcon className="w-4 h-4 text-amber-300" />
              <span className="hidden sm:inline">{t('btn_calculator')}</span>
              <span className="text-[10px] bg-white/20 px-1 py-0.2 rounded font-mono hidden xl:inline">Alt+C</span>
            </button>

            {!isOnline && (
              <span className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-amber-700 bg-amber-50 px-1.5 sm:px-2 py-0.5 rounded-full border border-amber-200 shrink-0">
                <CloudOff className="w-3 h-3" /> <span className="hidden sm:inline">{t('status_offline')}</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="lg:hidden text-gray-500 hover:text-[#D31018] p-1.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 lg:p-6 pb-28 md:pb-6 overflow-x-hidden touch-pan-y" style={{ WebkitOverflowScrolling: 'touch' }}>
          <Outlet />
        </main>

        <POSCalculator isOpen={calcOpen} onClose={() => setCalcOpen(false)} />
      </div>

      {/* Mobile Bottom Navigation Bar in White & Royal Blue with Safe-Area Padding */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-gray-200 shadow-xl flex items-center justify-around py-2 px-2 safe-area-bottom">
        <NavLink
          to="/billing"
          end
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 py-1 px-3 rounded-lg text-[10px] font-bold transition-colors ${
              isActive ? 'text-[#D31018]' : 'text-gray-500 hover:text-[#0B3B82]'
            }`
          }
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>{t('nav_home')}</span>
        </NavLink>

        <NavLink
          to="/billing/new"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 py-1.5 px-5 rounded-2xl text-[11px] font-black transition-all ${
              isActive
                ? 'bg-[#D31018] text-white shadow-md scale-105'
                : 'bg-[#0B3B82] text-white font-bold hover:bg-[#072B63]'
            }`
          }
        >
          <FilePlus2 className="w-4 h-4" />
          <span>+ {t('nav_new_bill')}</span>
        </NavLink>

        <NavLink
          to="/billing/history"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 py-1 px-3 rounded-lg text-[10px] font-bold transition-colors ${
              isActive ? 'text-[#D31018]' : 'text-gray-500 hover:text-[#0B3B82]'
            }`
          }
        >
          <Receipt className="w-4 h-4" />
          <span>{t('nav_my_bills')}</span>
        </NavLink>
      </nav>
    </div>
  )
}
