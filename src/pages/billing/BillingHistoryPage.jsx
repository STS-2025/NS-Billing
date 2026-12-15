import { useState, useEffect, useCallback } from 'react'
import { useLocation, Link } from 'react-router-dom'
import { Receipt, Download, Share2, Search, Eye, IndianRupee, Printer, FileText, Camera, FileCheck2, DollarSign, Wallet, Clock, CheckCircle2, QrCode, AlertTriangle, Award, Loader2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { useCompany } from '../../context/CompanyContext'
import { getInvoices, getInvoiceWithItems } from '../../services/billingService'
import { getCustomers } from '../../services/customerService'
import { PayLaterSettlementModal } from '../../components/billing/PayLaterSettlementModal'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Badge } from '../../components/common/Badge'
import { Modal } from '../../components/common/Modal'
import { Input } from '../../components/common/Form'
import { EmptyState } from '../../components/common/EmptyState'
import { InlineLoader } from '../../components/common/Spinner'
import { useToast } from '../../components/common/Toast'
import { formatCurrency, formatDateTime, getPaymentMethodLabel, getPaymentStatusLabel } from '../../utils/format'
import {
  downloadInvoicePDF,
  downloadThermalInvoiceImage,
  printThermalInvoice,
  printNormalInvoice,
  shareInvoicePDF,
  detectInvoiceEntity,
  INVOICE_ENTITIES
} from '../../utils/invoicePDF'
import nsLogoDefault from '../../assets/ns-logo.png'

