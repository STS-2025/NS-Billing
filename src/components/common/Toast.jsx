import { useEffect, useState, createContext, useContext, useCallback, useMemo } from 'react'
import { CheckCircle, XCircle, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const showToast = useCallback((type, message, duration = 4000) => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, type, message }])
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }, duration)
    }
  }, [])

  const remove = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const toast = useMemo(() => ({
    success: (msg) => showToast('success', msg),
    error: (msg) => showToast('error', msg),
    info: (msg) => showToast('info', msg),
  }), [showToast])

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-start gap-3 rounded-xl shadow-lg p-4 animate-slide-up ${
              t.type === 'success' ? 'bg-success-50 border border-success-500/20' :
              t.type === 'error' ? 'bg-error-50 border border-error-500/20' :
              'bg-accent-50 border border-accent-500/20'
            }`}
          >
            {t.type === 'success' && <CheckCircle className="w-5 h-5 text-success-600 flex-shrink-0 mt-0.5" />}
            {t.type === 'error' && <XCircle className="w-5 h-5 text-error-600 flex-shrink-0 mt-0.5" />}
            {t.type === 'info' && <Info className="w-5 h-5 text-accent-600 flex-shrink-0 mt-0.5" />}
            <p className="text-sm text-navy-900 flex-1">{t.message}</p>
            <button onClick={() => remove(t.id)} className="text-navy-400 hover:text-navy-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
