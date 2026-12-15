import { useState, useEffect } from 'react'
import { BarChart3, IndianRupee, FileText, TrendingUp, Calendar, Package, User } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getInvoices } from '../../services/billingService'
import { Card, CardHeader, CardBody } from '../../components/common/Card'
import { StatCard } from '../../components/dashboard/StatCard'
import { InlineLoader } from '../../components/common/Spinner'
import { Badge } from '../../components/common/Badge'
import { formatCurrency, formatDateTime, getPaymentMethodLabel } from '../../utils/format'
import { supabase } from '../../services/supabase'

export function ReportsPage() {
  const { companyId } = useAuth()
  const [loading, setLoading] = useState(true)
  const [reportType, setReportType] = useState('daily')
  const [bills, setBills] = useState([])
  const [summary, setSummary] = useState(null)
  const [topProducts, setTopProducts] = useState([])
  const [salespersonStats, setSalespersonStats] = useState([])
  const [customerStats, setCustomerStats] = useState([])

  useEffect(() => {
    if (!companyId) return
    async function load() {
      setLoading(true)
      try {
        const now = new Date()
        let startDate
        if (reportType === 'daily') {
          startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        } else if (reportType === 'monthly') {
          startDate = new Date(now.getFullYear(), now.getMonth(), 1)
        } else {
          startDate = new Date(now.getFullYear(), 0, 1)
        }

        const allBills = await getInvoices(companyId, { startDate: startDate.toISOString() })
        const active = (allBills || []).filter((b) => b.status === 'finalized')
        setBills(active)

        const totalSales = active.reduce((s, b) => s + Number(b.grand_total), 0)
        const totalDiscount = active.reduce((s, b) => s + Number(b.discount_amount), 0)
        const totalGST = active.reduce((s, b) => s + Number(b.gst_amount), 0)
        const cashSales = active.filter((b) => b.payment_method === 'cash').reduce((s, b) => s + Number(b.grand_total), 0)
        const upiSales = active.filter((b) => b.payment_method === 'upi').reduce((s, b) => s + Number(b.grand_total), 0)
        const creditSales = active.filter((b) => b.payment_method === 'credit').reduce((s, b) => s + Number(b.grand_total), 0)

        setSummary({ totalSales, totalDiscount, totalGST, cashSales, upiSales, creditSales, count: active.length })

        // Top products
        const { data: items } = await supabase
          .from('invoice_items')
          .select('product_name, quantity, line_total')
          .eq('company_id', companyId)
          .gte('created_at', '1970-01-01')
          .order('created_at', { ascending: false })
          .limit(500)

        const productMap = {}
        for (const item of (items || [])) {
          if (!productMap[item.product_name]) {
            productMap[item.product_name] = { name: item.product_name, qty: 0, total: 0 }
          }
          productMap[item.product_name].qty += Number(item.quantity)
          productMap[item.product_name].total += Number(item.line_total)
        }
        setTopProducts(Object.values(productMap).sort((a, b) => b.total - a.total).slice(0, 10))

        // Salesperson stats
        const spMap = {}
        for (const b of active) {
          const name = b.salesperson_name || 'Unknown'
          if (!spMap[name]) spMap[name] = { name, count: 0, total: 0 }
          spMap[name].count++
          spMap[name].total += Number(b.grand_total)
        }
        setSalespersonStats(Object.values(spMap).sort((a, b) => b.total - a.total))

        // Customer stats
        const custMap = {}
        for (const b of active) {
          const name = b.customer_name || 'Walk-in'
          if (!custMap[name]) custMap[name] = { name, count: 0, total: 0 }
          custMap[name].count++
          custMap[name].total += Number(b.grand_total)
        }
        setCustomerStats(Object.values(custMap).sort((a, b) => b.total - a.total).slice(0, 10))

      } catch (err) {
        console.error('Report error:', err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [companyId, reportType])

  if (loading) return <InlineLoader message="Generating reports..." />

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Reports</h2>
          <p className="text-sm text-navy-400 mt-1">Analyze your sales performance</p>
        </div>
        <div className="flex gap-2">
          {['daily', 'monthly', 'yearly'].map((t) => (
            <button
              key={t}
              onClick={() => setReportType(t)}
              className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${
                reportType === t ? 'bg-navy-900 text-white' : 'bg-white border border-navy-200 text-navy-600 hover:bg-navy-50'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={IndianRupee} label="Total Sales" value={formatCurrency(summary.totalSales)} color="success" />
          <StatCard icon={FileText} label="Total Bills" value={summary.count} color="accent" />
          <StatCard icon={TrendingUp} label="Total Discount" value={formatCurrency(summary.totalDiscount)} color="warning" />
          <StatCard icon={Calendar} label="Total GST" value={formatCurrency(summary.totalGST)} color="navy" />
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard icon={IndianRupee} label="Cash Sales" value={formatCurrency(summary.cashSales)} color="success" />
          <StatCard icon={IndianRupee} label="UPI Sales" value={formatCurrency(summary.upiSales)} color="teal" />
          <StatCard icon={IndianRupee} label="Credit Sales" value={formatCurrency(summary.creditSales)} color="warning" />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><h3 className="font-semibold text-navy-900 flex items-center gap-2"><Package className="w-4 h-4 text-teal-600" /> Top Products</h3></CardHeader>
          <CardBody>
            {topProducts.length === 0 ? <p className="text-sm text-navy-400 text-center py-4">No data</p> : (
              <div className="space-y-3">
                {topProducts.map((p, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-navy-100 text-navy-600 text-xs flex items-center justify-center font-medium">{i + 1}</span>
                      <span className="font-medium text-navy-900">{p.name}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-navy-600">{p.qty} sold</span>
                      <span className="ml-3 font-medium text-navy-900">{formatCurrency(p.total)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader><h3 className="font-semibold text-navy-900 flex items-center gap-2"><User className="w-4 h-4 text-teal-600" /> Salesperson Performance</h3></CardHeader>
          <CardBody>
            {salespersonStats.length === 0 ? <p className="text-sm text-navy-400 text-center py-4">No data</p> : (
              <div className="space-y-3">
                {salespersonStats.map((s, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-navy-100 text-navy-600 text-xs flex items-center justify-center font-medium">{i + 1}</span>
                      <span className="font-medium text-navy-900">{s.name}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-navy-600">{s.count} bills</span>
                      <span className="ml-3 font-medium text-navy-900">{formatCurrency(s.total)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader><h3 className="font-semibold text-navy-900 flex items-center gap-2"><User className="w-4 h-4 text-teal-600" /> Top Customers</h3></CardHeader>
        <CardBody>
          {customerStats.length === 0 ? <p className="text-sm text-navy-400 text-center py-4">No data</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-navy-400 border-b border-navy-100">
                    <th className="pb-2 font-medium">Customer</th>
                    <th className="pb-2 font-medium text-right">Bills</th>
                    <th className="pb-2 font-medium text-right">Total Spent</th>
                  </tr>
                </thead>
                <tbody>
                  {customerStats.map((c, i) => (
                    <tr key={i} className="border-b border-navy-50 last:border-0">
                      <td className="py-3 font-medium text-navy-900">{c.name}</td>
                      <td className="py-3 text-right text-navy-600">{c.count}</td>
                      <td className="py-3 text-right font-medium text-navy-900">{formatCurrency(c.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
