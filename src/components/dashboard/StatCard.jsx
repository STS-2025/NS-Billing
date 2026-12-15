import { classNames } from '../../utils/format'

export function StatCard({ icon: Icon, label, value, sublabel, color = 'navy', trend }) {
  const colorClasses = {
    navy: 'bg-blue-50 text-[#0B3B82]',
    teal: 'bg-emerald-50 text-emerald-700',
    accent: 'bg-amber-50 text-amber-700',
    success: 'bg-emerald-50 text-emerald-700',
    warning: 'bg-amber-50 text-amber-700',
    error: 'bg-red-50 text-[#D31018]',
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-3.5 sm:p-5 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] sm:text-xs font-bold text-gray-500 uppercase tracking-wider truncate">{label}</p>
          <p className="text-lg sm:text-2xl font-black text-gray-900 mt-1 sm:mt-1.5 truncate">{value}</p>
          {sublabel && <p className="text-[10px] sm:text-xs text-gray-400 mt-0.5 truncate">{sublabel}</p>}
        </div>
        {Icon && (
          <div className={classNames('w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 shadow-2xs', colorClasses[color])}>
            <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        )}
      </div>
      {trend && (
        <div className="mt-2.5 flex items-center gap-1 text-[11px]">
          <span className={trend.positive ? 'text-emerald-600 font-bold' : 'text-red-600 font-bold'}>
            {trend.positive ? '+' : ''}{trend.value}
          </span>
          <span className="text-gray-400">{trend.label}</span>
        </div>
      )}
    </div>
  )
}
