import { Loader2 } from 'lucide-react'

export function Spinner({ size = 'md', className = '' }) {
  const sizes = { sm: 'w-4 h-4', md: 'w-6 h-6', lg: 'w-8 h-8' }
  return <Loader2 className={`animate-spin text-teal-500 ${sizes[size]} ${className}`} />
}

export function FullPageLoader({ message = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-3">
      <Spinner size="lg" />
      <p className="text-sm text-navy-500">{message}</p>
    </div>
  )
}

export function InlineLoader({ message = '' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-8">
      <Spinner size="sm" />
      {message && <p className="text-sm text-navy-500">{message}</p>}
    </div>
  )
}
