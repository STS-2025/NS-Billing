import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas'
import nsLogoDefault from '../assets/ns-logo.png'
import { amountInWordsIndian } from './format'
import { getBranchSettings } from '../services/branchService'

// Format amount helper
function formatAmount(num, decimals = 2) {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(num) || 0)
}

function formatInvoiceDate(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  const day = String(d.getDate()).padStart(2, '0')
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const month = months[d.getMonth()]
  const yr = String(d.getFullYear()).slice(-2)
  return `${day}-${month}-${yr}`
}

export function formatPrintDateTime(dateObj = new Date()) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj)
  const day = String(d.getDate()).padStart(2, '0')
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const month = months[d.getMonth()]
  const yr = String(d.getFullYear()).slice(-2)
  const hrs = String(d.getHours()).padStart(2, '0')
  const mins = String(d.getMinutes()).padStart(2, '0')
  return `${day}-${month}-${yr} at ${hrs}:${mins}`
}

export function resolveCompany(company) {
  let res = null
  if (company && (company.name || company.brand_name || company.gst_number)) {
    res = { ...company }
  } else {
    try {
      const raw = localStorage.getItem('ns_company_settings')
      if (raw) res = JSON.parse(raw)
    } catch (e) {}
  }
  if (!res) {
    res = {
      name: 'N.S. Muthiah & Sons',
      brand_name: 'NS Asafoetida',
      heritage_text: '72 Years of Tradition',
      address: '43-43A, Chitrakara Street, Madurai-625001, Tamil Nadu',
      phone: '+91 (452) 2323966',
      email: 'info@nsasafoetida.com',
      gst_number: '33AABCN1234F1Z5',
      logo_url: nsLogoDefault,
      invoice_prefix: 'NS',
    }
  }
  if (!res.logo_url) {
    res.logo_url = nsLogoDefault
  }
  return res
}

// ============================================================================
// 1. NORMAL PRINTING BILL (A4 Tax Invoice PDF)
// ============================================================================

