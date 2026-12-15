import { Languages } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

export function LanguageToggle({ className = '', variant = 'light' }) {
  const { lang, setLang } = useLanguage()

  const isLight = variant === 'light' // on light header or dark header

  return (
    <div
      className={`inline-flex items-center p-0.5 rounded-xl border transition-all ${
        isLight
          ? 'bg-gray-100 border-gray-200 text-gray-700'
          : 'bg-[#072B63] border-white/20 text-white'
      } ${className}`}
      title="Switch Language: English / தமிழ்"
    >
      
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`px-2 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
          lang === 'en'
            ? 'bg-[#0B3B82] text-white shadow-xs'
            : isLight
            ? 'text-gray-500 hover:text-gray-900'
            : 'text-white/60 hover:text-white'
        }`}
      >
        EN
      </button>

      <button
        type="button"
        onClick={() => setLang('ta')}
        className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
          lang === 'ta'
            ? 'bg-[#D31018] text-white shadow-xs'
            : isLight
            ? 'text-gray-500 hover:text-gray-900'
            : 'text-white/60 hover:text-white'
        }`}
      >
        TA
      </button>
    </div>
  )
}
