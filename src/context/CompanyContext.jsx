import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getCompanySettings, updateCompanySettings as updateService } from '../services/companyService'
import nsLogoDefault from '../assets/ns-logo.png'

const COMPANY_STORAGE_KEY = 'ns_company_settings'

export const DEFAULT_COMPANY = {
  name: 'N.S. Muthiah & Sons - NS Asafoetida',
  brand_name: 'NS Asafoetida',
  heritage_text: '72 ஆண்டு பாரம்பரியம் (72 Years of Tradition)',
  address: '43-43A, Chitrakara Street, Madurai-625001, Tamil Nadu',
  phone: '+91 (452) 2323966',
  email: 'info@nsasafoetida.com',
  gst_number: '33AABCN1234F1Z5',
  logo_url: '',
  invoice_prefix: 'NS',
}

const CompanyContext = createContext(null)

export function CompanyProvider({ children }) {
  const [company, setCompanyState] = useState(() => {
    try {
      const saved = localStorage.getItem(COMPANY_STORAGE_KEY)
      if (saved) return { ...DEFAULT_COMPANY, ...JSON.parse(saved) }
    } catch (e) {}
    return DEFAULT_COMPANY
  })

  const loadCompany = useCallback(async () => {
    try {
      const data = await getCompanySettings()
      if (data) {
        const merged = { ...DEFAULT_COMPANY, ...data }
        setCompanyState(merged)
        localStorage.setItem(COMPANY_STORAGE_KEY, JSON.stringify(merged))
      }
    } catch (e) {
      console.warn('Could not fetch company settings from Supabase:', e)
    }
  }, [])

  useEffect(() => {
    loadCompany()

    const handleUpdate = () => {
      try {
        const saved = localStorage.getItem(COMPANY_STORAGE_KEY)
        if (saved) setCompanyState({ ...DEFAULT_COMPANY, ...JSON.parse(saved) })
      } catch (e) {}
      loadCompany()
    }

    window.addEventListener('ns_company_updated', handleUpdate)
    window.addEventListener('storage', handleUpdate)
    return () => {
      window.removeEventListener('ns_company_updated', handleUpdate)
      window.removeEventListener('storage', handleUpdate)
    }
  }, [loadCompany])

  const updateCompany = useCallback(async (updates) => {
    const updated = await updateService(updates)
    const merged = { ...DEFAULT_COMPANY, ...(updated || updates) }
    setCompanyState(merged)
    localStorage.setItem(COMPANY_STORAGE_KEY, JSON.stringify(merged))

    // Update in custom session if present
    try {
      const sessRaw = localStorage.getItem('ns_custom_session')
      if (sessRaw) {
        const sess = JSON.parse(sessRaw)
        if (sess?.profile) {
          sess.profile.company = merged
          localStorage.setItem('ns_custom_session', JSON.stringify(sess))
        }
      }
    } catch (e) {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ns_company_updated'))
      window.dispatchEvent(new Event('storage'))
    }
    return merged
  }, [])

  const companyLogo = company.logo_url || nsLogoDefault

  return (
    <CompanyContext.Provider value={{ company, companyLogo, updateCompany, refreshCompany: loadCompany }}>
      {children}
    </CompanyContext.Provider>
  )
}

export function useCompany() {
  const context = useContext(CompanyContext)
  if (!context) {
    throw new Error('useCompany must be used within a CompanyProvider')
  }
  return context
}