export function generateInvoicePDF(invoice, company, salespersonName) {
  const comp = resolveCompany(company)
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageWidth = 210
  const pageHeight = 297
  const margin = 15
  const contentWidth = pageWidth - margin * 2

  // Header background: NS Box Royal Blue
  doc.setFillColor(11, 59, 130)
  doc.rect(0, 0, pageWidth, 35, 'F')

  // Red accent line
  doc.setFillColor(211, 16, 24)
  doc.rect(0, 35, pageWidth, 2.5, 'F')

  // Company name
  const detectedKey = detectInvoiceEntity(invoice)
  const entity = INVOICE_ENTITIES[detectedKey] || INVOICE_ENTITIES.ns
  const sellerName = entity.name || comp?.name || 'N.S. Muthiah & Sons'
  const sellerAddress = entity.address || comp?.address || '217, Eye Hospital Lane, Vilankuruji Road, Saravanampatti, Coimbatore - 641035'
  const sellerPhone = entity.phone || comp?.phone || '+91 94431 23966'
  const sellerGstin = entity.gstin || comp?.gst_number || '33AABCN1234F1Z5'
  const displayInvoiceNo = formatInvoiceNumberForEntity(invoice.invoice_number, detectedKey)

  doc.setTextColor(255, 255, 255)
  doc.setFontSize(15)
  doc.setFont('helvetica', 'bold')
  doc.text(sellerName, margin, 13)

  // Heritage line
  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(255, 230, 140)
  const heritage = entity.heritageText || (detectedKey === 'ns' ? '★ 72 Years of Tradition ★' : '')
  const addr = sellerAddress
  doc.text(heritage ? `${heritage} | ${addr}` : addr, margin, 18)

  // Company details & Branch
  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(255, 255, 255)
  const branchStr = (detectedKey === 'ns' && invoice?.branch_name) ? `Branch: ${invoice.branch_name} | ` : ''
  const phoneStr = `Phone: ${sellerPhone}`
  doc.text(`${branchStr}${phoneStr}`, margin, 24)
  doc.text(`GSTIN: ${sellerGstin}`, margin, 29)

  // Invoice title (right side)
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(20)
  doc.setFont('helvetica', 'bold')
  doc.text('TAX INVOICE', pageWidth - margin, 14, { align: 'right' })

  doc.setFontSize(10)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(255, 209, 0)
  doc.text(displayInvoiceNo, pageWidth - margin, 22, { align: 'right' })

  doc.setTextColor(240, 240, 240)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text(new Date(invoice.created_at).toLocaleString('en-IN'), pageWidth - margin, 28, { align: 'right' })

  // Customer & salesperson info box
  let yPos = 45
  doc.setDrawColor(220, 225, 230)
  doc.setLineWidth(0.3)
  doc.roundedRect(margin, yPos, contentWidth, 30, 2, 2, 'S')

  doc.setFontSize(9)
  doc.setTextColor(120, 130, 140)
  doc.setFont('helvetica', 'bold')
  doc.text('BILL TO (CUSTOMER)', margin + 5, yPos + 6)
  doc.text('SALESPERSON / COUNTER', pageWidth / 2 + 5, yPos + 6)

  doc.setFontSize(11)
  doc.setTextColor(26, 43, 66)
  doc.setFont('helvetica', 'bold')
  doc.text(invoice.customer_name || 'Walk-in Customer', margin + 5, yPos + 12)
  doc.text(salespersonName || invoice.salesperson_name || 'Sales Staff', pageWidth / 2 + 5, yPos + 12)

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(80, 90, 100)
  if (invoice.customer_phone) doc.text(`Phone: ${invoice.customer_phone}`, margin + 5, yPos + 18)
  if (invoice.customer_address) doc.text(invoice.customer_address, margin + 5, yPos + 23, { maxWidth: pageWidth / 2 - margin - 10 })
  if (invoice.customer_gstin) doc.text(`GSTIN: ${invoice.customer_gstin}`, margin + 5, yPos + 28)

  // Table header
  yPos = 85
  doc.setFillColor(240, 244, 248)
  doc.rect(margin, yPos, contentWidth, 8, 'F')

  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(60, 70, 80)

  const colX = {
    name: margin + 3,
    qty: margin + contentWidth - 70,
    price: margin + contentWidth - 50,
    disc: margin + contentWidth - 32,
    gst: margin + contentWidth - 20,
    total: margin + contentWidth - 3,
  }

  doc.text('PRODUCT / DESCRIPTION', colX.name, yPos + 5.5)
  doc.text('QTY', colX.qty, yPos + 5.5, { align: 'right' })
  doc.text('PRICE', colX.price, yPos + 5.5, { align: 'right' })
  doc.text('DISC', colX.disc, yPos + 5.5, { align: 'right' })
  doc.text('GST', colX.gst, yPos + 5.5, { align: 'right' })
  doc.text('TOTAL (₹)', colX.total, yPos + 5.5, { align: 'right' })

  yPos += 8
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(50, 60, 70)

  // Line items
  let altRow = false
  for (const item of (invoice.items || [])) {
    if (yPos > 240) {
      doc.addPage()
      yPos = margin
    }

    if (altRow) {
      doc.setFillColor(248, 250, 252)
      doc.rect(margin, yPos, contentWidth, 7, 'F')
    }
    altRow = !altRow

    doc.setFontSize(9)
    doc.text(item.product_name || 'Product', colX.name, yPos + 5)
    doc.text(String(item.quantity), colX.qty, yPos + 5, { align: 'right' })
    doc.text(formatAmount(item.unit_price), colX.price, yPos + 5, { align: 'right' })
    doc.text(formatAmount(item.discount_amount), colX.disc, yPos + 5, { align: 'right' })
    doc.text(`${item.gst_percentage || 0}%`, colX.gst, yPos + 5, { align: 'right' })
    doc.text(formatAmount(item.line_total || item.total), colX.total, yPos + 5, { align: 'right' })

    yPos += 7
  }

  // Totals
  yPos += 5
  const totalsX = pageWidth - margin - 75
  const labelX = totalsX
  const valueX = pageWidth - margin - 3

  doc.setDrawColor(220, 225, 230)
  doc.line(margin + contentWidth - 75, yPos, pageWidth - margin, yPos)
  yPos += 6

  doc.setFontSize(9)
  doc.setTextColor(80, 90, 100)
  doc.text('Subtotal', labelX, yPos)
  doc.text(formatAmount(invoice.subtotal), valueX, yPos, { align: 'right' })
  yPos += 5

  if (Number(invoice.discount_amount) > 0) {
    doc.text('Discount', labelX, yPos)
    doc.text(`- ${formatAmount(invoice.discount_amount)}`, valueX, yPos, { align: 'right' })
    yPos += 5
  }

  const gstVal = Number(invoice.gst_amount) || 0
  if (gstVal > 0) {
    const halfGst = gstVal / 2
    doc.text('CGST', labelX, yPos)
    doc.text(formatAmount(halfGst), valueX, yPos, { align: 'right' })
    yPos += 5

    doc.text('SGST', labelX, yPos)
    doc.text(formatAmount(halfGst), valueX, yPos, { align: 'right' })
    yPos += 5
  }

  // Grand total
  yPos += 3
  doc.setFillColor(11, 59, 130)
  doc.roundedRect(totalsX - 5, yPos - 2, 80, 10, 1, 1, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('GRAND TOTAL (₹)', labelX, yPos + 4.5)
  doc.text(formatAmount(Math.round(invoice.grand_total), 0), valueX, yPos + 4.5, { align: 'right' })

  // Payment info
  yPos += 20
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(80, 90, 100)

  let payMethod = (invoice.payment_method || 'CASH').toUpperCase()
  if (payMethod === 'CARD') payMethod = 'NEFT'
  const payStatus = (invoice.payment_status || 'PAID').toUpperCase()

  doc.text(`Payment Method: ${payMethod}`, margin, yPos)
  doc.text(`Payment Status: ${payStatus}`, margin + 60, yPos)

  if (invoice.status === 'cancelled') {
    doc.setTextColor(220, 38, 38)
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.text('CANCELLED', pageWidth / 2, yPos + 8, { align: 'center' })
  }

  // Footer
  doc.setFontSize(8)
  doc.setTextColor(150, 160, 170)
  doc.text('Thank you for choosing NS Asafoetida! Pure and authentic since 1952.', pageWidth / 2, pageHeight - 18, { align: 'center' })
  doc.text('This is a computer-generated tax invoice. Goods once sold cannot be returned.', pageWidth / 2, pageHeight - 14, { align: 'center' })
  doc.text('Powered by Samudhra Tech Solutions (STS)', pageWidth / 2, pageHeight - 10, { align: 'center' })

  return doc
}

// generateInvoicePDF produces the jsPDF doc object

// ============================================================================
// 2. THERMAL PRINTING BILL (80mm POS Receipt PDF)
// ============================================================================

export function generateThermalInvoicePDF(invoice, company, salespersonName) {
  const comp = resolveCompany(company)
  const items = invoice.items || []
  const baseHeight = 150
  const itemsHeight = items.length * 6.5
  const totalHeight = Math.max(175, baseHeight + itemsHeight)

  const doc = new jsPDF({
    unit: 'mm',
    format: [80, totalHeight],
  })

  const width = 80
  const margin = 4
  const cX = width / 2

  // Resolve dynamic billing entity
  const detectedKey = detectInvoiceEntity(invoice)
  const entity = INVOICE_ENTITIES[detectedKey] || INVOICE_ENTITIES.ns
  let compName = (entity.name || comp?.name || 'N.S. MUTHIAH & SONS').toUpperCase()
  compName = compName.replace(/\s*-\s*NS\s+ASAFOETIDA/i, '').replace(/\s*-\s*NS/i, '').trim()
  const brandName = entity.brandName ? entity.brandName.toUpperCase() : ''
  const heritage = entity.heritageText || ''
  const sellerAddress = entity.address || comp?.address || '217, Eye Hospital Lane, Vilankuruji Road, Saravanampatti, Coimbatore - 641035'
  const sellerPhone = entity.phone || comp?.phone || '+91 94431 23966'
  const sellerGstin = entity.gstin || comp?.gst_number || '33AABCN1234F1Z5'
  const displayBillNo = formatInvoiceNumberForEntity(invoice.invoice_number, detectedKey)

  let y = 7

  // Store Header
  doc.setFont('courier', 'bold')
  doc.setFontSize(10.5)
  doc.setTextColor(0, 0, 0)
  doc.text(compName, cX, y, { align: 'center' })
  y += 4

  if (brandName) {
    doc.setFontSize(12)
    doc.text(brandName, cX, y, { align: 'center' })
    y += 4
  }

  if (heritage) {
    doc.setFont('courier', 'normal')
    doc.setFontSize(7.5)
    doc.text(`* ${heritage} *`, cX, y, { align: 'center' })
    y += 3.5
  }

  doc.setFont('courier', 'normal')
  doc.setFontSize(6.8)
  const splitAddr = doc.splitTextToSize(sellerAddress, 72)
  splitAddr.forEach(line => {
    doc.text(line, cX, y, { align: 'center' })
    y += 3.2
  })

  const br = (detectedKey === 'ns' && invoice.branch_name) ? `Branch: ${invoice.branch_name} | ` : ''
  doc.text(`${br}Ph: ${sellerPhone}`, cX, y, { align: 'center' })
  y += 3.2

  doc.text(`GSTIN: ${sellerGstin}`, cX, y, { align: 'center' })
  y += 4

  // Dashed line
  doc.text('----------------------------------------', cX, y, { align: 'center' })
  y += 3.5

  // Bill metadata
  doc.setFontSize(8)
  doc.setFont('courier', 'bold')
  doc.text(`BILL NO: ${displayBillNo}`, margin, y)
  y += 3.5

  doc.setFont('courier', 'normal')
  doc.setFontSize(7.5)
  doc.text(`Date : ${new Date(invoice.created_at).toLocaleString('en-IN')}`, margin, y)
  y += 3.5

  // Sanitize staff name: never show "Ns Admin" or admin roles on receipts
  let staffName = (salespersonName || invoice.salesperson_name || 'Counter').trim()
  if (/admin/i.test(staffName) || /operator/i.test(staffName) || /root/i.test(staffName)) {
    staffName = 'Counter Staff'
  }
  doc.text(`Staff: ${staffName}`, margin, y)
  y += 3.5

  doc.text(`Cust : ${invoice.customer_name || 'Walk-in Customer'}`, margin, y)
  if (invoice.customer_phone) {
    y += 3.5
    doc.text(`Phone: ${invoice.customer_phone}`, margin, y)
  }
  y += 3.5

  // Table header
  doc.text('----------------------------------------', cX, y, { align: 'center' })
  y += 3.5

  doc.setFont('courier', 'bold')
  doc.text('ITEM', margin, y)
  doc.text('QTY', width - 28, y, { align: 'right' })
  doc.text('RATE', width - 15, y, { align: 'right' })
  doc.text('TOTAL', width - margin, y, { align: 'right' })
  y += 3.5

  doc.setFont('courier', 'normal')
  doc.text('----------------------------------------', cX, y, { align: 'center' })
  y += 3.5

  // Items
  for (const it of items) {
    const itemName = it.product_name || 'Item'
    const shortName = itemName.length > 18 ? itemName.substring(0, 18) + '..' : itemName
    doc.text(shortName, margin, y)
    doc.text(String(it.quantity), width - 28, y, { align: 'right' })
    doc.text(formatAmount(it.unit_price), width - 15, y, { align: 'right' })
    doc.text(formatAmount(it.line_total || it.total), width - margin, y, { align: 'right' })
    y += 4.5
  }

  doc.text('----------------------------------------', cX, y, { align: 'center' })
  y += 3.5

  // Subtotal & Calculations
  const rX = width - margin
  const lX = width - 42

  doc.text('Subtotal:', lX, y)
  doc.text(formatAmount(invoice.subtotal), rX, y, { align: 'right' })
  y += 3.5

  if (Number(invoice.discount_amount) > 0) {
    doc.text('Discount:', lX, y)
    doc.text(`-${formatAmount(invoice.discount_amount)}`, rX, y, { align: 'right' })
    y += 3.5
  }

  const gstAmt = Number(invoice.gst_amount) || 0
  if (gstAmt > 0) {
    const half = gstAmt / 2
    doc.text('CGST:', lX, y)
    doc.text(formatAmount(half), rX, y, { align: 'right' })
    y += 3.5

    doc.text('SGST:', lX, y)
    doc.text(formatAmount(half), rX, y, { align: 'right' })
    y += 3.5
  }

  // Grand Total in Bold & Bigger Font
  y += 1
  doc.setFont('courier', 'bold')
  doc.setFontSize(10)
  doc.text('========================================', cX, y, { align: 'center' })
  y += 4

  doc.text('NET AMOUNT:', margin, y)
  doc.text(`Rs. ${formatAmount(Math.round(invoice.grand_total), 0)}`, rX, y, { align: 'right' })
  y += 4

  doc.text('========================================', cX, y, { align: 'center' })
  y += 4

  // Payment
  doc.setFontSize(7.5)
  doc.setFont('courier', 'normal')
  let pMethod = (invoice.payment_method || 'CASH').toUpperCase()
  if (pMethod === 'CARD') pMethod = 'NEFT'
  doc.text(`Payment: ${pMethod} (${invoice.payment_status || 'PAID'})`, margin, y)
  y += 4

  doc.text(`Items: ${items.length} | Qty: ${items.reduce((s, i) => s + (Number(i.quantity) || 1), 0)}`, margin, y)
  y += 4.5

  // Footer
  doc.setFont('courier', 'bold')
  doc.text('*** THANK YOU! VISIT AGAIN ***', cX, y, { align: 'center' })
  y += 3.5

  doc.setFont('courier', 'normal')
  doc.setFontSize(6.5)
  doc.text('Goods once sold cannot be returned', cX, y, { align: 'center' })
  y += 3
  if (detectedKey === 'ns') {
    doc.text('www.nsasafoetida.com', cX, y, { align: 'center' })
  }

  return doc
}

// ============================================================================
// 2. THERMAL RECEIPT HTML BUILDER & IMAGE GENERATOR
// ============================================================================

export function getThermalReceiptBodyHTML(invoice, comp, salespersonName, printMeta = {}) {
  const items = invoice.items || []
  const subtotal = Number(invoice.subtotal) || 0
  const discount = Number(invoice.discount_amount) || 0
  const gst = Number(invoice.gst_amount) || 0
  const grandTotal = Number(invoice.grand_total) || 0
  let payMethod = (invoice.payment_method || 'CASH').toUpperCase()
  if (payMethod === 'CARD') payMethod = 'NEFT'
  if (payMethod === 'PAY_LATER') payMethod = 'CREDIT'

  // Dynamic Entity Resolution: vermicelli, pasta, ns
  const detectedKey = printMeta?.entityType || detectInvoiceEntity(invoice, printMeta)
  const entity = INVOICE_ENTITIES[detectedKey] || INVOICE_ENTITIES.ns

  let compName = (entity.name || comp?.name || 'N.S. MUTHIAH & SONS').toUpperCase()
  compName = compName.replace(/\s*-\s*NS\s+ASAFOETIDA/i, '').replace(/\s*-\s*NS/i, '').replace(/\badmin\b/gi, '').trim()
  const brandName = entity.brandName ? entity.brandName.toUpperCase() : ''
  const heritage = entity.heritageText || ''
  const sellerAddress = entity.address || comp?.address || '217, Eye Hospital Lane, Vilankuruji Road, Saravanampatti, Coimbatore - 641035'
  const sellerPhone = entity.phone || comp?.phone || '+91 94431 23966'
  const sellerGstin = entity.gstin || comp?.gst_number || '33AABCN1234F1Z5'
  const logoSrc = detectedKey === 'ns' ? (comp?.logo_url || nsLogoDefault) : null
  const displayBillNo = printMeta?.invoiceNumber || formatInvoiceNumberForEntity(invoice.invoice_number, detectedKey)

  // Sanitize staff name: never show "Ns Admin" or admin roles on receipts
  let staffDisplay = (salespersonName || invoice.salesperson_name || 'Counter').trim()
  if (/admin/i.test(staffDisplay) || /operator/i.test(staffDisplay) || /root/i.test(staffDisplay)) {
    staffDisplay = 'Counter Staff'
  }

  const dateStr = invoice.created_at
    ? new Date(invoice.created_at).toLocaleString('en-IN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      })
    : ''

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans Tamil', Arial, sans-serif; color: #000000; line-height: 1.35; padding: 2px;">
      <!-- Store Header -->
      <div style="text-align: center; color: #000000;">
        ${logoSrc ? `
          <div style="margin-bottom: 6px;">
            <img src="${logoSrc}" style="max-height: 52px; max-width: 140px; object-fit: contain; display: block; margin: 0 auto;" alt="Logo" />
          </div>
        ` : ''}
        <div style="font-size: 14px; font-weight: 900; letter-spacing: 0.5px; color: #000000; line-height: 1.25;">${compName}</div>
        ${brandName ? `<div style="font-size: 13px; font-weight: 900; letter-spacing: 1px; color: #000000; margin-top: 1px;">${brandName}</div>` : ''}
        ${heritage ? `<div style="font-size: 10.5px; font-weight: 800; color: #000000; margin-top: 2px;">★ ${heritage} ★</div>` : ''}
        <div style="font-size: 9.5px; font-weight: 700; color: #000000; margin-top: 2px; line-height: 1.25;">${sellerAddress}</div>
        <div style="font-size: 9.5px; font-weight: 700; color: #000000; margin-top: 1px;">
          ${(detectedKey === 'ns' && invoice.branch_name) ? `Branch: ${String(invoice.branch_name).replace(/\badmin\b/gi, '').trim()} | ` : ''}Ph: ${sellerPhone}
        </div>
        <div style="font-size: 10px; font-weight: 800; color: #000000; margin-top: 1px;">GSTIN: ${sellerGstin}</div>
      </div>

      <!-- Divider: Dark Solid Line for Thermal Printing -->
      <div style="border-top: 1.5px dashed #000000; margin: 8px 0 6px 0;"></div>

      <!-- Bill Metadata (High Contrast Black) -->
      <div style="font-size: 11px; color: #000000; line-height: 1.45; font-weight: 700;">
        <div style="display: flex; justify-content: space-between;">
          <span>BILL NO: <span style="font-weight: 900;">${displayBillNo}</span></span>
          <span>PAY: <span style="font-weight: 900;">${payMethod}</span></span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-top: 2px;">
          <span>Date: ${dateStr}</span>
          <span>Staff: ${staffDisplay}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-top: 2px;">
          <span>Cust: ${invoice.customer_name || 'Walk-in Customer'}</span>
          ${invoice.customer_phone ? `<span>Ph: ${invoice.customer_phone}</span>` : ''}
        </div>
      </div>

      <!-- Dark Line ABOVE Item Table -->
      <div style="border-top: 2px solid #000000; margin: 8px 0 5px 0;"></div>

      <!-- Items Table Header (Solid Black) -->
      <div style="display: flex; font-size: 11px; font-weight: 900; color: #000000; padding: 1px 0;">
        <div style="flex: 1; text-align: left;">ITEM DESCRIPTION</div>
        <div style="width: 44px; text-align: center;">QTY</div>
        <div style="width: 58px; text-align: right;">RATE</div>
        <div style="width: 65px; text-align: right;">TOTAL</div>
      </div>

      <!-- Dark Line BELOW Item Table Header -->
      <div style="border-top: 2px solid #000000; margin: 5px 0 6px 0;"></div>

      <!-- Items List (Pure Black & High Contrast) -->
      <div style="font-size: 11px; color: #000000;">
        ${items.map((it, idx) => `
          <div style="padding: 3.5px 0; ${idx < items.length - 1 ? 'border-bottom: 1px dashed #000000;' : ''}">
            <div style="display: flex; align-items: baseline;">
              <div style="flex: 1; font-weight: 800; color: #000000; word-break: break-word; padding-right: 6px;">
                ${it.product_name}
              </div>
              <div style="width: 44px; text-align: center; font-weight: 800; color: #000000;">${it.quantity}</div>
              <div style="width: 58px; text-align: right; font-weight: 700; color: #000000;">${formatAmount(it.unit_price)}</div>
              <div style="width: 65px; text-align: right; font-weight: 900; color: #000000;">${formatAmount(it.line_total || it.total)}</div>
            </div>
            ${it.hsn_code ? `<div style="font-size: 9.5px; font-weight: 700; color: #000000; margin-top: 1px;">HSN: ${it.hsn_code} (${it.gst_percentage != null && !isNaN(it.gst_percentage) ? it.gst_percentage : 0}%)</div>` : ''}
          </div>
        `).join('')}
      </div>

      <!-- Dark Line BELOW Items -->
      <div style="border-top: 2px solid #000000; margin: 6px 0 8px 0;"></div>

      <!-- Subtotal, Discount & Tax Breakdowns (Dark High-Contrast) -->
      <div style="font-size: 11px; line-height: 1.5; color: #000000; font-weight: 700;">
        <div style="display: flex; justify-content: space-between;">
          <span>Subtotal:</span>
          <span style="font-weight: 900;">₹ ${formatAmount(subtotal)}</span>
        </div>
        ${discount > 0 ? `
          <div style="display: flex; justify-content: space-between; color: #000000;">
            <span>Discount:</span>
            <span style="font-weight: 900;">-₹ ${formatAmount(discount)}</span>
          </div>
        ` : ''}
        ${gst > 0 ? `
          <div style="display: flex; justify-content: space-between; font-size: 10.5px;">
            <span>CGST (Central Tax 2.5%):</span>
            <span style="font-weight: 800;">₹ ${formatAmount(gst / 2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 10.5px;">
            <span>SGST (State Tax 2.5%):</span>
            <span style="font-weight: 800;">₹ ${formatAmount(gst / 2)}</span>
          </div>
        ` : ''}
      </div>

      <!-- NET AMOUNT HIGHLIGHT BOX (Heavy Dark Borders for Thermal Roll) -->
      <div style="border-top: 2.5px solid #000000; border-bottom: 2.5px solid #000000; padding: 6px 0; margin: 8px 0; display: flex; justify-content: space-between; align-items: center;">
        <span style="font-size: 14px; font-weight: 900; letter-spacing: 0.5px; color: #000000;">NET PAYABLE:</span>
        <span style="font-size: 19px; font-weight: 900; color: #000000;">₹ ${formatAmount(Math.round(grandTotal), 0)}</span>
      </div>

      <!-- Payment Mode & Item Summary -->
      <div style="font-size: 11px; color: #000000; font-weight: 700; display: flex; justify-content: space-between; margin-top: 4px;">
        <span>Payment Mode: <b>${payMethod}</b> (${invoice.payment_status || 'PAID'})</span>
        <span>Items: <b>${items.length}</b> (Qty: <b>${items.reduce((s, i) => s + (Number(i.quantity) || 1), 0)}</b>)</span>
      </div>

      <!-- Bottom Divider -->
      <div style="border-top: 1.5px dashed #000000; margin: 8px 0 6px 0;"></div>

      <!-- Thermal Receipt Footer (Bold Black) -->
      <div style="text-align: center; color: #000000; font-size: 10px; line-height: 1.4; font-weight: 700;">
        <div style="font-size: 11px; font-weight: 900; letter-spacing: 0.5px;">*** THANK YOU! VISIT AGAIN ***</div>
        <div style="margin-top: 2px;">Goods once sold cannot be returned</div>
        ${detectedKey === 'ns' ? '<div>www.nsasafoetida.com</div>' : ''}
      </div>
    </div>
  `
}

export async function generateThermalReceiptImage(invoice, company, salespersonName, printMeta = {}) {
  const comp = resolveCompany(company)
  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '0'
  container.style.width = '300px'
  container.style.backgroundColor = '#ffffff'
  container.style.color = '#000000'
  container.style.padding = '8px 6px'
  container.style.boxSizing = 'border-box'
  container.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans Tamil', Arial, sans-serif"
  container.style.fontSize = '12px'
  container.style.lineHeight = '1.35'

  container.innerHTML = getThermalReceiptBodyHTML(invoice, comp, salespersonName, printMeta)
  document.body.appendChild(container)

  try {
    // Ensure all images (logo) inside container are fully loaded before capturing
    const imgs = Array.from(container.querySelectorAll('img'))
    await Promise.all(
      imgs.map(img => {
        if (img.complete) return Promise.resolve()
        return new Promise(resolve => {
          img.onload = resolve
          img.onerror = resolve
        })
      })
    )

    // Render at scale 3 (300 DPI) for ultra-sharp, dark thermal print head burns
    const canvas = await html2canvas(container, {
      scale: 3,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
    })
    return canvas.toDataURL('image/png')
  } catch (err) {
    console.error('Failed to generate thermal image canvas:', err)
    return null
  } finally {
    if (container.parentNode) {
      document.body.removeChild(container)
    }
  }
}

export async function downloadThermalInvoiceImage(invoice, company, salespersonName, printMeta = {}) {
  const dataUrl = await generateThermalReceiptImage(invoice, company, salespersonName, printMeta)
  if (!dataUrl) return
  const link = document.createElement('a')
  const detectedKey = printMeta?.entityType || detectInvoiceEntity(invoice, printMeta)
  const displayNum = printMeta?.invoiceNumber || formatInvoiceNumberForEntity(invoice.invoice_number, detectedKey)
  link.download = `Thermal-Receipt-${displayNum}.png`
  link.href = dataUrl
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

// ============================================================================
// INVOICE BILLING ENTITIES CONFIGURATION
// 1. R.Padmavathi & Co -> for Vermicelli / சேமியா products (Normal Number)
// 2. M.Ramachandran & Bror -> for Pasta / பாஸ்தா products (Normal Number)
// 3. N.S. Muthiah & Sons -> for NS Asafoetida / காயம் products (CBE Prefix)
// ============================================================================
export const INVOICE_ENTITIES = {
  vermicelli: {
    id: 'vermicelli',
    label: 'R.Padmavathi & Co (Vermicelli / சேமியா)',
    name: 'R.Padmavathi & Co',
    brandName: '',
    heritageText: '',
    address: '217,A-3, (C-Schedule) , Eye Hospital Lane, Vilankuruji Road, Siranthapuram, Saravanampatti P.O. Coimbatore - 641305',
    gstin: '33AADFR0331E1ZX',
    stateName: 'Tamil Nadu',
    stateCode: '33',
    email: 'nscommunicationcbe@gmail.com',
    phone: '+91 (452) 2323966',
    bankName: 'Canara Bank : Current A/c',
    bankAccountNo: '120038594553',
    bankBranch: 'Ganapathy, Coimbatore',
    bankIfsc: 'CNRB0002987',
    signatory: 'for R.Padmavathi & Co',
    numberPrefixMode: 'none', // Normal number only
  },
  pasta: {
    id: 'pasta',
    label: 'M.Ramachandran & Bror (Pasta / பாஸ்தா)',
    name: 'M.Ramachandran & Bror',
    brandName: '',
    heritageText: '',
    address: '217, A-3, (B-Schedule) , Eye Hospital Lane, Vilankuruji Road, Siranthapuram, Saravanampatti P.O., Coimbatore - 641035',
    gstin: '33AAJFM1969P1ZN',
    stateName: 'Tamil Nadu',
    stateCode: '33',
    email: 'nscommunicationcbe@gmail.com',
    phone: '+91 (452) 2323966',
    bankName: 'Canara Bank : Current A/c',
    bankAccountNo: '120037839860',
    bankBranch: 'Ganapathy, Coimbatore',
    bankIfsc: 'CNRB0002987',
    signatory: 'for M.Ramachandran & Bror',
    numberPrefixMode: 'none', // Normal number only
  },
  ns: {
    id: 'ns',
    label: 'N.S. Muthiah & Sons (NS Asafoetida)',
    name: 'N.S. MUTHIAH & SONS',
    brandName: 'NS ASAFOETIDA',
    heritageText: '72 Years of Tradition',
    address: '217, Eye Hospital Lane, Vilankuruji Road, Saravanampatti, Coimbatore - 641035',
    gstin: '33AABCN1234F1Z5',
    stateName: 'Tamil Nadu',
    stateCode: '33',
    email: 'info@nsasafoetida.com',
    phone: '+91 94431 23966',
    bankName: 'Tamilnad Mercantile Bank (TMB)',
    bankAccountNo: '106539655222660',
    bankBranch: 'Coimbatore Branch',
    bankIfsc: 'TMBL0000001',
    signatory: 'for N.S. MUTHIAH & SONS',
    numberPrefixMode: 'cbe', // CBE prefix
  }
}

// Aliases for entity detection (handles alternate keys & Tamil names)
INVOICE_ENTITIES.semiya = INVOICE_ENTITIES.vermicelli
INVOICE_ENTITIES.padmavathi = INVOICE_ENTITIES.vermicelli
INVOICE_ENTITIES.ramachandran = INVOICE_ENTITIES.pasta

export function getProductEntityOverride(id) {
  if (!id) return null
  try {
    const raw = localStorage.getItem('ns_product_entities')
    if (raw) {
      const map = JSON.parse(raw)
      return map[id] || null
    }
  } catch (e) {
    return null
  }
  return null
}

export function saveProductEntityOverride(id, entity) {
  if (!id || !entity) return
  try {
    const raw = localStorage.getItem('ns_product_entities')
    const map = raw ? JSON.parse(raw) : {}
    map[id] = entity
    localStorage.setItem('ns_product_entities', JSON.stringify(map))
  } catch (e) {}
}

export function getProductEntity(itemOrProduct) {
  if (!itemOrProduct) return 'ns'
  const prodId = itemOrProduct.id || itemOrProduct.productId || itemOrProduct.product_id
  const override = getProductEntityOverride(prodId)
  if (override && INVOICE_ENTITIES[override]) {
    return override === 'semiya' || override === 'padmavathi' ? 'vermicelli' : (override === 'ramachandran' ? 'pasta' : override)
  }
  if (itemOrProduct.billing_entity && INVOICE_ENTITIES[itemOrProduct.billing_entity]) {
    const be = itemOrProduct.billing_entity
    return be === 'semiya' || be === 'padmavathi' ? 'vermicelli' : (be === 'ramachandran' ? 'pasta' : be)
  }
  if (itemOrProduct.billingEntity && INVOICE_ENTITIES[itemOrProduct.billingEntity]) {
    const be = itemOrProduct.billingEntity
    return be === 'semiya' || be === 'padmavathi' ? 'vermicelli' : (be === 'ramachandran' ? 'pasta' : be)
  }
  const str = `${itemOrProduct.product_name || ''} ${itemOrProduct.name || ''} ${itemOrProduct.category || ''} ${itemOrProduct.category_name || ''} ${itemOrProduct.sku || ''}`.toLowerCase()
  if (str.includes('vermicelli') || str.includes('சேமியா') || str.includes('semiya') || str.includes('roasted') || str.includes('padmavathi')) {
    return 'vermicelli'
  }
  if (str.includes('pasta') || str.includes('பாஸ்தா') || str.includes('penne') || str.includes('macaroni') || str.includes('ramachandran')) {
    return 'pasta'
  }
  return 'ns'
}

export function detectInvoiceEntity(invoice, printMeta = {}) {
  let raw = null
  if (printMeta?.entityType && INVOICE_ENTITIES[printMeta.entityType]) {
    raw = printMeta.entityType
  } else if (invoice?.billing_entity && INVOICE_ENTITIES[invoice.billing_entity]) {
    raw = invoice.billing_entity
  } else if (invoice?.billingEntity && INVOICE_ENTITIES[invoice.billingEntity]) {
    raw = invoice.billingEntity
  } else if (invoice?.notes && typeof invoice.notes === 'string') {
    const match = invoice.notes.match(/\[BILLING_ENTITY:([a-zA-Z0-9_-]+)\]/)
    if (match && match[1] && INVOICE_ENTITIES[match[1].trim()]) {
      raw = match[1].trim()
    }
  }

  if (raw) {
    const k = String(raw).toLowerCase().trim()
    if (k === 'pasta' || k === 'ramachandran') return 'pasta'
    if (k === 'vermicelli' || k === 'semiya' || k === 'padmavathi') return 'vermicelli'
    if (k === 'ns') return 'ns'
    if (INVOICE_ENTITIES[k]) return k
  }

  const items = invoice?.items || []
  if (items.length > 0) {
    for (const it of items) {
      const e = getProductEntity(it)
      if (e !== 'ns') return e
    }
    return getProductEntity(items[0])
  }
  return 'ns'
}

export function formatInvoiceNumberForEntity(rawInvoiceNo, entityType) {
  if (!rawInvoiceNo) return '79'
  const str = String(rawInvoiceNo).trim()

  if (entityType === 'vermicelli' || entityType === 'pasta') {
    // Normal number only: extract integer part (e.g. "CBE366" -> "366", "CBE-2627-0079" -> "79")
    const match = str.match(/\d+$/)
    if (match) {
      return String(parseInt(match[0], 10))
    }
    return str.replace(/^[A-Za-z]+[-_]?/, '')
  }

  // For NS products: Ensure CBE prefix without duplicating if already contains CBE (e.g. NS-CBE-000041)
  if (!/(^CBE|[-_]CBE([-_]|$))/i.test(str)) {
    return `CBE-${str}`
  }
  return str
}

export function getStandardInvoiceBodyHTML(invoice, company, salespersonName, printMeta = {}) {
  const comp = resolveCompany(company)
  const items = invoice.items || []
  const subtotal = Number(invoice.subtotal) || items.reduce((s, it) => s + (Number(it.unit_price) * Number(it.quantity)), 0)
  const discount = Number(invoice.discount_amount) || 0
  const grandTotal = Number(invoice.grand_total) || 0
  let payMethod = (invoice.payment_method || 'CASH').toUpperCase()
  if (payMethod === 'CARD') payMethod = 'NEFT'
  if (payMethod === 'PAY_LATER') payMethod = 'CREDIT'

  // Resolve Billing Entity: vermicelli, pasta, or ns
  const detectedKey = detectInvoiceEntity(invoice, printMeta)
  const entity = INVOICE_ENTITIES[detectedKey] || INVOICE_ENTITIES.ns

  // Branch Settings lookup for fallback
  const branchSettings = invoice.branch_id
    ? getBranchSettings(invoice.branch_id, { name: invoice.branch_name })
    : (invoice.branch_name ? getBranchSettings('main', { name: invoice.branch_name }) : null)

  const sellerName = entity.name || comp.name || 'N.S. MUTHIAH & SONS'
  const sellerBrand = entity.brandName || (detectedKey === 'ns' ? (comp.brand_name || 'NS ASAFOETIDA') : '')
  const sellerHeritage = entity.heritageText || (detectedKey === 'ns' ? (comp.heritage_text || '72 Years of Tradition') : '')
  const sellerAddress = entity.address || branchSettings?.address || comp.address || '217, Eye Hospital Lane, Vilankuruji Road, Saravanampatti, Coimbatore - 641035'
  const sellerPhone = entity.phone || branchSettings?.phone || comp.phone || '+91 (452) 2323966'
  const sellerEmail = entity.email || branchSettings?.email || comp.email || 'nscommunicationcbe@gmail.com'
  const sellerGstin = entity.gstin || branchSettings?.gstin || comp.gst_number || '33AABCN1234F1Z5'
  const sellerState = entity.stateName || 'Tamil Nadu'
  const sellerStateCode = entity.stateCode || '33'
  const bankName = entity.bankName || 'Canara Bank : Current A/c'
  const bankAccountNo = entity.bankAccountNo || '120038594553'
  const bankBranchIfsc = `${entity.bankBranch || 'Ganapathy, Coimbatore'} & ${entity.bankIfsc || 'CNRB0002987'}`
  const signatory = entity.signatory || `for ${sellerName}`

  // Format invoice number according to user requirement:
  // NS Products -> CBE prefix, Others -> Normal number only!
  let displayInvoiceNo = printMeta.invoiceNumber
    ? printMeta.invoiceNumber
    : formatInvoiceNumberForEntity(invoice.invoice_number, detectedKey)

  // Dynamic Printable & Transport Metadata (Customizable by user before printing)
  const copyType = (printMeta.copyType || invoice.copy_type || 'ORIGINAL FOR RECIPIENT').toUpperCase()
  const printDateTimeStr = printMeta.printDateTime || formatPrintDateTime(new Date())
  const dispatchedThrough = printMeta.dispatchedThrough || invoice.dispatched_through || 'BIKE'
  const destination = printMeta.destination || invoice.destination || invoice.branch_name || 'COIMBATORE'
  const dispatchDocNo = printMeta.dispatchDocNo || invoice.dispatch_doc_no || ''

  // Consignee (Ship to)
  const isConsigneeSame = printMeta.consigneeSameAsBuyer !== false
  const consigneeName = (!isConsigneeSame && printMeta.consigneeName) ? printMeta.consigneeName : (invoice.customer_name || 'Walk-in Customer')
  const consigneeAddress = (!isConsigneeSame && printMeta.consigneeAddress) ? printMeta.consigneeAddress : (invoice.customer_address || (invoice.branch_name ? `${invoice.branch_name}, Tamil Nadu` : 'Tamil Nadu'))
  const consigneeState = (!isConsigneeSame && printMeta.consigneeState) ? printMeta.consigneeState : 'Tamil Nadu'
  const consigneeStateCode = (!isConsigneeSame && printMeta.consigneeStateCode) ? printMeta.consigneeStateCode : '33'
  const consigneeGstin = (!isConsigneeSame && printMeta.consigneeGstin) ? printMeta.consigneeGstin : (invoice.customer_gst || '')

  // Buyer (Bill to)
  const buyerName = invoice.customer_name || 'Walk-in Customer'
  const buyerAddress = invoice.customer_address || (invoice.branch_name ? `${invoice.branch_name}, Tamil Nadu` : 'Tamil Nadu')
  const buyerState = 'Tamil Nadu'
  const buyerStateCode = '33'
  const buyerGstin = invoice.customer_gst || ''
  const buyerContact = invoice.customer_phone || ''

  const totalQty = items.reduce((s, it) => s + (Number(it.quantity) || 0), 0)

  // Calculate HSN Breakdown and GST
  const hsnMap = {}
  const taxRateMap = {}
  items.forEach((it) => {
    const fallbackHsn = it.billing_entity === 'ns' ? '0910' : (it.billing_entity === 'pasta' ? '190230' : '1902')
    const hsn = it.hsn_code || fallbackHsn
    const qty = Number(it.quantity) || 0
    const rate = Number(it.unit_price) || 0
    const disc = Number(it.discount_amount) || 0
    const taxable = Math.max(0, (rate * qty) - disc)
    const gstPercent = (it.gst_percentage !== undefined && it.gst_percentage !== null && !isNaN(it.gst_percentage)) ? Number(it.gst_percentage) : 0
    const cgstRate = gstPercent / 2
    const sgstRate = gstPercent / 2
    const cgstAmt = Math.round(((taxable * cgstRate) / 100) * 100) / 100
    const sgstAmt = Math.round(((taxable * sgstRate) / 100) * 100) / 100

    if (!hsnMap[hsn]) {
      hsnMap[hsn] = {
        hsn,
        taxable: 0,
        cgstRate,
        cgstAmt: 0,
        sgstRate,
        sgstAmt: 0,
        totalTax: 0,
      }
    }
    hsnMap[hsn].taxable += taxable
    hsnMap[hsn].cgstAmt += cgstAmt
    hsnMap[hsn].sgstAmt += sgstAmt
    hsnMap[hsn].totalTax += (cgstAmt + sgstAmt)

    if (cgstRate > 0) {
      if (!taxRateMap[cgstRate]) {
        taxRateMap[cgstRate] = { rate: cgstRate, cgstAmt: 0, sgstAmt: 0 }
      }
      taxRateMap[cgstRate].cgstAmt += cgstAmt
      taxRateMap[cgstRate].sgstAmt += sgstAmt
    }
  })

  const hsnList = Object.values(hsnMap)
  const totalTaxable = hsnList.reduce((s, h) => s + h.taxable, 0)
  const totalCGST = hsnList.reduce((s, h) => s + h.cgstAmt, 0)
  const totalSGST = hsnList.reduce((s, h) => s + h.sgstAmt, 0)
  const totalTax = totalCGST + totalSGST
  const taxRateList = Object.values(taxRateMap).sort((a, b) => a.rate - b.rate)

  // Round off calculation
  const calculatedGrand = totalTaxable + totalTax
  const roundOff = Math.round((grandTotal - calculatedGrand) * 100) / 100

  // Date formatting
  const formattedDate = formatInvoiceDate(invoice.created_at)

  // Precise millimeter height budgeting for authentic Tally full-page single A4 invoice:
  // Total table height target = 165mm
  // Table Header = 7mm, Total Row = 8mm
  // Each product item row (spacious 2-line layout) ≈ 8.5mm
  // Each GST tax rate (SGST + CGST = 2 rows) ≈ 9mm
  // Round off row ≈ 4.5mm
  const usedTableHeightMm = 7 + (items.length * 8.5) + (taxRateList.length * 9) + 4.5 + 8
  const dynamicSpacerHeightMm = Math.max(12, Math.round((173 - usedTableHeightMm) * 10) / 10)

  return `
    <div style="font-family: Arial, Helvetica, sans-serif; font-size: 10px; color: #000; background: #fff; line-height: 1.3; width: 100%; box-sizing: border-box;">

      <!-- A4 Single Page Tax Invoice Sheet with Left Punch Hole Margin -->
      <div class="a4-page-wrapper" style="box-sizing: border-box; width: 100%; max-width: 205mm; margin: 0 auto; background: #ffffff; padding: 4mm 6mm 4mm 16mm; box-shadow: 0 4px 20px rgba(0,0,0,0.12); border-radius: 4px;">

        <!-- Top Header: Tax Invoice with Print Time & Copy Type -->
        <div style="display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 6px; margin-bottom: 4px;">
          <div style="width: 25%;"></div>
          <div style="width: 50%; text-align: center; font-size: 14.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; color: #000; line-height: 1.2;">
            TAX INVOICE
          </div>
          <div style="width: 25%; text-align: right; font-size: 8px; line-height: 1.3; color: #333;">
            <div>Printed on ${printDateTimeStr}</div>
            <div style="font-weight: bold; font-size: 8.5px; text-transform: uppercase; color: #000; margin-top: 1px;">(${copyType})</div>
          </div>
        </div>

        <!-- Main Outer Box (Strict Full-Page A4 Height 265mm: Encloses Header, Table, Total, Bank Details & Signature cleanly) -->
        <div class="invoice-outer-box" style="border: 1.5px solid #000; box-sizing: border-box; background: #fff; display: flex; flex-direction: column; width: 100%; height: 265mm; min-height: 265mm; max-height: 265mm;">

          <!-- Header Box 1: Seller Details (Left 50%) & Meta Details Table (Right 50%) -->
          <div style="display: flex; border-bottom: 1px solid #000; width: 100%; height: 34mm; flex-shrink: 0; box-sizing: border-box;">
            <!-- Left: Seller Details (50%) -->
            <div style="width: 50%; padding: 3px 8px; border-right: 1px solid #000; box-sizing: border-box; font-size: 9.5px; line-height: 1.3; display: flex; flex-direction: column; justify-content: center;">
              <div style="font-weight: bold; font-size: 11.5px; text-transform: uppercase;">
                ${sellerName}
              </div>
              ${sellerBrand ? `
                <div style="font-size: 9px; font-weight: bold; color: #222;">
                  ${sellerBrand} ${sellerHeritage ? `• ${sellerHeritage}` : ''}
                </div>
              ` : ''}
              <div>${sellerAddress}</div>
              <div>GSTIN/UIN: <b>${sellerGstin}</b></div>
              <div>State Name : ${sellerState}, Code : ${sellerStateCode}</div>
              <div>E-Mail : ${sellerEmail}</div>
            </div>

            <!-- Right: Meta Table (Invoice No, Dated, Dispatched through, Destination) (50%) -->
            <div style="width: 50%; box-sizing: border-box; display: flex; flex-direction: column;">
              <table style="width: 100%; height: 100%; border-collapse: collapse; font-size: 9.5px;">
                <tbody>
                  <tr style="height: 50%;">
                    <td style="width: 50%; padding: 3px 8px; border-right: 1px solid #000; border-bottom: 1px solid #000; vertical-align: top; box-sizing: border-box;">
                      <span style="font-size: 8px; color: #444; display: block; margin-bottom: 1px;">Invoice No.</span>
                      <strong style="font-size: 12px; letter-spacing: 0.3px; color: #000;">${displayInvoiceNo}</strong>
                    </td>
                    <td style="width: 50%; padding: 3px 8px; border-bottom: 1px solid #000; vertical-align: top; box-sizing: border-box;">
                      <span style="font-size: 8px; color: #444; display: block; margin-bottom: 1px;">Dated</span>
                      <strong style="font-size: 11px; color: #000;">${formattedDate}</strong>
                    </td>
                  </tr>
                  <tr style="height: 50%;">
                    <td style="width: 50%; padding: 3px 8px; border-right: 1px solid #000; vertical-align: top; box-sizing: border-box;">
                      <span style="font-size: 8px; color: #444; display: block; margin-bottom: 1px;">Dispatched through</span>
                      <strong style="font-size: 10px; color: #000; text-transform: uppercase;">${dispatchedThrough}</strong>
                      ${dispatchDocNo && dispatchDocNo !== '—' ? `<div style="font-size: 8px; color: #555;">(${dispatchDocNo})</div>` : ''}
                    </td>
                    <td style="width: 50%; padding: 3px 8px; vertical-align: top; box-sizing: border-box;">
                      <span style="font-size: 8px; color: #444; display: block; margin-bottom: 1px;">Destination</span>
                      <strong style="font-size: 10px; color: #000; text-transform: uppercase;">${destination}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Header Box 2: Consignee Details (Left 50%) & Buyer Details (Right 50%) (Compact, neat 20mm height) -->
          <div style="display: flex; border-bottom: 1px solid #000; width: 100%; height: 20mm; flex-shrink: 0; box-sizing: border-box;">
            <!-- Left: Consignee (Ship to) (50%) -->
            <div style="width: 50%; padding: 2.5px 8px; border-right: 1px solid #000; box-sizing: border-box; font-size: 9px; line-height: 1.25; display: flex; flex-direction: column; justify-content: flex-start;">
              <div style="font-size: 8px; color: #333; font-weight: bold; margin-bottom: 1px;">Consignee (Ship to)</div>
              <div style="font-weight: bold; font-size: 10px; margin-bottom: 1px;">${consigneeName}</div>
              <div style="font-size: 8.5px; margin-bottom: 1px;">${consigneeAddress}</div>
              <div style="font-size: 8.5px;"><b>State Name :</b> ${consigneeState}, <b>Code :</b> ${consigneeStateCode}</div>
              ${consigneeGstin ? `<div style="font-size: 8.5px;"><b>GSTIN/UIN :</b> ${consigneeGstin}</div>` : ''}
            </div>

            <!-- Right: Buyer (Bill to) (50%) -->
            <div style="width: 50%; padding: 2.5px 8px; box-sizing: border-box; font-size: 9px; line-height: 1.25; display: flex; flex-direction: column; justify-content: flex-start;">
              <div style="font-size: 8px; color: #333; font-weight: bold; margin-bottom: 1px;">Buyer (Bill to)</div>
              <div style="font-weight: bold; font-size: 10px; margin-bottom: 1px;">${buyerName}</div>
              <div style="font-size: 8.5px; margin-bottom: 1px;">${buyerAddress}</div>
              <div style="font-size: 8.5px; margin-bottom: 1px;"><b>State Name :</b> ${buyerState}, <b>Code :</b> ${buyerStateCode}</div>
              <div style="font-size: 8.5px;"><b>Contact :</b> ${buyerContact || '—'}</div>
              ${buyerGstin ? `<div style="font-size: 8.5px;"><b>GSTIN/UIN :</b> ${buyerGstin}</div>` : ''}
            </div>
          </div>

          <!-- Goods Items Table Section (Pinned top & bottom, perfectly attached to Total row with zero gap) -->
          <div style="width: 100%; height: 173mm; flex: 1 1 auto; box-sizing: border-box; overflow: hidden; position: relative;">
            <table style="position: absolute; top: 0; bottom: 0; left: 0; right: 0; width: 100%; height: 100%; border-collapse: collapse; font-size: 9.5px; table-layout: fixed; box-sizing: border-box; margin: 0; padding: 0;">
              <thead>
                <tr style="height: 24px; background: #fafafa; font-weight: bold;">
                  <th style="padding: 3px 3px; text-align: center; border-right: 1px solid #000; border-bottom: 1px solid #000; width: 4%;">Sl<br/>No.</th>
                  <th style="padding: 3px 6px; text-align: left; border-right: 1px solid #000; border-bottom: 1px solid #000; width: 41%;">Description of Goods</th>
                  <th style="padding: 3px 3px; text-align: center; border-right: 1px solid #000; border-bottom: 1px solid #000; width: 9%;">HSN/SAC</th>
                  <th style="padding: 3px 3px; text-align: center; border-right: 1px solid #000; border-bottom: 1px solid #000; width: 7%;">GST<br/>Rate</th>
                  <th style="padding: 3px 5px; text-align: right; border-right: 1px solid #000; border-bottom: 1px solid #000; width: 11%;">Quantity</th>
                  <th style="padding: 3px 5px; text-align: right; border-right: 1px solid #000; border-bottom: 1px solid #000; width: 9%;">Rate</th>
                  <th style="padding: 3px 3px; text-align: center; border-right: 1px solid #000; border-bottom: 1px solid #000; width: 5%;">per</th>
                  <th style="padding: 3px 6px; text-align: right; border-bottom: 1px solid #000; width: 14%;">Amount</th>
                </tr>
              </thead>
              <tbody>
                <!-- Items Rows -->
                ${items.map((it, idx) => {
                  const qty = Number(it.quantity) || 0
                  const rate = Number(it.unit_price) || 0
                  const discAmt = Number(it.discount_amount) || 0
                  const lineTotal = it.line_total || (qty * rate - discAmt)
                  const gstPercent = (it.gst_percentage !== undefined && it.gst_percentage !== null && !isNaN(it.gst_percentage)) ? Number(it.gst_percentage) : 0
                  const fallbackHsn = it.billing_entity === 'ns' ? '0910' : (it.billing_entity === 'pasta' ? '190230' : '1902')
                  const itemHsn = it.hsn_code || fallbackHsn
                  return `
                    <tr>
                      <td style="padding: 4px 3px; text-align: center; border-right: 1px solid #000; vertical-align: top;">${idx + 1}</td>
                      <td style="padding: 4px 6px; font-weight: bold; border-right: 1px solid #000; vertical-align: top; line-height: 1.3;">
                        <div>${it.product_name}</div>
                      </td>
                      <td style="padding: 4px 3px; text-align: center; border-right: 1px solid #000; vertical-align: top; white-space: nowrap;">${itemHsn}</td>
                      <td style="padding: 4px 3px; text-align: center; border-right: 1px solid #000; vertical-align: top; white-space: nowrap;">${gstPercent} %</td>
                      <td style="padding: 4px 5px; text-align: right; font-weight: bold; border-right: 1px solid #000; vertical-align: top; white-space: nowrap;">${qty.toFixed(3)} Nos</td>
                      <td style="padding: 4px 5px; text-align: right; border-right: 1px solid #000; vertical-align: top; white-space: nowrap;">${formatAmount(rate)}</td>
                      <td style="padding: 4px 3px; text-align: center; border-right: 1px solid #000; vertical-align: top; white-space: nowrap;">Nos</td>
                      <td style="padding: 4px 6px; text-align: right; font-weight: bold; vertical-align: top; white-space: nowrap;">${formatAmount(lineTotal)}</td>
                    </tr>
                  `
                }).join('')}

                <!-- SGST & CGST Output Rows directly under items -->
                ${taxRateList.map((t) => `
                  <tr>
                    <td style="border-right: 1px solid #000;"></td>
                    <td style="padding: 2.5px 6px; font-weight: bold; text-align: right; border-right: 1px solid #000; font-style: italic;">SGST ${t.rate.toFixed(1)}% OUTPUT</td>
                    <td style="border-right: 1px solid #000;"></td>
                    <td style="border-right: 1px solid #000;"></td>
                    <td style="border-right: 1px solid #000;"></td>
                    <td style="padding: 2.5px 5px; text-align: right; border-right: 1px solid #000; white-space: nowrap;">${t.rate.toFixed(2)} %</td>
                    <td style="border-right: 1px solid #000;"></td>
                    <td style="padding: 2.5px 6px; text-align: right; font-weight: bold; white-space: nowrap;">${formatAmount(t.sgstAmt)}</td>
                  </tr>
                  <tr>
                    <td style="border-right: 1px solid #000;"></td>
                    <td style="padding: 2.5px 6px; font-weight: bold; text-align: right; border-right: 1px solid #000; font-style: italic;">CGST ${t.rate.toFixed(1)}% OUTPUT</td>
                    <td style="border-right: 1px solid #000;"></td>
                    <td style="border-right: 1px solid #000;"></td>
                    <td style="border-right: 1px solid #000;"></td>
                    <td style="padding: 2.5px 5px; text-align: right; border-right: 1px solid #000; white-space: nowrap;">${t.rate.toFixed(2)} %</td>
                    <td style="border-right: 1px solid #000;"></td>
                    <td style="padding: 2.5px 6px; text-align: right; font-weight: bold; white-space: nowrap;">${formatAmount(t.cgstAmt)}</td>
                  </tr>
                `).join('')}

                <!-- Less: Rounded Off -->
                <tr>
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="padding: 2.5px 6px; font-weight: bold; text-align: right; border-right: 1px solid #000; font-style: italic;">Less : Rounded Off</td>
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="padding: 2.5px 6px; text-align: right; font-weight: bold; white-space: nowrap;">${roundOff !== 0 ? `(-)${Math.abs(roundOff).toFixed(2)}` : '0.00'}</td>
                </tr>

                <!-- Full-Page Dynamic Filler Spacer Row (absorbs all middle space & runs column rules down to Total) -->
                <tr style="height: 100%;">
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="border-right: 1px solid #000;"></td>
                  <td style="border-right: 1px solid #000;"></td>
                  <td></td>
                </tr>

                <!-- Total Row (Seamlessly anchored at the bottom with vertically centered values) -->
                <tr style="height: 26px; background: #fafafa; font-weight: bold;">
                  <td style="border-top: 1px solid #000; border-bottom: 1px solid #000; border-right: 1px solid #000; padding: 0 3px; vertical-align: middle;"></td>
                  <td style="border-top: 1px solid #000; border-bottom: 1px solid #000; border-right: 1px solid #000; padding: 0 6px; font-size: 10px; font-weight: 800; vertical-align: middle;">Total</td>
                  <td style="border-top: 1px solid #000; border-bottom: 1px solid #000; border-right: 1px solid #000; padding: 0 3px; vertical-align: middle;"></td>
                  <td style="border-top: 1px solid #000; border-bottom: 1px solid #000; border-right: 1px solid #000; padding: 0 3px; vertical-align: middle;"></td>
                  <td style="border-top: 1px solid #000; border-bottom: 1px solid #000; border-right: 1px solid #000; padding: 0 5px; text-align: right; font-size: 10px; font-weight: 800; vertical-align: middle; white-space: nowrap;">${totalQty.toFixed(3)} Nos</td>
                  <td style="border-top: 1px solid #000; border-bottom: 1px solid #000; border-right: 1px solid #000; padding: 0 5px; vertical-align: middle;"></td>
                  <td style="border-top: 1px solid #000; border-bottom: 1px solid #000; border-right: 1px solid #000; padding: 0 3px; vertical-align: middle;"></td>
                  <td style="border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 0 6px; text-align: right; font-size: 10.5px; font-weight: 800; vertical-align: middle; white-space: nowrap;">₹ ${formatAmount(grandTotal, 2)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Bottom Footer Details Inside Outer Box (Attached directly to Total row without double line) -->
          <div style="width: 100%; height: 38mm; flex-shrink: 0; box-sizing: border-box;">
            <!-- Amount in Words (height: 10mm) -->
            <div style="height: 10mm; border-bottom: 1px solid #000; padding: 2px 8px; display: flex; justify-content: space-between; align-items: center; font-size: 9.5px; box-sizing: border-box; background: #fff;">
              <div style="display: flex; flex-direction: column; gap: 1px;">
                <span style="font-size: 8px; color: #444; line-height: 1;">Amount Chargeable (in words)</span>
                <span style="font-size: 10px; font-weight: 800; letter-spacing: 0.2px; line-height: 1.2; color: #000;">${amountInWordsIndian(grandTotal)}</span>
              </div>
              <div style="font-size: 9px; font-weight: bold; color: #444;">E. & O.E</div>
            </div>

            <!-- 3-Column Footer Section: Declaration, Bank Details, Signature (height: 28mm) -->
            <div style="display: flex; font-size: 8.5px; height: 28mm; box-sizing: border-box;">
              <!-- Left: Declaration (32%) -->
              <div style="width: 32%; padding: 5px 8px; border-right: 1px solid #000; box-sizing: border-box; display: flex; flex-direction: column; justify-content: flex-start;">
                <div style="font-weight: bold; text-decoration: underline; margin-bottom: 4px; font-size: 9px;">Declaration</div>
                <div style="color: #222; line-height: 1.4; font-size: 8.5px;">
                  We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
                </div>
              </div>

              <!-- Center: Bank Details (44% - Spaced out lines for neat, clean readability) -->
              <div style="width: 44%; padding: 4px 8px; border-right: 1px solid #000; box-sizing: border-box; display: flex; flex-direction: column; justify-content: flex-start;">
                <div style="font-weight: bold; margin-bottom: 3px; font-size: 9.5px;">Company’s Bank Details</div>
                <table style="width: 100%; border-collapse: collapse; font-size: 9px;">
                  <tbody>
                    <tr>
                      <td style="color: #333; width: 95px; padding: 2px 0; white-space: nowrap; font-size: 9px; font-weight: 500;">A/c Holder’s Name</td>
                      <td style="width: 10px; text-align: center; font-weight: bold; padding: 2px 0;">:</td>
                      <td style="font-weight: bold; padding: 2px 0 2px 4px; color: #000; font-size: 9px;">${sellerName}</td>
                    </tr>
                    <tr>
                      <td style="color: #333; padding: 2px 0; white-space: nowrap; font-size: 9px; font-weight: 500;">Bank Name</td>
                      <td style="text-align: center; font-weight: bold; padding: 2px 0;">:</td>
                      <td style="font-weight: bold; padding: 2px 0 2px 4px; color: #000; font-size: 9px;">${bankName}</td>
                    </tr>
                    <tr>
                      <td style="color: #333; padding: 2px 0; white-space: nowrap; font-size: 9px; font-weight: 500;">A/c No.</td>
                      <td style="text-align: center; font-weight: bold; padding: 2px 0;">:</td>
                      <td style="font-weight: bold; padding: 2px 0 2px 4px; color: #000; font-family: monospace; font-size: 9.5px; letter-spacing: 0.3px;">${bankAccountNo}</td>
                    </tr>
                    <tr>
                      <td style="color: #333; padding: 2px 0; white-space: nowrap; font-size: 9px; font-weight: 500;">Branch & IFS Code</td>
                      <td style="text-align: center; font-weight: bold; padding: 2px 0;">:</td>
                      <td style="font-weight: bold; padding: 2px 0 2px 4px; color: #000; font-size: 9px;">${bankBranchIfsc}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <!-- Right: Signature (24%) -->
              <div style="width: 24%; padding: 5px 8px; display: flex; flex-direction: column; justify-content: space-between; text-align: right; box-sizing: border-box;">
                <div style="font-weight: bold; font-size: 9px;">${signatory}</div>
                <div style="min-height: 24px; flex-grow: 1;"></div>
                <div style="font-weight: bold; font-size: 8.5px; padding-bottom: 2px;">Authorised Signatory</div>
              </div>
            </div>
          </div>
        </div>

        <!-- Centered Computer Generated Invoice Footer Below Box -->
        <div style="text-align: center; font-size: 8.5px; color: #555; margin-top: 5px; padding-bottom: 2px;">
          This is a Computer Generated Invoice
        </div>

      </div>

    </div>
  `
}

export function getStandardInvoiceHTML(invoice, company, salespersonName, printMeta = {}) {
  const comp = resolveCompany(company)
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Tax Invoice - ${invoice.invoice_number}</title>
      <style>
        @page {
          size: A4 portrait;
          margin: 5mm 6mm 5mm 16mm;
        }
        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            height: 100% !important;
            overflow: hidden !important;
            background: #fff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box !important;
          }
          .no-print { display: none !important; }
          .a4-page-wrapper {
            max-width: 100% !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            border: none !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          .invoice-outer-box {
            width: 100% !important;
            height: 265mm !important;
            min-height: 265mm !important;
            max-height: 265mm !important;
            box-sizing: border-box !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
            border: 1.5px solid #000 !important;
          }
          table {
            border-collapse: collapse !important;
          }
          th, td {
            border-color: #000000 !important;
          }
        }
        body {
          margin: 0;
          padding: 12px 6px;
          background: #f1f5f9;
          font-family: Arial, Helvetica, sans-serif;
        }
        .a4-page-wrapper {
          max-width: 205mm;
          margin: 0 auto;
          background: #fff;
          padding: 4mm 6mm 4mm 16mm;
          box-sizing: border-box;
          box-shadow: 0 4px 15px rgba(0, 0, 0, 0.1);
        }
      </style>
    </head>
    <body>
      ${getStandardInvoiceBodyHTML(invoice, comp, salespersonName, printMeta)}
    </body>
    </html>
  `
}

export async function downloadInvoiceImage(invoice, company, salespersonName, printMeta = {}) {
  const comp = resolveCompany(company)
  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '0'
  container.style.width = '210mm'
  container.style.backgroundColor = '#ffffff'
  container.style.color = '#000000'
  container.style.boxSizing = 'border-box'
  container.style.padding = '0'
  container.style.margin = '0'

  container.innerHTML = getStandardInvoiceBodyHTML(invoice, comp, salespersonName, printMeta)
  const pageWrapper = container.querySelector('.a4-page-wrapper')
  if (pageWrapper) {
    pageWrapper.style.boxShadow = 'none'
    pageWrapper.style.borderRadius = '0'
    pageWrapper.style.width = '210mm'
    pageWrapper.style.maxWidth = '210mm'
  }
  document.body.appendChild(container)

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 1024,
    })
    const dataUrl = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    const displayNum = printMeta.invoiceNumber || invoice.invoice_number
    link.download = `Invoice-${displayNum}.png`
    link.href = dataUrl
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  } catch (err) {
    console.error('Failed to generate invoice image:', err)
  } finally {
    if (container.parentNode) {
      document.body.removeChild(container)
    }
  }
}

