import { createContext, useContext, useState, useEffect } from 'react'
import { translations } from '../i18n/translations'

const LanguageContext = createContext(null)

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    // Default application start must always be English ('en')
    const sessionLang = sessionStorage.getItem('ns_lang')
    if (sessionLang === 'ta' || sessionLang === 'en') {
      return sessionLang
    }
    return 'en'
  })

  useEffect(() => {
    sessionStorage.setItem('ns_lang', lang)
    localStorage.setItem('ns_lang', lang)
  }, [lang])

  const setLang = (newLang) => {
    if (newLang === 'en' || newLang === 'ta') {
      setLangState(newLang)
    }
  }

  const toggleLang = () => {
    setLangState((prev) => (prev === 'ta' ? 'en' : 'ta'))
  }

  const t = (key, fallback = '') => {
    const dict = translations[lang] || translations.en
    return dict[key] || fallback || key
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider')
  }
  return context
}
