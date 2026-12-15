import { Inbox } from 'lucide-react'

export function EmptyState({ icon: Icon = Inbox, title, message, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-14 h-14 rounded-full bg-navy-50 flex items-center justify-center mb-4">
        <Icon className="w-7 h-7 text-navy-300" />
      </div>
      <h3 className="text-base font-semibold text-navy-800 mb-1">{title}</h3>
      {message && <p className="text-sm text-navy-400 max-w-sm">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