// Official A4 Tax Invoice PDF Downloader (Strict Single Page Only)
export async function downloadInvoicePDF(invoice, company, salespersonName, printMeta = {}) {
  const comp = resolveCompany(company)
  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '0'
  container.style.width = '210mm'
  container.style.backgroundColor = '#ffffff'
  container.style.color = '#000000'
  container.style.boxSizing = 'border-box'
  container.style.padding = '0'
  container.style.margin = '0'

  container.innerHTML = getStandardInvoiceBodyHTML(invoice, comp, salespersonName, printMeta)
  const pageWrapper = container.querySelector('.a4-page-wrapper')
  if (pageWrapper) {
    pageWrapper.style.boxShadow = 'none'
    pageWrapper.style.borderRadius = '0'
    pageWrapper.style.width = '210mm'
    pageWrapper.style.maxWidth = '210mm'
  }
  document.body.appendChild(container)

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 1024,
    })

    const imgData = canvas.toDataURL('image/jpeg', 0.98)
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true
    })

    const pdfPageWidth = 210
    const pdfPageHeight = 297
    const imgHeight = (canvas.height * pdfPageWidth) / canvas.width

    // Strict 1 Single Page Only: never create page 2
    const renderHeight = Math.min(imgHeight, pdfPageHeight)
    pdf.addImage(imgData, 'JPEG', 0, 0, pdfPageWidth, renderHeight)

    const detectedKey = detectInvoiceEntity(invoice, printMeta)
    const displayNum = printMeta.invoiceNumber || formatInvoiceNumberForEntity(invoice.invoice_number, detectedKey)
    pdf.save(`Tax-Invoice-${displayNum}.pdf`)
    return true
  } catch (err) {
    console.error('Failed to generate A4 invoice PDF:', err)
    // Fallback: If PDF generator fails for any browser reason, trigger image download
    return downloadInvoiceImage(invoice, company, salespersonName, printMeta)
  } finally {
    if (container.parentNode) {
      document.body.removeChild(container)
    }
  }
}