export function BillingHistoryPage() {
  const { companyId, profile } = useAuth()
  const { company } = useCompany()
  const { t, lang } = useLanguage()
  const location = useLocation()
  const toast = useToast()
  const [bills, setBills] = useState([])
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [viewing, setViewing] = useState(null)
  const [viewTab, setViewTab] = useState('thermal')
  const [autoViewId, setAutoViewId] = useState(null)
  const [actionLoading, setActionLoading] = useState(null)
  const [previewProof, setPreviewProof] = useState(null)

  // Pay Later Settlement State
  const [showSettlementModal, setShowSettlementModal] = useState(false)
  const [settlementInitialCustomer, setSettlementInitialCustomer] = useState(null)
  const [settlementInitialBill, setSettlementInitialBill] = useState(null)

  useEffect(() => {
    async function loadCust() {
      try {
        const c = await getCustomers(companyId || null, '', '')
        setCustomers(c || [])
      } catch (e) {}
    }
    loadCust()
  }, [companyId])

  const load = useCallback(async () => {
    if (!profile?.id && !profile?.full_name) return
    try {
      const data = await getInvoices({
        salespersonId: profile?.id,
        salespersonName: profile?.full_name,
        search
      })
      setBills(data || [])
      // Auto-open invoice if navigated from NewBillPage
      if (location.state?.newInvoiceId) {
        setAutoViewId(location.state.newInvoiceId)
        window.history.replaceState({}, document.title)
      }
    } catch (err) {
      toast.error(lang === 'ta' ? 'பில் வரலாற்றை ஏற்றுவதில் பிழை' : 'Failed to load billing history')
    } finally {
      setLoading(false)
    }
  }, [profile?.id, profile?.full_name, search, location.state?.newInvoiceId, lang, toast])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const handleSettled = () => {
      load()
    }
    window.addEventListener('ns_paylater_settled', handleSettled)
    window.addEventListener('ns_local_invoice_created', handleSettled)
    return () => {
      window.removeEventListener('ns_paylater_settled', handleSettled)
      window.removeEventListener('ns_local_invoice_created', handleSettled)
    }
  }, [load])

  const openSettlementForBill = (bill) => {
    setSettlementInitialCustomer(null)
    setSettlementInitialBill(bill)
    setShowSettlementModal(true)
  }

  const openSettlementGeneral = () => {
    setSettlementInitialBill(null)
    setSettlementInitialCustomer(null)
    setShowSettlementModal(true)
  }

  // Auto-view newly created invoice
  useEffect(() => {
    if (autoViewId && bills.length > 0) {
      const bill = bills.find((b) => b.id === autoViewId)
      if (bill) {
        handleView(bill)
        setAutoViewId(null)
      }
    }
  }, [autoViewId, bills])

  const handleView = async (bill) => {
    try {
      const full = await getInvoiceWithItems(bill.id)
      setViewing(full)
    } catch (err) {
      toast.error(lang === 'ta' ? 'பில்லை ஏற்ற முடியவில்லை' : 'Failed to load bill')
    }
  }

  const handleDownload = () => {
    if (viewing) {
      if (viewTab === 'a4') {
        downloadInvoicePDF(viewing, company, viewing.salesperson_name)
      } else {
        downloadThermalInvoiceImage(viewing, company, viewing.salesperson_name)
      }
    }
  }

  const handleShare = async () => {
    if (viewing) {
      const shared = await shareInvoicePDF(viewing, company, viewing.salesperson_name)
      if (!shared) {
        toast.info(lang === 'ta' ? 'படம் பதிவிறக்கப்பட்டது' : 'Invoice image downloaded')
      }
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">{t('nav_my_bills')}</h2>
          <p className="text-sm text-navy-400 mt-1">{t('my_history_sub')}</p>
        </div>
        <Button
          onClick={openSettlementGeneral}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 shadow-sm text-xs py-2 px-3.5 self-start sm:self-auto"
        >
          <Wallet className="w-4 h-4 text-emerald-200" />
          <span>{lang === 'ta' ? 'கடன் (Credit) நிலுவை வசூல்' : 'Credit Settlement'}</span>
        </Button>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-navy-300" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={lang === 'ta' ? 'பில் எண் அல்லது வாடிக்கையாளர் பெயர் தேடுக...' : 'Search by invoice number or customer...'}
          className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-navy-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3B82] focus:border-[#0B3B82]"
        />
      </div>

      {loading ? (
        <InlineLoader message={lang === 'ta' ? 'பில்கள் ஏற்றப்படுகின்றன...' : 'Loading your bills...'} />
      ) : bills.length === 0 ? (
        <Card>
          <EmptyState
            icon={Receipt}
            title={lang === 'ta' ? 'பில்கள் எதுவும் இல்லை' : 'No bills yet'}
            message={lang === 'ta' ? 'புதிய பில்களை உருவாக்கத் தொடங்குங்கள்.' : 'Start creating bills to see them here.'}
            action={<Link to="/billing/new"><Button>{t('nav_new_bill')}</Button></Link>}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {bills.map((b) => (
            <Card key={b.id} className="p-4 hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-red-50 text-[#D31018] flex items-center justify-center flex-shrink-0">
                    <Receipt className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-[#D31018]">{b.invoice_number}</p>
                      {(() => {
                        const entKey = detectInvoiceEntity(b)
                        if (entKey === 'pasta') {
                          return (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                              M.Ramachandran &amp; Bror
                            </span>
                          )
                        }
                        if (entKey === 'vermicelli') {
                          return (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-900 border border-purple-300">
                              R.Padmavathi &amp; Co
                            </span>
                          )
                        }
                        return (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-[#0B3B82] border border-blue-200">
                            N.S. Muthiah &amp; Sons
                          </span>
                        )
                      })()}
                      {b.branch_name && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-navy-100 text-navy-800 font-medium">
                          {b.branch_name}
                        </span>
                      )}
                      <Badge variant={b.status === 'cancelled' ? 'error' : 'success'}>{b.status}</Badge>
                    </div>
                    <p className="text-sm text-navy-500 truncate">{b.customer_name} - {formatDateTime(b.created_at)}</p>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="font-bold text-navy-900">{formatCurrency(b.grand_total)}</p>
                  {b.payment_method === 'cheque' ? (
                    <div className="flex flex-col items-end">
                      <span className="text-[10px] font-black uppercase text-amber-800 flex items-center gap-1">
                        <FileCheck2 className="w-3 h-3 text-amber-800" />
                        <span>CHEQUE {b.cheque_number ? `#${b.cheque_number}` : ''}</span>
                      </span>
                      {b.payment_proof_url && (
                        <span className="text-[9px] text-amber-700 font-bold flex items-center gap-0.5">
                          <Camera className="w-2.5 h-2.5" /> Photo
                        </span>
                      )}
                    </div>
                  ) : b.payment_method === 'upi' ? (
                    <div className="flex flex-col items-end">
                      <span className="text-xs text-[#0B3B82] font-bold flex items-center gap-1">
                        <QrCode className="w-3.5 h-3.5" />
                        <span>UPI / QR</span>
                      </span>
                      {b.payment_proof_url && (
                        <span className="text-[9px] text-blue-700 font-bold flex items-center gap-0.5">
                          <Camera className="w-2.5 h-2.5" /> Proof
                        </span>
                      )}
                    </div>
                  ) : (b.payment_method === 'pay_later' || b.payment_method === 'credit') ? (
                    <div className="flex flex-col items-end">
                      {b.due_amount === 0 ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>{lang === 'ta' ? 'அடைக்கப்பட்டது' : 'CLOSED'}</span>
                        </span>
                      ) : b.paid_amount > 0 ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 text-amber-700" />
                          <span>{lang === 'ta' ? `நிலுவை: ₹${b.due_amount}` : `BAL: ₹${b.due_amount}`}</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-red-100 text-red-900 border border-red-300 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-red-700" />
                          <span>{lang === 'ta' ? `நிலுவை: ₹${b.due_amount || b.grand_total}` : `DUE: ₹${b.due_amount || b.grand_total}`}</span>
                        </span>
                      )}
                      <span className="text-[9px] text-gray-500 font-bold mt-0.5">
                        {b.due_amount === 0 ? (lang === 'ta' ? 'Credit (அடைக்கப்பட்டது)' : 'Credit (Settled)') : (b.paid_amount > 0 ? `Paid: ₹${b.paid_amount}` : (lang === 'ta' ? 'கடன் (Credit)' : 'Credit'))}
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs text-navy-400">{getPaymentMethodLabel(b.payment_method)}</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 ml-3">
                  {(b.payment_method === 'pay_later' || b.payment_method === 'credit') && (b.due_amount > 0 || (b.due_amount === undefined && b.payment_status !== 'paid')) && (
                    <button
                      type="button"
                      onClick={() => openSettlementForBill(b)}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                      title={lang === 'ta' ? 'இந்த பில் நிலுவையை வசூலிக்க' : 'Settle this bill due'}
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>{lang === 'ta' ? 'வசூல்' : 'Pay'}</span>
                    </button>
                  )}
                  <button
                    disabled={!!actionLoading}
                    onClick={async () => {
                      if (actionLoading) return
                      setActionLoading(`row_print_${b.id}`)
                      try {
                        const full = await getInvoiceWithItems(b.id)
                        await printThermalInvoice(full || b, profile?.company, b.salesperson_name)
                      } catch (e) {
                        await printThermalInvoice(b, profile?.company, b.salesperson_name)
                      } finally {
                        setTimeout(() => setActionLoading(null), 1000)
                      }
                    }}
                    className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-[#D31018] border border-red-200 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    title={lang === 'ta' ? 'தெர்மல் பிரிண்ட்' : 'Instant Thermal Print'}
                  >
                    {actionLoading === `row_print_${b.id}` ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Printer className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    onClick={() => handleView(b)}
                    className="p-2 rounded-xl hover:bg-navy-100 text-navy-500 transition-colors cursor-pointer"
                    title={lang === 'ta' ? 'பில் விவரம்' : 'View Bill Details'}
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Invoice View Modal */}
      <Modal isOpen={!!viewing} onClose={() => setViewing(null)} title={`${t('col_invoice_no')} ${viewing?.invoice_number || ''}`} size="lg">
        {viewing && (
          <div className="space-y-4">
            {/* View Tab Switcher */}
            <div className="flex border-b border-gray-200 gap-2">
              <button
                type="button"
                onClick={() => setViewTab('thermal')}
                className={`px-4 py-2 font-bold text-xs rounded-t-xl transition-colors cursor-pointer flex items-center gap-1.5 ${
                  viewTab === 'thermal'
                    ? 'bg-[#D31018] text-white shadow-xs'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{lang === 'ta' ? 'ரசீது படம் (Thermal 80mm)' : 'Thermal Slip (80mm)'}</span>
              </button>
              
            </div>

            {viewTab === 'thermal' ? (
              /* Realistic Thermal Slip Preview */
              <div className="bg-gray-100 p-4 rounded-2xl flex flex-col items-center">
                <div className="w-full max-w-sm bg-white p-5 rounded-2xl border border-gray-300 shadow-md font-sans text-xs text-gray-900 space-y-3">
                  {/* Dynamic Brand Header based on Entity */}
                  {(() => {
                    const entKey = detectInvoiceEntity(viewing)
                    const ent = INVOICE_ENTITIES[entKey] || INVOICE_ENTITIES.ns
                    const isNs = entKey === 'ns'
                    return (
                      <div className="text-center">
                        {isNs && (
                          <img
                            src={company?.logo_url || nsLogoDefault}
                            alt="NS Logo"
                            className="h-11 mx-auto mb-1.5 object-contain"
                          />
                        )}
                        <div className="font-black text-sm text-black uppercase tracking-wide">
                          {ent.name}
                        </div>
                        {isNs && (
                          <>
                            <div className="font-bold text-xs text-gray-900 tracking-wider uppercase">
                              {ent.brandName || 'NS ASAFOETIDA'}
                            </div>
                            <div className="text-[10px] font-semibold text-gray-600 mt-0.5 flex items-center justify-center gap-1">
                              <Award className="w-3 h-3 text-amber-500" />
                              <span>{ent.heritageText || '72 Years of Tradition'}</span>
                            </div>
                          </>
                        )}
                        <div className="text-[10px] text-gray-600 leading-tight mt-0.5">{ent.address}</div>
                        <div className="text-[10px] text-gray-600">
                          {isNs && viewing.branch_name ? <b>Branch: {viewing.branch_name} | </b> : ''}Ph: {ent.phone}
                        </div>
                        <div className="text-[10px] font-bold text-gray-800">GSTIN: {ent.gstin}</div>
                      </div>
                    )
                  })()}

                  <div className="border-t border-dashed border-gray-400"></div>

                  <div className="text-[11px] space-y-1 leading-snug">
                    <div className="flex justify-between">
                      <span><b>BILL NO:</b> <span className="font-black text-black">{viewing.invoice_number}</span></span>
                      <span><b>PAY:</b> <span className="font-bold uppercase text-black">{viewing.payment_method || 'CASH'}</span></span>
                    </div>
                    <div className="flex justify-between text-gray-700">
                      <span><b>Date:</b> {formatDateTime(viewing.created_at)}</span>
                      <span><b>Staff:</b> {viewing.salesperson_name || 'Counter'}</span>
                    </div>
                    <div className="flex justify-between text-gray-800">
                      <span><b>Cust:</b> {viewing.customer_name || 'Walk-in Customer'}</span>
                      {viewing.customer_phone && <span><b>Ph:</b> {viewing.customer_phone}</span>}
                    </div>
                  </div>

                  {/* Line ABOVE Table Header */}
                  <div className="border-t border-black"></div>

                  {/* Table Header */}
                  <div className="flex font-black text-[11px] text-black py-0.5">
                    <div className="flex-1 text-left">ITEM DESCRIPTION</div>
                    <div className="w-11 text-center">QTY</div>
                    <div className="w-14 text-right">RATE</div>
                    <div className="w-16 text-right">TOTAL</div>
                  </div>

                  {/* Line BELOW Table Header (ABOVE Items) */}
                  <div className="border-t border-black"></div>

                  {/* Items List */}
                  <div className="space-y-1 text-[11px]">
                    {(viewing.items || []).map((it, idx) => (
                      <div key={idx} className="pb-1 border-b border-gray-100 last:border-b-0">
                        <div className="flex items-baseline">
                          <div className="flex-1 font-bold text-gray-900 pr-1.5">{it.product_name}</div>
                          <div className="w-11 text-center font-semibold text-gray-800">{it.quantity}</div>
                          <div className="w-14 text-right text-gray-600">{formatCurrency(it.unit_price)}</div>
                          <div className="w-16 text-right font-black text-gray-900">{formatCurrency(it.line_total || it.total)}</div>
                        </div>
                        {it.hsn_code && (
                          <div className="text-[10px] text-gray-500 mt-0.5">HSN: {it.hsn_code} ({it.gst_percentage != null && !isNaN(it.gst_percentage) ? it.gst_percentage : 0}%)</div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Line BELOW Items */}
                  <div className="border-t border-black"></div>

                  {/* Calculations */}
                  <div className="border-t border-dashed border-gray-400 pt-2 space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span>Subtotal:</span>
                      <span className="font-semibold">{formatCurrency(viewing.subtotal)}</span>
                    </div>
                    {Number(viewing.discount_amount) > 0 && (
                      <div className="flex justify-between text-red-600 font-bold">
                        <span>Discount:</span>
                        <span>-{formatCurrency(viewing.discount_amount)}</span>
                      </div>
                    )}
                    {Number(viewing.gst_amount) > 0 && (
                      <>
                        <div className="flex justify-between text-gray-600 text-[10px]">
                          <span>CGST (Central Tax 2.5%):</span>
                          <span>{formatCurrency(Number(viewing.gst_amount) / 2)}</span>
                        </div>
                        <div className="flex justify-between text-gray-600 text-[10px]">
                          <span>SGST (State Tax 2.5%):</span>
                          <span>{formatCurrency(Number(viewing.gst_amount) / 2)}</span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Net Payable Highlight Box */}
                  <div className="border-y-2 border-black py-2 my-2 flex justify-between items-center font-black text-black">
                    <span className="text-xs uppercase tracking-wide">NET PAYABLE:</span>
                    <span className="text-base">{formatCurrency(viewing.grand_total, 0)}</span>
                  </div>

                  <div className="flex justify-between text-[10px] text-gray-600">
                    <span>Payment Mode: <b>{(viewing.payment_method || 'CASH').toUpperCase()}</b></span>
                    <span>Items: <b>{(viewing.items || []).length}</b></span>
                  </div>

                  <div className="border-t border-dashed border-gray-400 pt-2 text-center text-[10px] text-gray-600 space-y-0.5">
                    <div className="font-bold text-gray-900">*** THANK YOU! VISIT AGAIN ***</div>
                    <div>Goods once sold cannot be returned</div>
                    <div>www.nsasafoetida.com</div>
                  </div>
                </div>
              </div>
            ) : (
              /* Detailed Table View */
              <>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div><span className="text-navy-400">{t('customer')}:</span> <span className="font-medium text-navy-900">{viewing.customer_name}</span></div>
                  <div><span className="text-navy-400">{t('col_date')}:</span> <span className="font-medium text-navy-900">{formatDateTime(viewing.created_at)}</span></div>
                  <div><span className="text-navy-400">{t('col_payment')}:</span> <span className="font-medium text-navy-900">{getPaymentMethodLabel(viewing.payment_method)}</span></div>
                  <div><span className="text-navy-400">{t('col_status')}:</span> <span className="font-medium text-navy-900">{getPaymentStatusLabel(viewing.payment_status)}</span></div>
                </div>

                <div className="border border-navy-100 rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-navy-50">
                      <tr>
                        <th className="px-4 py-2 text-left font-medium text-navy-600">{t('col_prod_name')}</th>
                        <th className="px-4 py-2 text-right font-medium text-navy-600">{t('qty')}</th>
                        <th className="px-4 py-2 text-right font-medium text-navy-600">{t('price')}</th>
                        <th className="px-4 py-2 text-right font-medium text-navy-600">{t('total')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(viewing.items || []).map((item) => (
                        <tr key={item.id} className="border-t border-navy-50">
                          <td className="px-4 py-2 text-navy-900">{item.product_name}</td>
                          <td className="px-4 py-2 text-right text-navy-600">{item.quantity}</td>
                          <td className="px-4 py-2 text-right text-navy-600">{formatCurrency(item.unit_price)}</td>
                          <td className="px-4 py-2 text-right font-medium text-navy-900">{formatCurrency(item.line_total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end">
                  <div className="w-64 space-y-1 text-sm">
                    <div className="flex justify-between"><span className="text-navy-400">{t('subtotal')}</span><span className="font-medium">{formatCurrency(viewing.subtotal)}</span></div>
                    {Number(viewing.discount_amount) > 0 && <div className="flex justify-between"><span className="text-navy-400">{t('discount')}</span><span className="font-medium">-{formatCurrency(viewing.discount_amount)}</span></div>}
                    {Number(viewing.gst_amount) > 0 && <div className="flex justify-between"><span className="text-navy-400">{t('gst')}</span><span className="font-medium">{formatCurrency(viewing.gst_amount)}</span></div>}
                    <div className="flex justify-between pt-2 border-t border-navy-100 text-base"><span className="font-bold text-navy-900">{t('grand_total')}</span><span className="font-bold text-emerald-700">{formatCurrency(viewing.grand_total)}</span></div>
                  </div>
                </div>
              </>
            )}

            {/* Pay Later Settlement Information & Settle Action */}
            {(viewing.payment_method === 'pay_later' || viewing.payment_method === 'credit') && (
              <div className="p-3.5 bg-amber-50/90 rounded-2xl border-2 border-amber-300 text-xs space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-amber-200">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-800" />
                    <span className="font-black text-amber-950">
                      {lang === 'ta' ? 'கடன் (Credit) நிலுவை & வசூல் விபரம்' : 'Credit Settlement Details'}
                    </span>
                  </div>
                  <div>
                    {viewing.due_amount === 0 ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{lang === 'ta' ? 'முழுமையாக அடைக்கப்பட்டது' : 'FULLY SETTLED'}</span>
                      </span>
                    ) : viewing.paid_amount > 0 ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                        <span>{lang === 'ta' ? `பகுதி அடைக்கப்பட்டது (மீதி: ₹${viewing.due_amount})` : `PARTIAL (Bal: ₹${viewing.due_amount})`}</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-red-100 text-red-900 border border-red-300 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-red-700" />
                        <span>{lang === 'ta' ? `நிலுவையில் உள்ளது (₹${viewing.due_amount || viewing.grand_total})` : `UNPAID (₹${viewing.due_amount || viewing.grand_total})`}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-white p-2.5 rounded-xl border border-amber-200 text-center font-bold">
                  <div>
                    <span className="text-[10px] uppercase text-gray-400 block">{lang === 'ta' ? 'மொத்த பில்' : 'Bill Total'}</span>
                    <span className="text-sm font-black text-gray-900">{formatCurrency(viewing.grand_total)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-gray-400 block">{lang === 'ta' ? 'செலுத்தியது' : 'Paid So Far'}</span>
                    <span className="text-sm font-black text-emerald-700">{formatCurrency(viewing.paid_amount || 0)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-gray-400 block">{lang === 'ta' ? 'மீதி நிலுவை' : 'Remaining Due'}</span>
                    <span className="text-sm font-black text-red-700">
                      {formatCurrency(viewing.due_amount !== undefined ? viewing.due_amount : (viewing.grand_total - (viewing.paid_amount || 0)))}
                    </span>
                  </div>
                </div>

                {/* Settle button if balance due > 0 */}
                {(viewing.due_amount > 0 || (viewing.due_amount === undefined && viewing.payment_status !== 'paid')) && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewing
                        setViewing(null)
                        openSettlementForBill(target)
                      }}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer transition-all"
                    >
                      <DollarSign className="w-4 h-4 text-emerald-200" />
                      <span>{lang === 'ta' ? 'இந்த பில் நிலுவையை வசூலிக்க (Settle Due)' : 'Settle This Bill Due'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Cheque Information Box */}
            {(viewing.payment_method === 'cheque' || viewing.cheque_number) && (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs space-y-2">
                <div className="flex items-center justify-between pb-1.5 border-b border-amber-200">
                  <span className="font-black text-amber-950 flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-amber-800" />
                    {lang === 'ta' ? 'காசோலை விபரங்கள் (Cheque Info)' : 'Cheque Details'}
                  </span>
                  {viewing.cheque_number && (
                    <span className="font-mono font-black text-amber-900 bg-white px-2 py-0.5 rounded-lg border border-amber-200 text-[11px]">
                      #{viewing.cheque_number}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-gray-500 block">{lang === 'ta' ? 'வங்கி பெயர்:' : 'Bank:'}</span>
                    <span className="font-bold text-gray-900">{viewing.cheque_bank || '—'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">{lang === 'ta' ? 'காசோலை தேதி:' : 'Date:'}</span>
                    <span className="font-bold text-gray-900">{viewing.cheque_date || '—'}</span>
                  </div>
                </div>
                {viewing.payment_proof_url && (
                  <div className="pt-2 border-t border-amber-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-amber-700" />
                      <span className="font-bold text-amber-900">
                        {lang === 'ta' ? 'காசோலை புகைப்படம் இணைக்கப்பட்டுள்ளது' : 'Cheque Photo Attached'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewProof(viewing.payment_proof_url)}
                      className="px-3 py-1 bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{lang === 'ta' ? 'படம் பார்க்க' : 'View Cheque Photo'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* UPI Payment Proof Preview Box */}
            {viewing.payment_method === 'upi' && viewing.payment_proof_url && (
              <div className="p-3 bg-blue-50 rounded-xl border border-blue-200 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-blue-100 rounded-lg text-[#0B3B82]">
                    <Camera className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-bold text-[#0B3B82] block">
                      {lang === 'ta' ? 'வாடிக்கையாளர் UPI செலுத்திய ரசீது (Proof)' : 'Customer UPI Payment Proof'}
                    </span>
                    <span className="text-[10px] text-blue-700">
                      {lang === 'ta' ? 'புகைப்படம் சரிபார்க்கப்பட்டது' : 'Verified customer payment confirmation screenshot'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewProof(viewing.payment_proof_url)}
                  className="px-3 py-1.5 bg-white border border-blue-300 text-[#0B3B82] hover:bg-blue-100 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{lang === 'ta' ? 'படம் பார்க்க' : 'View Proof'}</span>
                </button>
              </div>
            )}

            {/* Action Buttons Bar: Responsive wrap on Mobile, Single Line on Desktop */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                disabled={!!actionLoading}
                onClick={async () => {
                  if (actionLoading) return
                  setActionLoading('download')
                  try {
                    if (viewTab === 'a4') {
                      await downloadInvoicePDF(viewing, company, viewing.salesperson_name)
                    } else {
                      await downloadThermalInvoiceImage(viewing, company, viewing.salesperson_name)
                    }
                  } finally {
                    setTimeout(() => setActionLoading(null), 600)
                  }
                }}
                className="flex-1 min-w-[135px] py-2.5 px-3 bg-[#D31018] hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer text-center disabled:opacity-50 disabled:cursor-not-allowed"
                title={viewTab === 'a4' ? (lang === 'ta' ? 'Invoice PDF பதிவிறக்கு' : 'Download Invoice (PDF)') : (lang === 'ta' ? 'Thermal படம் பதிவிறக்கு (PNG)' : 'Download Receipt Image (PNG)')}
              >
                {actionLoading === 'download' ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {actionLoading === 'download'
                    ? (lang === 'ta' ? 'பதிவிறக்குகிறது...' : 'Downloading...')
                    : (viewTab === 'a4'
                        ? (lang === 'ta' ? 'Invoice பதிவிறக்கு (PDF)' : 'Download Invoice (PDF)')
                        : (lang === 'ta' ? 'Thermal படம் (PNG)' : 'Download Receipt (PNG)'))}
                </span>
              </button>

              <button
                type="button"
                disabled={!!actionLoading}
                onClick={async () => {
                  if (actionLoading) return
                  setActionLoading('print')
                  try {
                    await printThermalInvoice(viewing, company, viewing.salesperson_name)
                  } finally {
                    setTimeout(() => setActionLoading(null), 1000)
                  }
                }}
                className="flex-1 min-w-[135px] py-2.5 px-3 bg-gray-800 hover:bg-black text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer text-center disabled:opacity-50 disabled:cursor-not-allowed"
                title="Print on 80mm POS Thermal Printer"
              >
                {actionLoading === 'print' ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Printer className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {actionLoading === 'print'
                    ? (lang === 'ta' ? 'அச்சிடப்படுகிறது...' : 'Printing...')
                    : (lang === 'ta' ? 'Thermal Print' : 'Thermal Print (80mm)')}
                </span>
              </button>

              <Button
                variant="outline"
                onClick={() => setViewing(null)}
                className="px-4 py-2.5 text-xs font-bold border-gray-300 text-gray-700 hover:bg-gray-100"
              >
                {lang === 'ta' ? 'மூடு' : 'Close'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Payment Proof Image Preview Modal */}
      {previewProof && (
        <Modal
          isOpen={true}
          onClose={() => setPreviewProof(null)}
          title={lang === 'ta' ? 'ரசீது / காசோலை படம்' : 'Payment Proof Full View'}
          size="md"
        >
          <div className="space-y-3 text-center">
            <div className="max-h-[70vh] overflow-auto rounded-2xl border border-gray-200 bg-black/5 p-1 flex items-center justify-center">
              <img
                src={previewProof}
                alt="Payment Proof Full View"
                className="max-h-[65vh] w-auto max-w-full object-contain rounded-xl shadow-md"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setPreviewProof(null)}
              >
                {lang === 'ta' ? 'மூடுக' : 'Close'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Pay Later Customer Dues Settlement Modal */}
      <PayLaterSettlementModal
        isOpen={showSettlementModal}
        onClose={() => {
          setShowSettlementModal(false)
          setSettlementInitialCustomer(null)
          setSettlementInitialBill(null)
        }}
        customers={customers}
        invoices={bills}
        initialCustomer={settlementInitialCustomer}
        initialBill={settlementInitialBill}
        salespersonName={profile?.full_name || profile?.email || 'Staff'}
        lang={lang}
        onSettled={() => {
          load()
        }}
        toast={toast}
      />
    </div>
  )
}
