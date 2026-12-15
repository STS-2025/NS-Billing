import { classNames } from '../../utils/format'

const variants = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200 font-bold',
  warning: 'bg-amber-50 text-amber-700 border-amber-200 font-bold',
  error: 'bg-red-50 text-red-700 border-red-200 font-bold',
  info: 'bg-blue-50 text-blue-700 border-blue-200 font-bold',
  neutral: 'bg-gray-100 text-gray-700 border-gray-200 font-bold',
  teal: 'bg-teal-50 text-teal-700 border-teal-200 font-bold',
}

export function Badge({ children, variant = 'neutral', className = '' }) {
  return (
    <span className={classNames(
      'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border',
      variants[variant],
      className
    )}>
      {children}
    </span>
  )
}