// Thermal Bill downloads exclusively as Image (PNG)
export const downloadThermalInvoicePDF = downloadThermalInvoiceImage

// ============================================================================
// 3. BROWSER DIRECT PRINTING (Thermal 80mm & Normal A4)
// ============================================================================

export function getThermalReceiptHTML(invoice, company, salespersonName) {
  const comp = resolveCompany(company)
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Receipt - ${invoice.invoice_number}</title>
      <style>
        @page {
          size: 80mm 200mm;
          margin: 0mm !important;
        }
        @media print {
          @page {
            size: 80mm 200mm;
            margin: 0mm !important;
          }
          html, body {
            width: 80mm !important;
            margin: 0 auto !important;
            padding: 0 !important;
            background: #fff !important;
          }
          .receipt-wrap {
            width: 76mm !important;
            max-width: 76mm !important;
            margin: 0 auto !important;
            padding: 3mm 2mm !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
        html, body {
          margin: 0;
          padding: 0;
          background: #fff;
          font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
        }
        .receipt-wrap {
          width: 76mm;
          max-width: 76mm;
          margin: 0 auto;
          padding: 4mm 2mm;
          box-sizing: border-box;
          page-break-inside: avoid;
          break-inside: avoid;
        }
      </style>
    </head>
    <body>
      <div class="receipt-wrap">
        ${getThermalReceiptBodyHTML(invoice, comp, salespersonName)}
      </div>
    </body>
    </html>
  `
}

export async function printThermalInvoice(invoice, company, salespersonName, printMeta = {}) {
  // Generate high-resolution image first to guarantee single-page contiguous roll print
  const dataUrl = await generateThermalReceiptImage(invoice, company, salespersonName, printMeta)
  if (!dataUrl) return

  // Direct In-Page 80mm roll print without opening any new tab or window!
  const printContainerId = 'ns-thermal-print-area'
  let pContainer = document.getElementById(printContainerId)
  if (pContainer) pContainer.remove()

  pContainer = document.createElement('div')
  pContainer.id = printContainerId
  pContainer.innerHTML = `
    <style id="ns-thermal-print-css">
      @page {
        size: 80mm auto;
        margin: 0mm !important;
      }
      @media print {
        body > *:not(#${printContainerId}) {
          display: none !important;
        }
        #${printContainerId} {
          display: block !important;
          position: fixed !important;
          left: 0 !important;
          top: 0 !important;
          width: 80mm !important;
          margin: 0 auto !important;
          padding: 0 !important;
          background: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        #${printContainerId} img {
          width: 76mm !important;
          max-width: 76mm !important;
          height: auto !important;
          display: block !important;
          margin: 0 auto !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
      }
    </style>
    <div style="width: 80mm; margin: 0 auto; text-align: center; background: #fff;">
      <img src="${dataUrl}" style="width: 76mm; max-width: 76mm; height: auto; display: block; margin: 0 auto;" />
    </div>
  `
  document.body.appendChild(pContainer)

  return new Promise((resolve) => {
    let resolved = false
    const cleanup = () => {
      if (resolved) return
      resolved = true
      try {
        if (pContainer && pContainer.parentNode) {
          pContainer.parentNode.removeChild(pContainer)
        }
      } catch (e) {}
      resolve(true)
    }

    window.addEventListener('afterprint', cleanup, { once: true })
    setTimeout(() => {
      try {
        window.print()
      } catch (e) {
        cleanup()
      }
      setTimeout(cleanup, 2000)
    }, 250)
  })
}

export function printNormalInvoice(invoice, company, salespersonName, printMeta = {}) {
  const comp = resolveCompany(company)

  // Direct In-Page Print: Directly opens browser print dialog without opening any new tab or window!
  const printContainerId = 'ns-invoice-print-area'
  let pContainer = document.getElementById(printContainerId)
  if (pContainer) pContainer.remove()

  pContainer = document.createElement('div')
  pContainer.id = printContainerId
  pContainer.innerHTML = `
    <style id="ns-invoice-print-css">
      @page {
        size: A4 portrait;
        margin: 5mm 6mm 5mm 16mm;
      }
      @media print {
        html, body {
          height: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: hidden !important;
          background: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        body > *:not(#${printContainerId}) {
          display: none !important;
        }
        #${printContainerId} {
          display: block !important;
          position: relative !important;
          width: 100% !important;
          height: 100% !important;
          max-height: 287mm !important;
          margin: 0 auto !important;
          padding: 0 !important;
          background: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          overflow: hidden !important;
          page-break-after: avoid !important;
          break-after: avoid !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          z-index: 9999999 !important;
        }
        .no-print { display: none !important; }
        .a4-page-wrapper {
          width: 100% !important;
          max-width: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
          box-shadow: none !important;
          border: none !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          page-break-after: avoid !important;
          break-after: avoid !important;
        }
        .invoice-outer-box {
          width: 100% !important;
          height: 265mm !important;
          min-height: 265mm !important;
          max-height: 265mm !important;
          box-sizing: border-box !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          page-break-after: avoid !important;
          break-after: avoid !important;
        }
      }
    </style>
    <div style="max-width: 205mm; margin: 0 auto; background: #fff;">
      ${getStandardInvoiceBodyHTML(invoice, comp, salespersonName, printMeta)}
    </div>
  `
  document.body.appendChild(pContainer)

  return new Promise((resolve) => {
    let resolved = false
    const cleanup = () => {
      if (resolved) return
      resolved = true
      try {
        if (pContainer && pContainer.parentNode) {
          pContainer.parentNode.removeChild(pContainer)
        }
      } catch (e) {}
      resolve(true)
    }

    window.addEventListener('afterprint', cleanup, { once: true })
    setTimeout(() => {
      try {
        window.print()
      } catch (e) {
        cleanup()
      }
      setTimeout(cleanup, 2000)
    }, 150)
  })
}

export async function shareInvoicePDF(invoice, company, salespersonName) {
  return downloadInvoiceImage(invoice, company, salespersonName)
}
