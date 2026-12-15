import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export function Input({ label, error, className = '', ...props }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label className="text-sm font-medium text-navy-700">{label}</label>
      )}
      <input
        className={`px-4 py-2.5 rounded-lg border text-sm text-navy-900 placeholder:text-navy-300
          focus:outline-none focus:ring-2 focus:ring-[#0B3B82] focus:border-[#0B3B82] transition-colors bg-white
          ${error ? 'border-error-500' : 'border-gray-300'} ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-error-600">{error}</p>}
    </div>
  )
}

export function PasswordInput({ label, error, className = '', ...props }) {
  const [show, setShow] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label className="text-sm font-medium text-navy-700">{label}</label>
      )}
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          className={`w-full px-4 py-2.5 pr-11 rounded-lg border text-sm text-navy-900 placeholder:text-navy-300
            focus:outline-none focus:ring-2 focus:ring-[#0B3B82] focus:border-[#0B3B82] transition-colors bg-white
            ${error ? 'border-error-500' : 'border-gray-300'} ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShow(!show)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#0B3B82] p-1.5 transition-colors cursor-pointer"
          tabIndex={-1}
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4 text-gray-500" />}
        </button>
      </div>
      {error && <p className="text-xs text-error-600">{error}</p>}
    </div>
  )
}

export function Select({ label, error, children, className = '', ...props }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label className="text-sm font-medium text-navy-700">{label}</label>
      )}
      <select
        className={`px-4 py-2.5 rounded-lg border text-sm text-navy-900
          focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-colors bg-white
          ${error ? 'border-error-500' : 'border-navy-200'} ${className}`}
        {...props}
      >
        {children}
      </select>
      {error && <p className="text-xs text-error-600">{error}</p>}
    </div>
  )
}

export function Textarea({ label, error, className = '', ...props }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label className="text-sm font-medium text-navy-700">{label}</label>
      )}
      <textarea
        className={`px-4 py-2.5 rounded-lg border text-sm text-navy-900 placeholder:text-navy-300
          focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-colors bg-white
          ${error ? 'border-error-500' : 'border-navy-200'} ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-error-600">{error}</p>}
    </div>
  )
}
