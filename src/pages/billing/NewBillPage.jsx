import { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search, Plus, Minus, ShoppingCart, Trash2, UserPlus, User, Check, ArrowRight, ArrowLeft,
  IndianRupee, CreditCard, Clock, X, CloudOff, Landmark,
  Calculator as CalcIcon, Package, GitBranch, Printer, FileText, Download, RotateCcw,
  QrCode, Camera, Upload, Eye, FileCheck2, Image as ImageIcon, Lightbulb, AlertTriangle, Loader2
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getProducts, getCategories } from '../../services/productService'
import { getCustomers, createCustomer } from '../../services/customerService'
import { getBranches, getNextBranchInvoiceNumber } from '../../services/branchService'
import { createFinalizedInvoice } from '../../services/billingService'
import { getStockInventory } from '../../services/stockService'
import { saveDraftBill } from '../../utils/offlineDB'
import { syncPendingDrafts } from '../../utils/syncDrafts'
import {
  printThermalInvoice,
  printNormalInvoice,
  downloadThermalInvoiceImage,
  downloadInvoicePDF,
  getProductEntity,
  INVOICE_ENTITIES,
} from '../../utils/invoicePDF'
import { Button } from '../../components/common/Button'
import { Modal } from '../../components/common/Modal'
import { Input, Textarea } from '../../components/common/Form'
import { InlineLoader } from '../../components/common/Spinner'
import { useToast } from '../../components/common/Toast'
import { formatCurrency, getInitials } from '../../utils/format'
import { POSCalculator } from '../../components/common/POSCalculator'
import { useLanguage } from '../../context/LanguageContext'
import { useCompany } from '../../context/CompanyContext'
import nsLogo from '../../assets/ns-logo.png'

export function NewBillPage() {
  const { companyId, profile, branchId: authBranchId, branchName: authBranchName, branchCode: authBranchCode } = useAuth()
  const { company, companyLogo } = useCompany()
  const { t, lang } = useLanguage()
  const navigate = useNavigate()
  const toast = useToast()

  const displayBranch = profile?.branch_name || authBranchName || (profile?.branch_code === 'CBE' ? 'Coimbatore' : (profile?.branch_code === 'MDU' ? 'Madurai' : 'Coimbatore'))
  const displayCode = profile?.branch_code || authBranchCode || (displayBranch === 'Coimbatore' ? 'CBE' : (displayBranch === 'Madurai' ? 'MDU' : ''))
  const fixedBranchId = profile?.branch_id || authBranchId || (displayCode === 'CBE' ? 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf' : 'c9568dd2-9810-4b09-9917-438f6413d315')

  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [selectedCategory, setSelectedCategory] = useState('')
  const [customers, setCustomers] = useState([])
  const [branches, setBranches] = useState([])
  const [productSearch, setProductSearch] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [cart, setCart] = useState([])
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [showCustomerSearch, setShowCustomerSearch] = useState(false)
  const [showAddCustomer, setShowAddCustomer] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [upiProof, setUpiProof] = useState(null)
  const [chequeNo, setChequeNo] = useState('')
  const [chequeBank, setChequeBank] = useState('')
  const [chequeDate, setChequeDate] = useState(() => {
    const d = new Date()
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  })
  const [chequeProof, setChequeProof] = useState(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraTarget, setCameraTarget] = useState('upi') // 'upi' | 'cheque'
  const [previewProof, setPreviewProof] = useState(null)
  const [previewTitle, setPreviewTitle] = useState('')
  const [discountPercent, setDiscountPercent] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [calcOpen, setCalcOpen] = useState(false)
  const [billSuccessData, setBillSuccessData] = useState(null)
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [entityFilter, setEntityFilter] = useState('all') // 'all' | 'ns' | 'vermicelli' | 'pasta'
  const [entityConflictModal, setEntityConflictModal] = useState(null)
  const [billActionLoading, setBillActionLoading] = useState(null) // 'thermal_print' | 'thermal_download' | 'a4_print' | 'a4_download'

  const handleBillPrintThermal = async () => {
    if (billActionLoading || !billSuccessData) return
    setBillActionLoading('thermal_print')
    try {
      await printThermalInvoice(billSuccessData, company, profile?.full_name)
    } finally {
      setTimeout(() => setBillActionLoading(null), 1000)
    }
  }

  const handleBillDownloadThermal = async () => {
    if (billActionLoading || !billSuccessData) return
    setBillActionLoading('thermal_download')
    try {
      await downloadThermalInvoiceImage(billSuccessData, company, profile?.full_name)
    } finally {
      setTimeout(() => setBillActionLoading(null), 600)
    }
  }

  const handleBillPrintNormal = async () => {
    if (billActionLoading || !billSuccessData) return
    setBillActionLoading('a4_print')
    try {
      await printNormalInvoice(billSuccessData, company, profile?.full_name)
    } finally {
      setTimeout(() => setBillActionLoading(null), 1000)
    }
  }

  const handleBillDownloadA4 = async () => {
    if (billActionLoading || !billSuccessData) return
    setBillActionLoading('a4_download')
    try {
      await downloadInvoicePDF(billSuccessData, company, profile?.full_name)
    } finally {
      setTimeout(() => setBillActionLoading(null), 600)
    }
  }

  // Dedicated file & camera input refs outside label (prevents mobile Chrome double-click / activity death)
  const upiCameraInputRef = useRef(null)
  const upiFileInputRef = useRef(null)
  const chequeCameraInputRef = useRef(null)
  const chequeFileInputRef = useRef(null)

  // Memory-safe canvas image compression (prevents mobile Chrome low-memory tab crashes)
  const processImageFile = (file) => {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        return reject(new Error('Please select an image'))
      }
      const blobUrl = URL.createObjectURL(file)
      const img = new Image()
      img.onload = () => {
        URL.revokeObjectURL(blobUrl)
        const canvas = document.createElement('canvas')
        const MAX = 900
        let w = img.width
        let h = img.height
        if (w > h) {
          if (w > MAX) {
            h = Math.round((h * MAX) / w)
            w = MAX
          }
        } else {
          if (h > MAX) {
            w = Math.round((w * MAX) / h)
            h = MAX
          }
        }
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, w, h)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8)
        resolve(dataUrl)
      }
      img.onerror = (e) => {
        URL.revokeObjectURL(blobUrl)
        reject(e)
      }
      img.src = blobUrl
    })
  }

  const handleProofFileChange = async (e, target = 'upi') => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    try {
      const dataUrl = await processImageFile(file)
      if (target === 'cheque') {
        setChequeProof(dataUrl)
        toast.success(lang === 'ta' ? 'காசோலை படம் இணைக்கப்பட்டது' : 'Cheque photo attached')
      } else {
        setUpiProof(dataUrl)
        toast.success(lang === 'ta' ? 'UPI ரசீது படம் இணைக்கப்பட்டது' : 'UPI payment proof attached')
      }
    } catch (err) {
      toast.error(lang === 'ta' ? 'படத்தை ஏற்றுவதில் பிழை ஏற்பட்டது' : 'Failed to process image')
    }
  }

  const openCamera = (target = 'upi') => {
    setCameraTarget(target)
    setCameraActive(true)
  }

  const handleTriggerCamera = (target = 'upi') => {
    const isSecure = typeof window !== 'undefined' && (
      window.isSecureContext ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    )
    if (isSecure && navigator?.mediaDevices?.getUserMedia) {
      openCamera(target)
    } else {
      // Direct native camera trigger on local Wi-Fi HTTP (bypasses browser secure-context block)
      if (target === 'cheque') {
        chequeCameraInputRef.current?.click()
      } else {
        upiCameraInputRef.current?.click()
      }
    }
  }

  const handleTriggerUpload = (target = 'upi') => {
    if (target === 'cheque') {
      chequeFileInputRef.current?.click()
    } else {
      upiFileInputRef.current?.click()
    }
  }

  const handleCameraCapture = (dataUrl) => {
    if (cameraTarget === 'cheque') {
      setChequeProof(dataUrl)
      toast.success(lang === 'ta' ? 'காசோலை படம் எடுக்கப்பட்டது' : 'Cheque photo captured')
    } else {
      setUpiProof(dataUrl)
      toast.success(lang === 'ta' ? 'UPI ரசீது படம் எடுக்கப்பட்டது' : 'UPI proof captured')
    }
  }

  // Mobile active tab: 'products' | 'cart' (seamless for smartphones & counter tablets)
  const [mobileTab, setMobileTab] = useState('products')

  useEffect(() => {
    const handleOnline = () => { setIsOnline(true); syncPendingDrafts() }
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    async function load() {
      try {
        const [p, c, b, cats, stockData] = await Promise.all([
          getProducts(),
          getCustomers(companyId, '', fixedBranchId),
          getBranches(),
          getCategories(),
          getStockInventory({ branchId: fixedBranchId }).catch(() => ({ items: [] }))
        ])

        // Build product stock lookup for this salesperson branch
        const stockMap = {}
        if (stockData && Array.isArray(stockData.items)) {
          stockData.items.forEach((item) => {
            if (!item.branch_id || item.branch_id === fixedBranchId) {
              stockMap[item.product_id] = Number(item.quantity) || 0
            }
          })
        }

        // Attach stock to each active product
        const enriched = (p || []).map((prod) => {
          const qty = stockMap[prod.id] != null ? stockMap[prod.id] : (prod.stock_quantity != null ? Number(prod.stock_quantity) : 0)
          return {
            ...prod,
            stock_quantity: qty,
          }
        })

        // All active products are listed so salesperson can view and scroll the entire product catalog
        // Products with stock > 0 can be added to the bill
        // Products with stock <= 0 show as Out of Stock and are prevented from being billed
        setProducts(enriched.filter((x) => x.is_active))
        setCustomers(c || [])
        setBranches(b || [])
        setCategories(cats || [])
      } catch (err) {
        toast.error('Failed to load data')
      } finally {
        setLoading(false)
      }
    }
    load()

    // Real-time stock listener: re-sync immediately when branch admin updates stock or a bill is generated
    const handleStockUpdate = () => {
      load()
    }
    window.addEventListener('ns_stock_updated', handleStockUpdate)
    window.addEventListener('storage', handleStockUpdate)
    return () => {
      window.removeEventListener('ns_stock_updated', handleStockUpdate)
      window.removeEventListener('storage', handleStockUpdate)
    }
  }, [fixedBranchId, companyId])

  // Resolve the active cart entity (vermicelli, pasta, ns). All items in cart must match this!
  const currentCartEntity = useMemo(() => {
    if (cart.length === 0) return null
    return getProductEntity(cart[0])
  }, [cart])

  const filteredProducts = useMemo(() => {
    let list = products
    if (entityFilter !== 'all') {
      list = list.filter(p => getProductEntity(p) === entityFilter)
    }
    if (selectedCategory) {
      list = list.filter(p => p.category_id === selectedCategory)
    }
    if (!productSearch.trim()) return list
    const q = productSearch.toLowerCase().trim()
    return list.filter((p) =>
      p.name.toLowerCase().includes(q) ||
      (p.sku && p.sku.toLowerCase().includes(q)) ||
      (p.barcode && p.barcode.includes(q))
    )
  }, [products, productSearch, selectedCategory, entityFilter])

  const filteredCustomers = useMemo(() => {
    // Strictly isolate customers to this branch or general walk-in
    const branchCustomers = customers.filter(c => {
      if (c.branch_code && displayCode && c.branch_code !== displayCode) return false
      if (c.branch_id && fixedBranchId && c.branch_id !== fixedBranchId && c.branch_code !== displayCode) return false
      return true
    })
    if (!customerSearch.trim()) return branchCustomers.slice(0, 15)
    const q = customerSearch.toLowerCase().trim()
    return branchCustomers.filter((c) =>
      c.name.toLowerCase().includes(q) ||
      (c.phone && c.phone.includes(q))
    ).slice(0, 15)
  }, [customers, customerSearch, fixedBranchId, displayCode])

  const addToCart = (product) => {
    const availableStock = product.stock_quantity != null ? Number(product.stock_quantity) : 0
    if (availableStock <= 0) {
      toast.error(
        lang === 'ta'
          ? `${product.name} கையிருப்பில் இல்லை!`
          : `${product.name} is Out of Stock!`
      )
      return
    }

    const incomingEntity = getProductEntity(product)

    // Strictly enforce separate billing for Vermicelli, Pasta, and NS Asafoetida
    if (cart.length > 0) {
      const activeEntity = getProductEntity(cart[0])
      if (incomingEntity !== activeEntity) {
        setEntityConflictModal({
          incomingProduct: product,
          currentEntity: activeEntity,
          incomingEntity,
        })
        return
      }
    }

    setCart((prev) => {
      const existing = prev.find((c) => c.productId === product.id)
      if (existing) {
        if (existing.quantity >= availableStock) {
          toast.warning(
            lang === 'ta'
              ? `அதிகபட்ச இருப்பு ${availableStock} மட்டுமே உள்ளது!`
              : `Only ${availableStock} units available in stock!`
          )
          return prev
        }
        return prev.map((c) => c.productId === product.id ? { ...c, quantity: c.quantity + 1 } : c)
      }
      return [...prev, {
        productId: product.id,
        productName: product.name,
        sku: product.sku || '',
        hsnCode: product.hsn_code || (incomingEntity === 'ns' ? '0910' : (incomingEntity === 'pasta' ? '190230' : '1902')),
        unitPrice: Number(product.price),
        quantity: 1,
        gstPercentage: (product.gst_percentage !== undefined && product.gst_percentage !== null && !isNaN(product.gst_percentage))
          ? Number(product.gst_percentage)
          : 0,
        discountAmount: 0,
        unit: product.unit,
        billing_entity: incomingEntity,
        stock_quantity: availableStock,
      }]
    })
  }

  const updateQuantity = (productId, delta) => {
    const prod = products.find(p => p.id === productId)
    const availableStock = prod?.stock_quantity != null ? Number(prod.stock_quantity) : 99999
    setCart((prev) => prev.map((c) => {
      if (c.productId !== productId) return c
      const newQty = c.quantity + delta
      if (delta > 0 && newQty > availableStock) {
        toast.warning(
          lang === 'ta'
            ? `அதிகபட்ச இருப்பு ${availableStock} மட்டுமே உள்ளது!`
            : `Only ${availableStock} units available in stock!`
        )
        return c
      }
      return { ...c, quantity: Math.max(1, newQty) }
    }))
  }

  const setQuantity = (productId, qty) => {
    const prod = products.find(p => p.id === productId)
    const availableStock = prod?.stock_quantity != null ? Number(prod.stock_quantity) : 99999
    const requested = Math.max(1, Number(qty) || 1)
    if (requested > availableStock) {
      toast.warning(
        lang === 'ta'
          ? `அதிகபட்ச இருப்பு ${availableStock} மட்டுமே உள்ளது!`
          : `Only ${availableStock} units available in stock!`
      )
    }
    const finalQty = Math.min(requested, availableStock)
    setCart((prev) => prev.map((c) => c.productId === productId ? { ...c, quantity: Math.max(1, finalQty) } : c))
  }

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((c) => c.productId !== productId))
  }

  const handleReduceOrRemoveFromCard = (e, productId) => {
    e.stopPropagation()
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === productId)
      if (!existing) return prev
      if (existing.quantity <= 1) {
        return prev.filter((c) => c.productId !== productId)
      }
      return prev.map((c) => c.productId === productId ? { ...c, quantity: c.quantity - 1 } : c)
    })
  }

  const clearCart = () => {
    if (cart.length === 0) return
    setCart([])
    setDiscountPercent(0)
  }

  const calculations = useMemo(() => {
    const totalItems = cart.reduce((s, c) => s + c.quantity, 0)
    const subtotal = cart.reduce((s, c) => s + (c.unitPrice * c.quantity), 0)
    const itemGST = cart.reduce((s, c) => {
      const lineTotal = c.unitPrice * c.quantity - (c.discountAmount || 0)
      return s + (lineTotal * (c.gstPercentage || 0) / 100)
    }, 0)
    const itemDiscount = cart.reduce((s, c) => s + (c.discountAmount || 0), 0)
    const pct = Math.min(100, Math.max(0, Number(discountPercent) || 0))
    const extraDiscountAmount = Math.round(((subtotal * pct) / 100) * 100) / 100
    const totalDiscount = itemDiscount + extraDiscountAmount
    const grandTotal = Math.round(Math.max(0, subtotal - totalDiscount + itemGST))
    return { totalItems, subtotal, itemGST, itemDiscount, extraDiscountAmount, totalDiscount, grandTotal }
  }, [cart, discountPercent])

  // If discount is applied, immediately hide and reset Credit (Pay Later)
  useEffect(() => {
    if (calculations.totalDiscount > 0 && (paymentMethod === 'pay_later' || paymentMethod === 'credit')) {
      setPaymentMethod('cash')
    }
  }, [calculations.totalDiscount, paymentMethod])

  const handleCreateCustomer = async (data) => {
    try {
      const created = await createCustomer({
        ...data,
        company_id: companyId,
        branch_id: fixedBranchId,
        branch_name: displayBranch,
        branch_code: displayCode
      })
      setCustomers((prev) => [created, ...prev])
      setSelectedCustomer(created)
      setShowAddCustomer(false)
      toast.success(lang === 'ta' ? 'வாடிக்கையாளர் சேர்க்கப்பட்டார்' : 'Customer added successfully')
    } catch (err) {
      toast.error('Failed to add customer')
    }
  }

  const isBranchAdmin = profile?.role === 'branch_admin'
  const isCompanyAdmin = profile?.role === 'company_admin' || profile?.role === 'super_admin'
  const isSalesperson = profile?.role === 'billing_operator' || (!isBranchAdmin && !isCompanyAdmin)
  const historyPath = isBranchAdmin ? '/branch/bills' : '/billing/history'
  const homePath = isBranchAdmin ? '/branch' : '/billing'

  const buildItems = () => {
    return cart.map((c) => {
      const lineSubtotal = (c.unitPrice * c.quantity) - (c.discountAmount || 0)
      const gstAmt = (lineSubtotal * (c.gstPercentage || 0)) / 100
      const lineTotal = lineSubtotal + gstAmt
      return {
        product_id: c.productId,
        product_name: c.productName,
        sku: c.sku || '',
        hsn_code: c.hsnCode || (c.billing_entity === 'ns' ? '0910' : (c.billing_entity === 'pasta' ? '190230' : '1902')),
        quantity: c.quantity,
        unit_price: c.unitPrice,
        discount_amount: c.discountAmount || 0,
        gst_percentage: c.gstPercentage || 0,
        subtotal: Math.round(lineSubtotal * 100) / 100,
        gst_amount: Math.round(gstAmt * 100) / 100,
        total: Math.round(lineTotal * 100) / 100,
      }
    })
  }

  // Fast 1-Click Generate Bill (Zero Complex Modals)
  const handleGenerateBill = async () => {
    if (cart.length === 0) {
      toast.error(lang === 'ta' ? 'தயவுசெய்து பொருள்களைச் சேர்க்கவும்' : 'Add at least one product to bill')
      return
    }

    // 1. Mandatory Customer Details for ALL bills
    if (!selectedCustomer?.id && !selectedCustomer?.name) {
      toast.error(
        lang === 'ta'
          ? 'பில் உருவாக்க வாடிக்கையாளர் விவரம் கட்டாயம்!'
          : 'Customer details are mandatory to generate a bill!'
      )
      setShowCustomerSearch(true)
      return
    }

    // 2. If discount is applied, Credit option is strictly forbidden
    if ((paymentMethod === 'pay_later' || paymentMethod === 'credit') && calculations.totalDiscount > 0) {
      toast.error(
        lang === 'ta'
          ? 'தள்ளுபடி வழங்கப்பட்டுள்ளதால் கடன் பில் போட முடியாது!'
          : 'Credit option is not available when discount is applied!'
      )
      setPaymentMethod('cash')
      return
    }

    // 3. Cheque: Photo proof only, no typing!
    if (paymentMethod === 'cheque' && !chequeProof) {
      toast.error(
        lang === 'ta'
          ? 'காசோலை புகைப்படத்தை கட்டாயம் இணைக்கவும்!'
          : 'Cheque photo proof is mandatory! Please snap or upload cheque photo.'
      )
      return
    }

    // 4. UPI: Photo proof only, no typing!
    if (paymentMethod === 'upi' && !upiProof) {
      toast.error(
        lang === 'ta'
          ? 'UPI ரசீது புகைப்படத்தை கட்டாயம் இணைக்கவும்!'
          : 'UPI payment proof screenshot is mandatory! Please upload payment screenshot.'
      )
      return
    }

    setSubmitting(true)

    const activeBranchId = fixedBranchId
    const currentBranch = branches.find(b => b.id === activeBranchId) || {
      id: fixedBranchId,
      name: displayBranch,
      code: displayCode
    }

    const activeEntity = currentCartEntity || 'ns'

    // Generate custom sequential invoice number based on branch settings for activeEntity (ns, vermicelli, pasta)
    let customInvoiceNum = null
    try {
      customInvoiceNum = getNextBranchInvoiceNumber(currentBranch?.id || fixedBranchId, {
        code: currentBranch?.code || displayCode,
        name: currentBranch?.name || displayBranch
      }, activeEntity)
    } catch (err) {
      console.warn('Could not generate branch custom invoice number:', err)
    }

    let notes = null
    let proofUrl = null
    if (paymentMethod === 'upi' && upiProof) {
      notes = `[UPI_PROOF:${upiProof}]`
      proofUrl = upiProof
    } else if (paymentMethod === 'cheque' && chequeProof) {
      notes = `[CHEQUE_PROOF:${chequeProof}]`
      proofUrl = chequeProof
    }

    const invoiceData = {
      customInvoiceNumber: customInvoiceNum,
      billing_entity: activeEntity,
      billingEntity: activeEntity,
      branchId: currentBranch?.id || fixedBranchId || 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf',
      branchName: currentBranch?.name || displayBranch || 'Coimbatore',
      branch_id: currentBranch?.id || fixedBranchId || 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf',
      branch_name: currentBranch?.name || displayBranch || 'Coimbatore',
      customerId: selectedCustomer?.id || null,
      customerName: selectedCustomer?.name || 'Customer',
      customerPhone: selectedCustomer?.phone || null,
      customerAddress: selectedCustomer?.address || null,
      customerGstin: selectedCustomer?.gst_number || null,
      salespersonId: profile?.id,
      salespersonName: profile?.full_name || 'Sales Staff',
      subtotal: calculations.subtotal,
      discountAmount: calculations.totalDiscount,
      taxableAmount: calculations.subtotal - calculations.totalDiscount,
      gstAmount: calculations.itemGST,
      grandTotal: calculations.grandTotal,
      paymentMethod: (paymentMethod === 'pay_later' || paymentMethod === 'credit') ? 'credit' : paymentMethod,
      paymentStatus: (paymentMethod === 'pay_later' || paymentMethod === 'credit') ? 'pending' : 'paid',
      notes: notes,
      chequeNumber: null,
      chequeBank: null,
      chequeDate: null,
      items: buildItems(),
    }

    if (!isOnline) {
      try {
        await saveDraftBill(invoiceData)
        toast.info(lang === 'ta' ? 'பில் ஆஃப்லைனில் சேமிக்கப்பட்டது' : 'Bill saved offline. It will sync automatically.')
        setSubmitting(false)
        navigate(homePath)
      } catch (err) {
        toast.error('Failed to save offline draft')
        setSubmitting(false)
      }
      return
    }

    try {
      const result = await createFinalizedInvoice(invoiceData)
      if (result?.invoice_id) {
        toast.success(`Invoice ${result.invoice_number} created!`)
        setBillSuccessData({
          ...invoiceData,
          id: result.invoice_id,
          invoice_number: result.invoice_number,
          created_at: result.created_at || new Date().toISOString(),
          customer_name: invoiceData.customerName,
          customer_phone: invoiceData.customerPhone,
          customer_address: invoiceData.customerAddress,
          grand_total: invoiceData.grandTotal,
          subtotal: invoiceData.subtotal,
          discount_amount: invoiceData.discountAmount,
          gst_amount: invoiceData.gstAmount,
          payment_method: invoiceData.paymentMethod,
          payment_status: invoiceData.paymentStatus,
          payment_proof_url: proofUrl,
          cheque_number: chequeNo.trim() || null,
          cheque_bank: chequeBank.trim() || null,
          cheque_date: chequeDate || null,
          notes: invoiceData.notes,
          branch_name: invoiceData.branchName,
          salesperson_name: invoiceData.salespersonName,
          items: invoiceData.items
        })
        setUpiProof(null)
        setChequeProof(null)
        setChequeNo('')
        setChequeBank('')
        setCart([])
        setSelectedCustomer(null)
        setDiscountPercent(0)
        setMobileTab('products')
      }
    } catch (err) {
      if (!navigator.onLine) {
        try {
          await saveDraftBill(invoiceData)
          toast.info('Bill saved offline due to connection loss.')
          navigate(homePath)
        } catch {
          toast.error('Failed to create bill. Please try again.')
        }
      } else {
        toast.error(err.message || 'Failed to create bill')
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <InlineLoader message={lang === 'ta' ? 'தயாரிப்புகள் ஏற்றப்படுகின்றன...' : 'Loading products...'} />

  return (
    <div className="space-y-3.5 max-w-7xl mx-auto pb-24 lg:pb-8">
      {/* Top Header Card (Desktop & Tablet) */}
      <div className="hidden sm:flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-2xl border-l-4 border-l-[#D31018] border border-gray-200 shadow-sm">
        <div className="flex items-center gap-3">
          <img src={companyLogo} alt="NS Logo" className="w-9 h-9 sm:w-10 sm:h-10 object-contain shrink-0" />
          <div>
            <h2 className="text-base sm:text-lg font-black text-[#0B3B82] flex items-center gap-2">
              <span>{company?.brand_name || t('pos_terminal_title')}</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-[#D31018] border border-red-200">
                {displayBranch} {displayCode && `(${displayCode})`}
              </span>
            </h2>
            <p className="text-xs text-gray-500">{t('pos_terminal_sub')}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCalcOpen(true)}
            className="px-3 py-1.5 bg-[#0B3B82] hover:bg-[#072B63] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            title="Open Calculator"
          >
            <CalcIcon className="w-3.5 h-3.5 text-amber-300" />
            <span>{t('btn_calculator')}</span>
          </button>

          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-black text-[#0B3B82]">
            <GitBranch className="w-3.5 h-3.5 text-[#D31018]" />
            <span>{displayBranch}</span>
            <span className="text-[10px] font-bold text-gray-400">({lang === 'ta' ? 'கிளை' : 'Branch'})</span>
          </div>

          {!isOnline && (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 px-2.5 py-1.5 rounded-lg border border-amber-200">
              <CloudOff className="w-3.5 h-3.5" />
              <span>{t('status_offline')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Tab Switcher (Visible only on Mobile screens < md) */}
      <div className="md:hidden grid grid-cols-2 gap-2 bg-gray-200/80 p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => setMobileTab('products')}
          className={`py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            mobileTab === 'products'
              ? 'bg-white text-[#0B3B82] shadow-sm'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Package className="w-4 h-4 text-[#D31018]" />
          <span>{lang === 'ta' ? 'பொருட்கள்' : 'Products'} ({filteredProducts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('cart')}
          className={`py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            mobileTab === 'cart'
              ? 'bg-[#D31018] text-white shadow-sm'
              : 'text-gray-700 hover:text-gray-900'
          }`}
        >
          <ShoppingCart className="w-4 h-4" />
          <span>{lang === 'ta' ? 'கூடை' : 'Cart'} ({calculations.totalItems})</span>
          {calculations.grandTotal > 0 && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ml-1 ${
              mobileTab === 'cart' ? 'bg-white/25 text-white' : 'bg-red-100 text-[#D31018]'
            }`}>
              {formatCurrency(calculations.grandTotal, 0)}
            </span>
          )}
        </button>
      </div>

      {/* 1. Full-Width Single Card: Products & Categories Dropdown in SAME LINE (Equal sizes, straight alignment) */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs p-2 sm:p-2.5 w-full flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        {/* Left: 4 Entity Buttons with IDENTICAL SIZES (Equal Widths & Exact Height) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 flex-1 min-w-0">
          {[
            { id: 'all', label: lang === 'ta' ? 'அனைத்து பொருட்கள்' : 'All Products', icon: '📦' },
            { id: 'ns', label: lang === 'ta' ? 'என்.எஸ் பெருங்காயம்' : 'NS Asafoetida', icon: '⭐' },
            { id: 'vermicelli', label: lang === 'ta' ? 'சேமியா' : 'Vermicelli', icon: '🌾' },
            { id: 'pasta', label: lang === 'ta' ? 'பாஸ்தா' : 'Pasta', icon: '🍝' },
          ].map(tab => {
            const isSelected = entityFilter === tab.id
            const isCartActive = currentCartEntity === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEntityFilter(tab.id)}
                className={`h-10 px-2 sm:px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer text-center w-full min-w-0 ${
                  isSelected
                    ? 'bg-[#0B3B82] text-white shadow-xs'
                    : isCartActive
                      ? 'bg-amber-100 text-amber-900 border-2 border-amber-400 font-black'
                      : 'bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100'
                }`}
              >
                <span className="text-sm shrink-0">{tab.icon}</span>
                <span className="truncate">{tab.label}</span>
                {isCartActive && (
                  <span className="text-[9px] bg-amber-500 text-white px-1.5 py-0.2 rounded-full uppercase shrink-0">
                    {lang === 'ta' ? 'நடப்பு' : 'Active'}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Right: Categories Dropdown matching EXACT height and straight alignment */}
        {categories.length > 0 && (
          <div className="shrink-0 w-full sm:w-48">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full h-10 px-3 py-2 rounded-xl text-xs font-bold bg-gray-50 text-gray-800 border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#0B3B82] shadow-2xs cursor-pointer truncate"
              title={lang === 'ta' ? 'பிரிவு வாரியாக வடிகட்டவும்' : 'Filter by Category'}
            >
              <option value="">{lang === 'ta' ? 'அனைத்துப் பிரிவுகள்' : 'All Categories'}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 2. Row Below: Left Side Search, Right Side Customer Add Button Card */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3 items-center w-full">
        {/* Left Side: Product Search Box (7 cols on tablet/desktop) */}
        <div className={`relative ${mobileTab === 'cart' ? 'hidden md:block md:col-span-7' : 'md:col-span-7'}`}>
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            placeholder={lang === 'ta' ? 'பொருளின் பெயர், SKU தேடவும்...' : 'Search products by name, SKU, or barcode...'}
            className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82] bg-white shadow-2xs h-[46px]"
          />
          {productSearch && (
            <button
              type="button"
              onClick={() => setProductSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Right Side: Customer Add Button Card in NEAT BLUE THEME (NO RED COLOR) */}
        <div className={`md:col-span-5 ${mobileTab === 'products' ? 'hidden md:block' : ''}`}>
          <div className={`flex items-center gap-2 p-1.5 px-3 rounded-xl border transition-all h-[46px] ${
            selectedCustomer
              ? 'bg-white border-blue-200 shadow-2xs hover:border-[#0B3B82]/50'
              : 'bg-blue-50/70 border border-blue-200 shadow-2xs hover:border-[#0B3B82]/60'
          }`}>
            <button
              type="button"
              onClick={() => setShowCustomerSearch(true)}
              className="flex-1 flex items-center gap-2.5 text-left cursor-pointer min-w-0"
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black shrink-0 border ${
                selectedCustomer
                  ? 'bg-blue-100 text-[#0B3B82] border-blue-200'
                  : 'bg-white text-[#0B3B82] border-blue-200 shadow-2xs'
              }`}>
                {selectedCustomer ? getInitials(selectedCustomer.name) : <User className="w-4 h-4 text-[#0B3B82]" />}
              </div>
              <div className="flex-1 min-w-0">
                {selectedCustomer ? (
                  <>
                    <p className="text-xs sm:text-sm font-black text-gray-900 truncate leading-tight">{selectedCustomer.name}</p>
                    <p className="text-[10px] text-gray-500 font-bold truncate leading-tight">{selectedCustomer.phone || (lang === 'ta' ? 'தொலைபேசி எண் இல்லை' : 'No phone')}</p>
                  </>
                ) : (
                  <>
                    <p className="text-xs sm:text-sm font-black text-[#0B3B82] flex items-center gap-1.5 leading-tight">
                      <User className="w-3.5 h-3.5 text-[#0B3B82] shrink-0" />
                      <span>{lang === 'ta' ? 'வாடிக்கையாளர் விவரம் *' : 'Customer Details *'}</span>
                    </p>
                    <p className="text-[9px] text-blue-700 font-bold leading-tight">
                      {lang === 'ta' ? 'பில் உருவாக்க வாடிக்கையாளரைத் தேர்வு செய்யவும்' : 'Tap to select or add customer'}
                    </p>
                  </>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setShowCustomerSearch(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-black shrink-0 transition-colors cursor-pointer shadow-2xs ${
                selectedCustomer
                  ? 'border border-blue-200 text-[#0B3B82] hover:bg-blue-50 bg-white'
                  : 'bg-[#0B3B82] text-white hover:bg-[#072B63] border border-[#0B3B82]'
              }`}
            >
              {selectedCustomer ? (lang === 'ta' ? 'மாற்று' : 'Change') : (lang === 'ta' ? '+ சேர்க்க' : '+ Add')}
            </button>
          </div>
        </div>
      </div>

      {/* Main Billing Grid: 7 Cols Products, 5 Cols Cart on Tablet & Desktop; Tabbed on Mobile */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 lg:gap-4 items-start">
        {/* Left Column: Product Cards */}
        <div className={`space-y-3 ${mobileTab === 'cart' ? 'hidden md:block md:col-span-7' : 'md:col-span-7'}`}>

          {/* Product Items Grid (Natural page scroll, no nested scrollbar trap, clean mobile & desktop flow) */}
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3.5 p-1 pr-1.5 pb-28 touch-pan-y">
            {filteredProducts.length === 0 ? (
              <div className="col-span-2 bg-white p-8 rounded-2xl border border-gray-200 text-center">
                <Package className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-gray-500">{t('no_products_found')}</p>
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch('')}
                    className="mt-2 text-xs font-bold text-[#0B3B82] hover:underline"
                  >
                    {lang === 'ta' ? 'தேடலை அழிக்கவும்' : 'Clear search'}
                  </button>
                )}
              </div>
            ) : (
              filteredProducts.map((p) => {
                const inCart = cart.find((c) => c.productId === p.id)
                const pEntity = getProductEntity(p)
                const isMismatch = currentCartEntity && currentCartEntity !== pEntity
                const isOutOfStock = p.stock_quantity != null && Number(p.stock_quantity) <= 0
                const basePrice = Number(p.price) || 0
                const gstPct = Number(p.gst_percentage) || 0
                const finalPrice = Math.round(basePrice * (1 + gstPct / 100))

                return (
                  <div
                    key={p.id}
                    onClick={() => addToCart(p)}
                    className={`group relative flex flex-col justify-between p-2.5 sm:p-3 rounded-2xl border transition-all duration-150 select-none active:scale-[0.97] touch-pan-y ${
                      isOutOfStock
                        ? 'border-gray-200 bg-gray-50/70 opacity-60 cursor-not-allowed'
                        : inCart
                          ? 'border-[#D31018] bg-red-50/40 shadow-sm ring-2 ring-[#D31018]/40 cursor-pointer'
                          : isMismatch
                            ? 'border-gray-200 bg-white opacity-70 hover:opacity-100 hover:border-amber-300 cursor-pointer'
                            : 'border-gray-200 bg-white hover:border-[#0B3B82]/40 hover:shadow-md cursor-pointer'
                    }`}
                  >
                    {/* Top Row: Left = Count Badge or Entity Pill, Right = Minus/Cross Button */}
                    <div className="flex items-center justify-between min-h-[26px] mb-1 gap-1">
                      {inCart ? (
                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-[#D31018] text-white font-black text-[11px] shadow-2xs animate-in zoom-in-75 duration-150">
                          {inCart.quantity}x
                        </span>
                      ) : (
                        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-md border ${
                          pEntity === 'vermicelli'
                            ? 'bg-amber-50 text-amber-900 border-amber-200'
                            : pEntity === 'pasta'
                              ? 'bg-orange-50 text-orange-900 border-orange-200'
                              : 'bg-blue-50 text-[#0B3B82] border-blue-200'
                        }`}>
                          {pEntity === 'vermicelli' ? '🌾 Vermicelli' : pEntity === 'pasta' ? '🍝 Pasta' : '⭐ NS'}
                        </span>
                      )}

                      {inCart && (
                        <button
                          type="button"
                          onClick={(e) => handleReduceOrRemoveFromCard(e, p.id)}
                          className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white hover:bg-red-600 text-red-600 hover:text-white border border-red-200 flex items-center justify-center shadow-xs active:scale-90 transition-all cursor-pointer z-10"
                          title={inCart.quantity === 1 ? (lang === 'ta' ? 'நீக்கு' : 'Remove') : (lang === 'ta' ? 'ஒன்றைக் குறை' : 'Reduce 1')}
                          aria-label="Reduce or remove product"
                        >
                          {inCart.quantity === 1 ? (
                            <X className="w-3.5 h-3.5 stroke-[3]" />
                          ) : (
                            <Minus className="w-3.5 h-3.5 stroke-[3]" />
                          )}
                        </button>
                      )}
                    </div>

                    {/* Main Product Image */}
                    <div className="w-full aspect-square max-h-24 sm:max-h-28 rounded-xl bg-gray-50 flex items-center justify-center overflow-hidden mb-2 p-1.5 border border-gray-100">
                      {p.image_url ? (
                        <img
                          src={p.image_url}
                          alt={p.name}
                          className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-105"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-gray-300">
                          <Package className="w-8 h-8 text-[#0B3B82]/40" />
                          <span className="text-[9px] font-bold text-gray-400 mt-0.5">NS</span>
                        </div>
                      )}
                    </div>

                    {/* Product Name & Amount */}
                    <div className="space-y-1">
                      <h3
                        className="text-xs sm:text-sm font-bold text-gray-900 line-clamp-2 leading-tight min-h-[2rem]"
                        title={p.name}
                      >
                        {p.name}
                      </h3>

                      <div className="flex items-baseline justify-between pt-0.5">
                        <span className="text-sm sm:text-base font-black text-[#D31018]">
                          {formatCurrency(basePrice, basePrice % 1 === 0 ? 0 : 2)}
                        </span>
                        {gstPct > 0 && (
                          <span className="text-[10px] text-gray-500 font-bold">
                            +{gstPct}% GST
                          </span>
                        )}
                      </div>

                      {/* Stock availability indicator */}
                      <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-gray-100">
                        <span className="text-gray-500 font-medium text-[10px] truncate max-w-[80px]">
                          {p.sku || p.unit || ''}
                        </span>
                        {isOutOfStock ? (
                          <span className="inline-flex items-center gap-1 font-bold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded-md text-[10px] shadow-2xs">
                            <span>{lang === 'ta' ? 'கையிருப்பில் இல்லை' : 'Out of stock'}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 rounded-md text-[10px] shadow-2xs">
                            <Package className="w-3 h-3 text-emerald-600 inline shrink-0" />
                            <span>{p.stock_quantity} {lang === 'ta' ? 'இருப்பு' : 'in stock'}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Right Column: Cart, Customer & Checkout */}
        <div className={`space-y-3 pb-24 md:pb-6 md:sticky md:top-3 pr-1 touch-pan-y ${mobileTab === 'products' ? 'hidden md:block md:col-span-5' : 'md:col-span-5'}`} style={{ WebkitOverflowScrolling: 'touch' }}>
          {/* Cart Items List Card */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            {/* Active Billing Entity Banner */}
            {currentCartEntity && (
              <div className={`p-2.5 px-3 border-b flex items-center justify-between gap-2 ${
                currentCartEntity === 'vermicelli'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : currentCartEntity === 'pasta'
                    ? 'bg-orange-50 border-orange-200 text-orange-950'
                    : 'bg-blue-50 border-blue-200 text-[#0B3B82]'
              }`}>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-base shrink-0">
                    {currentCartEntity === 'vermicelli' ? '🌾' : currentCartEntity === 'pasta' ? '🍝' : '⭐'}
                  </span>
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider block opacity-75">
                      {lang === 'ta' ? 'பில்லிங் நிறுவனம்' : 'Billing Company'}
                    </span>
                    <span className="text-xs font-black truncate block">
                      {INVOICE_ENTITIES[currentCartEntity]?.name}
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/90 border border-current shrink-0">
                  {INVOICE_ENTITIES[currentCartEntity]?.numberPrefixMode === 'cbe' ? (lang === 'ta' ? 'CBE முன்னொட்டு' : 'CBE Prefix') : (lang === 'ta' ? 'சாதாரண எண்' : 'Normal Number')}
                </span>
              </div>
            )}

            <div className="p-3 border-b border-gray-100 flex items-center justify-between gap-2 bg-gray-50/60">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#D31018]" />
                <span className="text-xs font-black text-gray-900 uppercase tracking-wide">
                  {lang === 'ta' ? 'கூடை பொருட்கள்' : 'Cart Items'} ({calculations.totalItems})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileTab('products')
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  className="md:hidden px-2.5 py-1 rounded-lg bg-[#0B3B82] hover:bg-[#072B63] text-white text-[11px] font-black flex items-center gap-1 shadow-2xs active:scale-95 transition-all cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{lang === 'ta' ? 'மேலும் சேர்' : 'Add More'}</span>
                </button>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-xs text-red-600 hover:text-red-800 font-bold flex items-center gap-1 cursor-pointer"
                    title="Clear Cart"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{lang === 'ta' ? 'அழி' : 'Clear'}</span>
                  </button>
                )}
              </div>
            </div>

            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
                <div className="w-12 h-12 rounded-full bg-red-50 text-[#D31018] flex items-center justify-center mb-2">
                  <ShoppingCart className="w-6 h-6 stroke-[1.5]" />
                </div>
                <p className="text-xs font-bold text-gray-700">
                  {lang === 'ta' ? 'கூடை காலியாக உள்ளது' : 'Cart is empty'}
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {lang === 'ta' ? 'பொருட்களைத் தேர்வு செய்து பில் போடவும்' : 'Tap any product to add to cart'}
                </p>
                {mobileTab === 'cart' && (
                  <button
                    type="button"
                    onClick={() => setMobileTab('products')}
                    className="md:hidden mt-3 px-3 py-1.5 rounded-xl bg-[#0B3B82] text-white text-xs font-bold cursor-pointer"
                  >
                    {lang === 'ta' ? 'பொருட்கள் பட்டியல் காண்க' : 'Browse Products'}
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-gray-100 max-h-[35vh] sm:max-h-[40vh] overflow-y-auto pr-1 touch-pan-y" style={{ WebkitOverflowScrolling: 'touch' }}>
                {cart.map((item) => {
                  const lineTotal = item.unitPrice * item.quantity
                  return (
                    <div key={item.productId} className="p-3">
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-gray-900 truncate">{item.productName}</p>
                          <p className="text-[11px] text-gray-400">{formatCurrency(item.unitPrice)} each</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId)}
                          className="text-gray-400 hover:text-red-600 p-1 transition-colors cursor-pointer"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.productId, -1)}
                            className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 flex items-center justify-center font-black active:scale-90 transition-all cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) => setQuantity(item.productId, e.target.value)}
                            className="w-12 text-center text-xs font-black border border-gray-200 rounded-lg py-1 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.productId, 1)}
                            className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 flex items-center justify-center font-black active:scale-90 transition-all cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="text-xs sm:text-sm font-black text-gray-900">
                          {formatCurrency(lineTotal)}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Checkout Controls (Discount, Payment Mode, Totals) */}
          {cart.length > 0 && (
            <>
              {/* Extra Discount in Percentage (%) */}
              <div className="bg-white p-3 rounded-2xl border border-gray-200 shadow-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <label className="text-xs font-bold text-gray-800 block">
                      {lang === 'ta' ? 'கூடுதல் தள்ளுபடி (%)' : 'Extra Discount (%)'}
                    </label>
                    {calculations.extraDiscountAmount > 0 && (
                      <span className="text-[10px] text-red-600 font-bold block mt-0.5">
                        - {formatCurrency(calculations.extraDiscountAmount)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {/* Quick percentage chips */}
                    {[2, 3, 5, 10].map(p => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setDiscountPercent(p)}
                        className={`px-1.5 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                          Number(discountPercent) === p
                            ? 'bg-[#0B3B82] text-white shadow-2xs'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {p}%
                      </button>
                    ))}
                    <div className="relative w-20">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={discountPercent || ''}
                        onChange={(e) => {
                          const val = e.target.value
                          if (val === '' || /^\d*\.?\d*$/.test(val)) {
                            const num = Number(val) || 0
                            if (num <= 100) {
                              setDiscountPercent(val)
                            }
                          }
                        }}
                        placeholder="0"
                        className="w-full pl-2 pr-6 py-1.5 text-right rounded-xl border border-gray-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#0B3B82]/30 focus:border-[#0B3B82] bg-white"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400 pointer-events-none">
                        %
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="bg-white p-3 rounded-2xl border border-gray-200 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-gray-700">
                    {t('payment_method')}
                  </label>
                  {calculations.totalDiscount > 0 && (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                      {lang === 'ta' ? 'தள்ளுபடி உள்ளது • கடன் இல்லை' : 'Discount Applied • No Credit'}
                    </span>
                  )}
                </div>
                <div className={`grid gap-2 ${calculations.totalDiscount > 0 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'}`}>
                  {[
                    {
                      value: 'cash',
                      icon: IndianRupee,
                      primary: lang === 'ta' ? 'ரொக்கம்' : 'Cash',
                      secondary: lang === 'ta' ? '(Cash)' : null,
                    },
                    {
                      value: 'upi',
                      icon: QrCode,
                      primary: lang === 'ta' ? 'யூபிஐ' : 'UPI / QR',
                      secondary: lang === 'ta' ? '(UPI / QR)' : null,
                    },
                    {
                      value: 'neft',
                      icon: Landmark,
                      primary: lang === 'ta' ? 'வங்கி' : 'NEFT / Bank',
                      secondary: lang === 'ta' ? '(NEFT)' : null,
                    },
                    {
                      value: 'cheque',
                      icon: FileCheck2,
                      primary: lang === 'ta' ? 'காசோலை' : 'Cheque',
                      secondary: lang === 'ta' ? '(Cheque)' : null,
                    },
                    ...(calculations.totalDiscount > 0
                      ? []
                      : [
                          {
                            value: 'pay_later',
                            icon: Clock,
                            primary: lang === 'ta' ? 'கடன்' : 'Credit',
                            secondary: lang === 'ta' ? '(Credit)' : null,
                          },
                        ]),
                  ].map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(m.value)
                        if (!selectedCustomer) {
                          setShowCustomerSearch(true)
                        }
                      }}
                      className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border-2 transition-all cursor-pointer min-h-[64px] ${
                        paymentMethod === m.value
                          ? 'border-[#0B3B82] bg-blue-50/70 text-[#0B3B82] font-black shadow-xs ring-2 ring-[#0B3B82]/10'
                          : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <m.icon className="w-4 h-4 sm:w-5 sm:h-5 text-current shrink-0" />
                      <div className="flex flex-col items-center leading-tight">
                        <span className="text-[11px] sm:text-xs font-black text-center">{m.primary}</span>
                        {m.secondary && (
                          <span className="text-[9px] sm:text-[10px] text-gray-500 font-bold text-center mt-0.5">{m.secondary}</span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Dedicated Hidden Inputs Outside Any Label (Prevents Android Chrome Double-Click & Low-Memory Crash) */}
                <input
                  ref={upiCameraInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={(e) => handleProofFileChange(e, 'upi')}
                  className="hidden"
                />
                <input
                  ref={upiFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleProofFileChange(e, 'upi')}
                  className="hidden"
                />
                <input
                  ref={chequeCameraInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={(e) => handleProofFileChange(e, 'cheque')}
                  className="hidden"
                />
                <input
                  ref={chequeFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleProofFileChange(e, 'cheque')}
                  className="hidden"
                />

                {/* Customer UPI Payment Proof Section - Unified Design */}
                {paymentMethod === 'upi' && (
                  <div className="mt-3 p-3.5 bg-blue-50/60 border-2 border-[#0B3B82]/20 rounded-2xl animate-in fade-in duration-200">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-blue-100">
                      <div className="flex items-center gap-1.5">
                        <QrCode className="w-4 h-4 text-[#0B3B82]" />
                        <span className="text-xs font-black text-[#0B3B82]">
                          {lang === 'ta' ? 'வாடிக்கையாளர் UPI ரசீது படம்' : 'Customer UPI Payment Proof'}
                        </span>
                      </div>
                      {upiProof ? (
                        <span className="text-[10px] bg-emerald-100 text-emerald-800 font-black px-2.5 py-0.5 rounded-full flex items-center gap-1">
                          <Check className="w-3 h-3 stroke-[3]" />
                          {lang === 'ta' ? 'இணைக்கப்பட்டது' : 'Proof Attached'}
                        </span>
                      ) : (
                        <span className="text-[10px] bg-red-100 text-red-800 font-black px-2.5 py-0.5 rounded-full">
                          {lang === 'ta' ? 'ரசீது படம் கட்டாயம் *' : 'Proof Required *'}
                        </span>
                      )}
                    </div>

                    {upiProof ? (
                      <div className="flex items-center gap-3 bg-white p-2.5 rounded-xl border border-blue-200 shadow-2xs">
                        <img
                          src={upiProof}
                          alt="UPI Payment Proof"
                          onClick={() => {
                            setPreviewTitle(lang === 'ta' ? 'வாடிக்கையாளர் UPI செலுத்திய ரசீது படம்' : 'Customer UPI Payment Proof')
                            setPreviewProof(upiProof)
                          }}
                          className="w-16 h-16 object-cover rounded-xl border border-gray-200 shadow-2xs cursor-pointer hover:scale-105 transition-transform shrink-0"
                          title={lang === 'ta' ? 'பெரிதாக்க கிளிக் செய்க' : 'Click to preview'}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-gray-900 truncate">
                            {lang === 'ta' ? 'UPI ரசீது தயாராக உள்ளது' : 'UPI Payment Proof Ready'}
                          </p>
                          <p className="text-[10px] text-gray-500 mt-0.5">
                            {lang === 'ta' ? 'இந்த பில்லுடன் படம் இணைக்கப்படும்' : 'Attached to this invoice record'}
                          </p>
                          <div className="flex items-center gap-2 mt-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewTitle(lang === 'ta' ? 'வாடிக்கையாளர் UPI செலுத்திய ரசீது படம்' : 'Customer UPI Payment Proof')
                                setPreviewProof(upiProof)
                              }}
                              className="px-2.5 py-1 bg-blue-50 text-[#0B3B82] hover:bg-blue-100 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{lang === 'ta' ? 'பார்வை' : 'View'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTriggerCamera('upi')}
                              className="px-2.5 py-1 bg-amber-100 text-amber-900 hover:bg-amber-200 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>{lang === 'ta' ? 'மீண்டும் எடு' : 'Retake'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTriggerUpload('upi')}
                              className="px-2.5 py-1 bg-gray-100 text-gray-700 hover:bg-gray-200 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>{lang === 'ta' ? 'மாற்று' : 'Upload'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setUpiProof(null)}
                              className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer transition-colors ml-auto"
                              title={lang === 'ta' ? 'நீக்கு' : 'Remove'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {/* Option 1: Gallery / Screenshot (Primary / Zero Crash) */}
                        <button
                          type="button"
                          onClick={() => handleTriggerUpload('upi')}
                          className="flex flex-col items-center justify-center p-3 bg-white hover:bg-blue-50/70 border-2 border-dashed border-[#0B3B82]/40 hover:border-[#0B3B82] rounded-xl cursor-pointer transition-all active:scale-[0.99] text-center shadow-2xs"
                        >
                          <div className="w-8 h-8 rounded-full bg-blue-100 text-[#0B3B82] flex items-center justify-center mb-1">
                            <Upload className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-black text-[#0B3B82]">
                            {lang === 'ta' ? 'கேலரி / அப்லோடு' : 'Gallery / Upload'}
                          </span>
                          <span className="text-[10px] text-gray-500 mt-0.5 font-bold">
                            {lang === 'ta' ? '(Upload Screenshot)' : '(Screenshot / File)'}
                          </span>
                        </button>

                        {/* Option 2: Camera */}
                        <button
                          type="button"
                          onClick={() => handleTriggerCamera('upi')}
                          className="flex flex-col items-center justify-center p-3 bg-white hover:bg-amber-50/70 border-2 border-dashed border-amber-400 rounded-xl cursor-pointer transition-all active:scale-[0.99] text-center shadow-2xs"
                        >
                          <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mb-1">
                            <Camera className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-black text-gray-900">
                            {lang === 'ta' ? 'கேமரா (படம் எடு)' : 'Camera (Take Photo)'}
                          </span>
                          <span className="text-[10px] text-gray-500 mt-0.5 font-bold">
                            {lang === 'ta' ? '(Direct Photo Capture)' : '(Direct Camera)'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Cheque Photo Upload Section - Unified Identical Design */}
                {paymentMethod === 'cheque' && (
                  <div className="mt-3 p-3.5 bg-blue-50/60 border-2 border-[#0B3B82]/20 rounded-2xl animate-in fade-in duration-200">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-blue-100">
                      <div className="flex items-center gap-1.5">
                        <FileCheck2 className="w-4 h-4 text-[#0B3B82]" />
                        <span className="text-xs font-black text-[#0B3B82]">
                          {lang === 'ta' ? 'காசோலை புகைப்படம்' : 'Cheque Photo Proof'}
                        </span>
                      </div>
                      {chequeProof ? (
                        <span className="text-[10px] bg-emerald-100 text-emerald-800 font-black px-2.5 py-0.5 rounded-full flex items-center gap-1">
                          <Check className="w-3 h-3 stroke-[3]" />
                          {lang === 'ta' ? 'இணைக்கப்பட்டது' : 'Proof Attached'}
                        </span>
                      ) : (
                        <span className="text-[10px] bg-red-100 text-red-800 font-black px-2.5 py-0.5 rounded-full">
                          {lang === 'ta' ? 'காசோலை படம் கட்டாயம் *' : 'Proof Required *'}
                        </span>
                      )}
                    </div>

                    {chequeProof ? (
                      <div className="flex items-center gap-3 bg-white p-2.5 rounded-xl border border-blue-200 shadow-2xs">
                        <img
                          src={chequeProof}
                          alt="Cheque Proof"
                          onClick={() => {
                            setPreviewTitle(lang === 'ta' ? 'காசோலை படம்' : 'Cheque Photo')
                            setPreviewProof(chequeProof)
                          }}
                          className="w-16 h-16 object-cover rounded-xl border border-gray-200 shadow-2xs cursor-pointer hover:scale-105 transition-transform shrink-0"
                          title={lang === 'ta' ? 'பெரிதாக்க கிளிக் செய்க' : 'Click to preview'}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-gray-900 truncate">
                            {lang === 'ta' ? 'காசோலை படம் தயாராக உள்ளது' : 'Cheque Photo Ready'}
                          </p>
                          <p className="text-[10px] text-gray-500 mt-0.5">
                            {lang === 'ta' ? 'இந்த பில்லுடன் படம் இணைக்கப்படும்' : 'Attached to this invoice record'}
                          </p>
                          <div className="flex items-center gap-2 mt-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewTitle(lang === 'ta' ? 'காசோலை படம்' : 'Cheque Photo')
                                setPreviewProof(chequeProof)
                              }}
                              className="px-2.5 py-1 bg-blue-50 text-[#0B3B82] hover:bg-blue-100 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{lang === 'ta' ? 'பார்வை' : 'View'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTriggerCamera('cheque')}
                              className="px-2.5 py-1 bg-amber-100 text-amber-900 hover:bg-amber-200 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>{lang === 'ta' ? 'மீண்டும் எடு' : 'Retake'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTriggerUpload('cheque')}
                              className="px-2.5 py-1 bg-gray-100 text-gray-700 hover:bg-gray-200 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>{lang === 'ta' ? 'மாற்று' : 'Upload'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setChequeProof(null)}
                              className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer transition-colors ml-auto"
                              title={lang === 'ta' ? 'நீக்கு' : 'Remove'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {/* Option 1: Gallery / Upload (Fast / No Crash) */}
                        <button
                          type="button"
                          onClick={() => handleTriggerUpload('cheque')}
                          className="flex flex-col items-center justify-center p-3 bg-white hover:bg-blue-50/70 border-2 border-dashed border-[#0B3B82]/40 hover:border-[#0B3B82] rounded-xl cursor-pointer transition-all active:scale-[0.99] text-center shadow-2xs"
                        >
                          <div className="w-8 h-8 rounded-full bg-blue-100 text-[#0B3B82] flex items-center justify-center mb-1">
                            <Upload className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-black text-[#0B3B82]">
                            {lang === 'ta' ? 'கேலரி / அப்லோடு' : 'Gallery / Upload'}
                          </span>
                          <span className="text-[10px] text-gray-500 mt-0.5 font-bold">
                            {lang === 'ta' ? '(Upload Cheque Photo)' : '(Cheque Photo / File)'}
                          </span>
                        </button>

                        {/* Option 2: Camera */}
                        <button
                          type="button"
                          onClick={() => handleTriggerCamera('cheque')}
                          className="flex flex-col items-center justify-center p-3 bg-white hover:bg-amber-50/70 border-2 border-dashed border-amber-400 rounded-xl cursor-pointer transition-all active:scale-[0.99] text-center shadow-2xs"
                        >
                          <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mb-1">
                            <Camera className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-black text-gray-900">
                            {lang === 'ta' ? 'கேமரா (படம் எடு)' : 'Camera (Take Photo)'}
                          </span>
                          <span className="text-[10px] text-gray-500 mt-0.5 font-bold">
                            {lang === 'ta' ? '(Direct Photo Capture)' : '(Direct Camera)'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Credit (கடன்) Guidance Section */}
                {(paymentMethod === 'pay_later' || paymentMethod === 'credit') && calculations.totalDiscount === 0 && (
                  <div className="mt-3 p-3.5 bg-blue-50/80 border-2 border-blue-300 rounded-2xl animate-in fade-in duration-200 space-y-2">
                    <div className="flex items-center justify-between pb-1.5 border-b border-blue-200">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#0B3B82]" />
                        <span className="text-xs font-black text-[#0B3B82]">
                          {lang === 'ta' ? 'Credit (கடன் பில் விபரம்)' : 'Credit Billing'}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] uppercase font-black text-blue-800 bg-blue-100 px-2.5 py-0.5 rounded-full border border-blue-200">
                        <Check className="w-3 h-3 text-blue-700" />
                        <span>{lang === 'ta' ? 'கடன் பில்' : 'Credit Bill'}</span>
                      </span>
                    </div>

                    <p className="text-xs text-blue-900 font-medium">
                      {lang === 'ta'
                        ? 'இந்த பில் வாடிக்கையாளரின் கடன் (Credit) கணக்கில் சேர்க்கப்படும். பின்னர் "Credit நிலுவை வசூல்" மூலம் தொகை வரவு வைக்கப்படும்.'
                        : 'This bill will be added to the customer credit account. Due amounts can be settled later via Credit Settlement.'}
                    </p>
                  </div>
                )}
              </div>
              
              {/* Bill Totals & Change Calculator */}
              <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2">
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-gray-500">{t('subtotal')}</span>
                    <span className="font-bold text-gray-900">{formatCurrency(calculations.subtotal)}</span>
                  </div>
                  {calculations.totalDiscount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">{t('discount')}</span>
                      <span className="font-bold text-red-600">-{formatCurrency(calculations.totalDiscount)}</span>
                    </div>
                  )}
                  {calculations.itemGST > 0 && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">{t('gst')}</span>
                      <span className="font-bold text-gray-900">{formatCurrency(calculations.itemGST)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-gray-100 items-baseline">
                    <span className="text-sm font-black text-gray-900">{t('grand_total')}</span>
                    <span className="text-xl sm:text-2xl font-black text-[#0B3B82]">
                      {formatCurrency(calculations.grandTotal, 0)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setCalcOpen(true)}
                  className="w-full mt-2 py-2 bg-blue-50 hover:bg-blue-100 text-[#0B3B82] border border-blue-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <CalcIcon className="w-3.5 h-3.5 text-[#0B3B82]" />
                  <span>{t('btn_calc_change')}</span>
                </button>
              </div>

              {/* DIRECT 1-CLICK BILL GENERATE & PRINT BUTTON */}
              <button
                type="button"
                onClick={handleGenerateBill}
                disabled={submitting || cart.length === 0}
                className="w-full py-4 px-4 bg-[#D31018] hover:bg-red-700 active:scale-[0.99] text-white font-black text-sm sm:text-base rounded-2xl shadow-xl shadow-red-700/30 flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Printer className="w-5 h-5 text-amber-300 shrink-0" />
                <span>
                  {submitting
                    ? (lang === 'ta' ? 'பில் உருவாகிறது...' : 'Generating Bill...')
                    : (lang === 'ta'
                        ? `பில் போடு & அச்சிடு • ${formatCurrency(calculations.grandTotal, 0)}`
                        : `Generate & Print Bill • ${formatCurrency(calculations.grandTotal, 0)}`)}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Floating Bottom Quick Checkout Bar (Mobile Phones Only < md when browsing Products) */}
      {mobileTab === 'products' && cart.length > 0 && (
        <div className="md:hidden fixed bottom-20 left-3 right-3 z-30 p-3 bg-[#0B3B82] text-white rounded-2xl shadow-2xl border-2 border-amber-300 flex items-center justify-between animate-in slide-in-from-bottom-2">
          <div>
            <span className="text-[10px] text-amber-300 font-bold uppercase flex items-center gap-1">
              <ShoppingCart className="w-3 h-3 inline" />
              <span>{calculations.totalItems} {t('qty')}</span>
            </span>
            <span className="text-base font-black text-white">
              {formatCurrency(calculations.grandTotal, 0)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setMobileTab('cart')}
            className="py-2.5 px-4 bg-[#D31018] hover:bg-red-700 active:scale-95 text-white font-black text-xs rounded-xl shadow-lg flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <span>{lang === 'ta' ? 'கூடை காண்க & பில் போடு' : 'View Cart & Bill'}</span>
            <ArrowRight className="w-4 h-4 text-amber-300" />
          </button>
        </div>
      )}

      {/* Select Customer Modal */}
      <Modal isOpen={showCustomerSearch} onClose={() => setShowCustomerSearch(false)} title="Select Customer" size="md">
        <div className="space-y-3.5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder={lang === 'ta' ? 'பெயர் அல்லது போன் எண்...' : 'Search by name or phone...'}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#D31018]/30 focus:border-[#D31018]"
                autoFocus
              />
            </div>
            <Button
              variant="outline"
              onClick={() => { setShowCustomerSearch(false); setShowAddCustomer(true) }}
              className="border-blue-200 text-[#0B3B82] font-bold"
            >
              <UserPlus className="w-4 h-4" /> {lang === 'ta' ? '+ புதியவர்' : '+ New'}
            </Button>
          </div>

          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {filteredCustomers.length === 0 ? (
              <div className="text-center py-6 text-gray-400 text-xs">
                {lang === 'ta' ? 'வாடிக்கையாளர் இல்லை. புதியவரை சேர்க்கவும்.' : 'No customers found. Click + New to add.'}
              </div>
            ) : null}
            {filteredCustomers.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => { setSelectedCustomer(c); setShowCustomerSearch(false) }}
                className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-blue-50/50 border border-gray-100 text-left transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-blue-50 text-[#0B3B82] flex items-center justify-center text-xs font-black">
                  {getInitials(c.name)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-gray-900 truncate">{c.name}</p>
                  <p className="text-[11px] text-gray-400 truncate">{c.phone || 'No phone'}</p>
                </div>
                {selectedCustomer?.id === c.id && <Check className="w-4 h-4 text-emerald-600 stroke-[3]" />}
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Add Customer Modal (No GST field as requested, strictly assigned to current branch) */}
      {showAddCustomer && (
        <AddCustomerModal
          onClose={() => setShowAddCustomer(false)}
          onCreate={handleCreateCustomer}
          lang={lang}
          branchName={displayBranch}
          branchCode={displayCode}
        />
      )}

      {/* Fast POS Calculator Modal */}
      <POSCalculator
        isOpen={calcOpen}
        onClose={() => setCalcOpen(false)}
        currentBillTotal={calculations.grandTotal}
      />

      {/* Bill Generated Success & Direct Print Modal */}
      {billSuccessData && (
        <Modal
          isOpen={true}
          onClose={() => setBillSuccessData(null)}
          title={lang === 'ta' ? 'ரசீது அச்சிடும் தேர்வு (Print Option)' : 'Invoice Generated - Select Printing Option'}
          size="md"
        >
          <div className="space-y-4">
            <div className="text-center">
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-2 shadow-xs">
                <Check className="w-6 h-6 stroke-[3]" />
              </div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                {lang === 'ta' ? 'பில் வெற்றிகரமாக உருவாக்கப்பட்டது!' : 'Bill Created Successfully!'}
              </p>
              <h3 className="text-xl font-black text-[#0B3B82] mt-0.5 font-mono">
                {billSuccessData.invoice_number}
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                {billSuccessData.customerName || (lang === 'ta' ? 'வாடிக்கையாளர்' : 'Customer')} • {formatCurrency(billSuccessData.grandTotal, 0)}
              </p>
            </div>

            {/* Print Options: Salesperson is strictly Thermal Print ONLY */}
            {isSalesperson ? (
              <div className="space-y-3 pt-1">
                {/* Thermal Printing Option Only */}
                <div className="p-4 rounded-2xl border-2 border-[#D31018] bg-red-50/50 hover:bg-red-50 flex flex-col justify-between transition-all shadow-xs">
                  <div>
                    <div className="flex items-center gap-2.5 text-[#D31018] mb-1.5">
                      <div className="p-2 rounded-xl bg-[#D31018] text-white shrink-0 shadow-xs">
                        <Printer className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-black text-sm text-gray-900 leading-tight">
                          {lang === 'ta' ? 'Thermal POS Bill (கவுண்டர் ரசீது)' : 'Thermal POS Bill (Counter Receipt)'}
                        </h4>
                        <span className="text-[10px] uppercase font-bold text-[#D31018]">80mm POS Roll Printer</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-gray-600 leading-relaxed mt-2">
                      {lang === 'ta'
                        ? 'கவுண்டர் தெர்மல் பிரிண்டரில் வாடிக்கையாளருக்கான சிறிய பில் ரசீதை (80mm) உடனடியாக அச்சிடவும்.'
                        : 'Print immediate compact receipt for customer on 80mm/58mm counter thermal printer.'}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-red-200/60 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!!billActionLoading}
                      onClick={handleBillPrintThermal}
                      className="flex-1 py-2.5 px-3 bg-gray-900 hover:bg-black text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Print on 80mm POS Thermal Printer"
                    >
                      {billActionLoading === 'thermal_print' ? (
                        <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                      ) : (
                        <Printer className="w-4 h-4 text-amber-300" />
                      )}
                      <span>
                        {billActionLoading === 'thermal_print'
                          ? (lang === 'ta' ? 'அச்சிடப்படுகிறது...' : 'Printing...')
                          : (lang === 'ta' ? 'Thermal Print (80mm)' : 'Thermal Print (80mm)')}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!!billActionLoading}
                      onClick={handleBillDownloadThermal}
                      className="flex-1 py-2.5 px-3 bg-[#D31018] hover:bg-red-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      title={lang === 'ta' ? 'பில் படம் பதிவிறக்கு (PNG)' : 'Download Thermal Receipt Image (PNG)'}
                    >
                      {billActionLoading === 'thermal_download' ? (
                        <Loader2 className="w-4 h-4 animate-spin text-white" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      <span>
                        {billActionLoading === 'thermal_download'
                          ? (lang === 'ta' ? 'பதிவிறக்குகிறது...' : 'Saving PNG...')
                          : (lang === 'ta' ? 'படம் சேமி (PNG)' : 'Save PNG Image')}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Clear Notice: Official Tax Invoice managed by Branch Admin */}
                <div className="p-3 bg-blue-50/80 rounded-2xl border border-blue-200 flex items-start gap-2.5">
                  <FileText className="w-4 h-4 text-[#0B3B82] shrink-0 mt-0.5" />
                  <div className="text-[11px] text-gray-700 leading-snug">
                    <strong className="text-[#0B3B82] block mb-0.5">
                      {lang === 'ta' ? 'அதிகாரப்பூர்வ Invoice விபரம்:' : 'Official Invoice Notice:'}
                    </strong>
                    {lang === 'ta'
                      ? 'இந்த பில்லின் முழுமையான வரி விலைப்பட்டியல் (Invoice) கிளை நிர்வாகியிடம் (Branch Admin) பட்டியலிடப்படும். அவர் சரிபார்த்து அச்சிட்டு வழங்கிய பின் வாடிக்கையாளரிடம் ஒப்படைக்கவும்.'
                      : 'The full Sales Tax Invoice for this bill will be listed in Branch Admin portal. The admin will verify, print the invoice, and hand it over for customer delivery.'}
                  </div>
                </div>
              </div>
            ) : (
              /* Branch Admin / Company Admin Mode: Both options available */
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {/* Thermal Printing Option */}
                <div className="p-4 rounded-2xl border-2 border-[#D31018] bg-red-50/50 hover:bg-red-50 flex flex-col justify-between transition-all shadow-xs">
                  <div>
                    <div className="flex items-center gap-2.5 text-[#D31018] mb-1.5">
                      <div className="p-2 rounded-xl bg-[#D31018] text-white shrink-0 shadow-xs">
                        <Printer className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-black text-xs sm:text-sm text-gray-900 leading-tight">
                          {lang === 'ta' ? 'Thermal Printing Bill' : 'Thermal POS Bill'}
                        </h4>
                        <span className="text-[10px] uppercase font-bold text-[#D31018]">80mm POS Receipt</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-gray-600 leading-relaxed mt-2">
                      {lang === 'ta'
                        ? 'கவுண்டர் தெர்மல் பிரிண்டர்களுக்கான சிறிய பில் ரசீது (80mm/58mm roll).'
                        : 'Compact roll receipt for counter thermal printers with instant print.'}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-red-200/60 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!!billActionLoading}
                      onClick={handleBillPrintThermal}
                      className="flex-1 py-2 px-2.5 bg-gray-800 hover:bg-black text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Print on 80mm POS Thermal Printer"
                    >
                      {billActionLoading === 'thermal_print' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Printer className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {billActionLoading === 'thermal_print'
                          ? (lang === 'ta' ? 'அச்சிடப்படுகிறது...' : 'Printing...')
                          : (lang === 'ta' ? 'Thermal Print' : 'Thermal Print')}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!!billActionLoading}
                      onClick={handleBillDownloadThermal}
                      className="flex-1 py-2 px-2.5 bg-[#D31018] hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      title={lang === 'ta' ? 'பில் படம் பதிவிறக்கு (PNG)' : 'Download Thermal Receipt Image (PNG)'}
                    >
                      {billActionLoading === 'thermal_download' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {billActionLoading === 'thermal_download'
                          ? (lang === 'ta' ? 'பதிவிறக்குகிறது...' : 'Saving PNG...')
                          : (lang === 'ta' ? 'படம் சேமி (PNG)' : 'Save PNG Image')}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Sales Invoice Option */}
                <div className="p-4 rounded-2xl border-2 border-[#0B3B82] bg-blue-50/50 hover:bg-blue-50 flex flex-col justify-between transition-all shadow-xs">
                  <div>
                    <div className="flex items-center gap-2.5 text-[#0B3B82] mb-1.5">
                      <div className="p-2 rounded-xl bg-[#0B3B82] text-white shrink-0 shadow-xs">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-black text-xs sm:text-sm text-gray-900 leading-tight">
                          {lang === 'ta' ? 'Sales Invoice (வரி விலைப்பட்டியல்)' : 'Sales Invoice'}
                        </h4>
                        <span className="text-[10px] uppercase font-bold text-[#0B3B82]">Standard Tax Invoice</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-gray-600 leading-relaxed mt-2">
                      {lang === 'ta'
                        ? 'முழுமையான GST வரி விலைப்பட்டியல் (Standard GST Sales Invoice).'
                        : 'Standard GST sales tax invoice with full tax breakdown and bank details.'}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-blue-200/60 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!!billActionLoading}
                      onClick={handleBillPrintNormal}
                      className="flex-1 py-2 px-2.5 bg-[#0B3B82] hover:bg-[#072B63] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {billActionLoading === 'a4_print' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Printer className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {billActionLoading === 'a4_print'
                          ? (lang === 'ta' ? 'அச்சிடப்படுகிறது...' : 'Printing...')
                          : (lang === 'ta' ? 'Invoice Print' : 'Invoice Print')}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!!billActionLoading}
                      onClick={handleBillDownloadA4}
                      className="flex-1 py-2 px-2.5 bg-white border border-blue-300 text-[#0B3B82] hover:bg-blue-50 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      title={lang === 'ta' ? 'வரி விலைப்பட்டியல் PDF பதிவிறக்கு' : 'Download Tax Invoice PDF'}
                    >
                      {billActionLoading === 'a4_download' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B3B82]" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {billActionLoading === 'a4_download'
                          ? (lang === 'ta' ? 'பதிவிறக்குகிறது...' : 'Generating PDF...')
                          : (lang === 'ta' ? 'Invoice PDF' : 'Invoice (PDF)')}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {billSuccessData.payment_proof_url && (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-amber-700" />
                  <div>
                    <span className="font-bold text-amber-900 block">
                      {billSuccessData.payment_method === 'cheque'
                        ? (lang === 'ta' ? 'காசோலை படம் இணைக்கப்பட்டுள்ளது' : 'Cheque Photo Attached')
                        : (lang === 'ta' ? 'UPI ரசீது படம் இணைக்கப்பட்டுள்ளது' : 'UPI Payment Proof Attached')}
                    </span>
                    {billSuccessData.cheque_number && (
                      <span className="text-[10px] text-amber-800 font-bold block">
                        Cheque #{billSuccessData.cheque_number} {billSuccessData.cheque_bank && `• ${billSuccessData.cheque_bank}`}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewTitle(billSuccessData.payment_method === 'cheque'
                      ? (lang === 'ta' ? `காசோலை #${billSuccessData.cheque_number || ''} புகைப்படம்` : `Cheque #${billSuccessData.cheque_number || ''} Photo`)
                      : (lang === 'ta' ? 'வாடிக்கையாளர் UPI செலுத்திய ரசீது படம்' : 'Customer UPI Payment Proof'))
                    setPreviewProof(billSuccessData.payment_proof_url)
                  }}
                  className="px-2.5 py-1 bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 rounded-lg font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{lang === 'ta' ? 'பார்வை' : 'View'}</span>
                </button>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => {
                  setBillSuccessData(null)
                  navigate(historyPath)
                }}
                className="text-xs font-bold text-gray-600 hover:text-[#0B3B82] transition-colors cursor-pointer"
              >
                {lang === 'ta' ? 'பில் வரலாறு காண' : 'View Bills History'}
              </button>

              <Button
                type="button"
                onClick={() => setBillSuccessData(null)}
                className="bg-[#D31018] hover:bg-red-700 text-white font-bold"
              >
                <Plus className="w-4 h-4 mr-1" />
                {lang === 'ta' ? 'அடுத்த பில் போட' : 'Next Bill'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Payment Proof / Cheque Photo Full Preview Modal */}
      {previewProof && (
        <Modal
          isOpen={true}
          onClose={() => setPreviewProof(null)}
          title={previewTitle || (lang === 'ta' ? 'ரசீது படம்' : 'Payment Proof')}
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

      {/* Separate Billing Conflict Modal for 3 Product Entities */}
      {entityConflictModal && (
        <Modal
          isOpen={true}
          onClose={() => setEntityConflictModal(null)}
          title={lang === 'ta' ? 'தனி பில் உருவாக்கப்பட வேண்டும்' : 'Separate Invoice Required'}
          size="md"
        >
          <div className="space-y-4">
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 space-y-1.5">
                <p className="font-black text-sm text-amber-900">
                  {lang === 'ta'
                    ? 'வெவ்வேறு நிறுவன தயாரிப்புகளுக்கு தனித்தனி பில் மட்டுமே போடப்பட வேண்டும்!'
                    : 'Different Entity Products Must Be Billed Separately!'}
                </p>
                <p className="leading-relaxed text-gray-700">
                  {lang === 'ta' ? (
                    <>
                      கூடையில் ஏற்கனவே <b>{INVOICE_ENTITIES[entityConflictModal.currentEntity]?.name}</b> தயாரிப்புகள் உள்ளன.
                      <br />
                      நீங்கள் தேர்வு செய்த <b>"{entityConflictModal.incomingProduct?.name}"</b> பொருள் <b>{INVOICE_ENTITIES[entityConflictModal.incomingEntity]?.name}</b> நிறுவனத்தைச் சேர்ந்தது.
                      <br /><br />
                      GST விதிமுறைப்படி ஒவ்வொரு நிறுவனத்திற்கும் தனித்தனி வரி விலைப்பட்டியல் & ரசீது மட்டுமே வழங்கப்பட வேண்டும்.
                    </>
                  ) : (
                    <>
                      The current cart contains items belonging to <b>{INVOICE_ENTITIES[entityConflictModal.currentEntity]?.name}</b>.
                      <br />
                      The product <b>"{entityConflictModal.incomingProduct?.name}"</b> belongs to <b>{INVOICE_ENTITIES[entityConflictModal.incomingEntity]?.name}</b>.
                      <br /><br />
                      Under GST compliance, items from different registered companies cannot be combined into a single invoice.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEntityConflictModal(null)}
                className="w-full text-xs font-bold py-2.5"
              >
                {lang === 'ta' ? 'நடப்பு பில்லைத் தொடர' : 'Keep Current Bill'}
              </Button>

              <Button
                type="button"
                onClick={() => {
                  const product = entityConflictModal.incomingProduct
                  const incomingEntity = entityConflictModal.incomingEntity
                  setCart([{
                    productId: product.id,
                    productName: product.name,
                    sku: product.sku || '',
                    hsnCode: product.hsn_code || (incomingEntity === 'ns' ? '0910' : (incomingEntity === 'pasta' ? '190230' : '1902')),
                    unitPrice: Number(product.price),
                    quantity: 1,
                    gstPercentage: (product.gst_percentage !== undefined && product.gst_percentage !== null && !isNaN(product.gst_percentage))
                      ? Number(product.gst_percentage)
                      : 0,
                    discountAmount: 0,
                    unit: product.unit,
                    billing_entity: incomingEntity,
                  }])
                  setEntityFilter(incomingEntity)
                  setEntityConflictModal(null)
                  toast.info(
                    lang === 'ta'
                      ? `கூடை மாற்றப்பட்டு ${INVOICE_ENTITIES[incomingEntity]?.name} பில் தொடங்கப்பட்டது`
                      : `Started new bill for ${INVOICE_ENTITIES[incomingEntity]?.name}`
                  )
                }}
                className="w-full bg-[#D31018] hover:bg-red-700 text-white text-xs font-black py-2.5 shadow-sm"
              >
                {lang === 'ta' ? 'புதிய பில் தொடங்க' : 'Clear & Start New Bill'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* In-App Live Camera Modal (Zero Low-Memory Crashes) */}
      <LiveCameraModal
        isOpen={cameraActive}
        onClose={() => setCameraActive(false)}
        onCapture={handleCameraCapture}
        onFallbackCamera={() => {
          if (cameraTarget === 'cheque') chequeCameraInputRef.current?.click()
          else upiCameraInputRef.current?.click()
        }}
        onFallbackUpload={() => {
          if (cameraTarget === 'cheque') chequeFileInputRef.current?.click()
          else upiFileInputRef.current?.click()
        }}
        target={cameraTarget}
        lang={lang}
      />
    </div>
  )
}

function LiveCameraModal({ isOpen, onClose, onCapture, onFallbackCamera, onFallbackUpload, target, lang }) {
  const videoRef = useRef(null)
  const [stream, setStream] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [facingMode, setFacingMode] = useState('environment')

  useEffect(() => {
    if (!isOpen) return
    let activeStream = null
    async function start() {
      setErrorMsg('')
      try {
        if (!navigator?.mediaDevices?.getUserMedia) {
          throw new Error('MediaDevices not available on insecure context')
        }
        const s = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        })
        activeStream = s
        setStream(s)
        if (videoRef.current) {
          videoRef.current.srcObject = s
        }
      } catch (err) {
        console.error('Camera access error:', err)
        setErrorMsg(
          lang === 'ta'
            ? 'லோக்கல் Wi-Fi IP (HTTP) இணைப்பு என்பதால் பிரவுசர் நேரடி கேமராவை தடுத்துள்ளது.'
            : 'Browser blocks in-app camera stream over local HTTP IP.'
        )
      }
    }
    start()

    return () => {
      if (activeStream) {
        activeStream.getTracks().forEach(t => t.stop())
      }
    }
  }, [isOpen, facingMode, lang])

  const stopStream = () => {
    if (stream) {
      stream.getTracks().forEach(t => t.stop())
    }
  }

  const handleCapture = () => {
    if (!videoRef.current) return
    const video = videoRef.current
    const canvas = document.createElement('canvas')
    const MAX = 900
    let w = video.videoWidth || 640
    let h = video.videoHeight || 480
    if (w > h) {
      if (w > MAX) {
        h = Math.round((h * MAX) / w)
        w = MAX
      }
    } else {
      if (h > MAX) {
        w = Math.round((w * MAX) / h)
        h = MAX
      }
    }
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, w, h)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8)
    stopStream()
    onCapture(dataUrl)
    onClose()
  }

  const handleToggleFacing = () => {
    stopStream()
    setFacingMode(prev => (prev === 'environment' ? 'user' : 'environment'))
  }

  const handleClose = () => {
    stopStream()
    onClose()
  }

  if (!isOpen) return null

  const modalTitle = target === 'cheque'
    ? (lang === 'ta' ? 'காசோலை படம் பிடிக்க (Cheque Photo)' : 'Capture Cheque Photo')
    : (lang === 'ta' ? 'UPI ரசீது படம் பிடிக்க (UPI Proof)' : 'Capture UPI Payment Proof')

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={modalTitle} size="md">
      <div className="space-y-3">
        {errorMsg ? (
          <div className="p-4 bg-amber-50/90 border-2 border-amber-300 rounded-2xl text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto shadow-2xs">
              <Camera className="w-6 h-6 text-[#D31018]" />
            </div>
            <div>
              <h4 className="text-sm font-black text-gray-900">
                {lang === 'ta' ? 'மொபைல் நேரடி கேமரா / கேலரி' : 'Device Camera / Gallery'}
              </h4>
              <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                {lang === 'ta'
                  ? 'லோக்கல் Wi-Fi IP (HTTP) வழியாக இணைக்கப்பட்டுள்ளதால், கீழேயுள்ள பொத்தானை அழுத்தி உங்கள் போன் கேமரா அல்லது கேலரி மூலம் உடனடியாகப் படம் பிடிக்கலாம்.'
                  : 'Since you are connected via Local Wi-Fi HTTP, tap the button below to take a photo directly using your phone camera or gallery.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  handleClose()
                  if (onFallbackCamera) onFallbackCamera()
                }}
                className="py-3 px-4 bg-[#D31018] hover:bg-red-700 active:scale-[0.99] text-white font-black text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-red-700/30 cursor-pointer transition-all"
              >
                <Camera className="w-4 h-4 text-amber-300" />
                <span>{lang === 'ta' ? 'போன் கேமரா திறக்க' : 'Open Phone Camera'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  handleClose()
                  if (onFallbackUpload) onFallbackUpload()
                }}
                className="py-3 px-4 bg-white border-2 border-gray-300 hover:border-[#0B3B82] hover:bg-blue-50/50 text-gray-800 font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 shadow-2xs cursor-pointer transition-all"
              >
                <Upload className="w-4 h-4 text-[#0B3B82]" />
                <span>{lang === 'ta' ? 'கேலரி திறக்க' : 'Open Gallery'}</span>
              </button>
            </div>

            <p className="text-[10px] text-amber-800 bg-amber-100/70 p-2 rounded-xl text-center flex items-center justify-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 shrink-0 text-amber-700" />
              <span>
                {lang === 'ta'
                  ? 'உங்கள் போனில் "Low Memory" பிழை வந்தால், கேலரி பட்டனைப் பயன்படுத்தி ஸ்கிரீன்ஷாட் அல்லது படத்தை தேர்வு செய்யவும்.'
                  : 'If your device shows "Low Memory", tap Open Gallery to select the image directly.'}
              </span>
            </p>

            <div className="pt-1">
              <Button size="sm" variant="ghost" onClick={handleClose} className="text-xs text-gray-500">
                {lang === 'ta' ? 'மூடுக' : 'Close'}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="relative rounded-2xl overflow-hidden bg-black aspect-video sm:aspect-[4/3] flex items-center justify-center shadow-inner">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={handleToggleFacing}
                className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors cursor-pointer"
                title={lang === 'ta' ? 'கேமரா மாற்று' : 'Switch Camera'}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2">
              <Button type="button" variant="outline" onClick={handleClose}>
                {lang === 'ta' ? 'ரத்து' : 'Cancel'}
              </Button>
              <button
                type="button"
                onClick={handleCapture}
                className="flex-1 py-3 px-4 bg-[#D31018] hover:bg-red-700 active:scale-[0.99] text-white font-black text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-red-700/30 transition-all cursor-pointer"
              >
                <Camera className="w-5 h-5 text-amber-300" />
                <span>{lang === 'ta' ? 'படம் எடு (Snap Photo)' : 'Capture Photo'}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}

function AddCustomerModal({ onClose, onCreate, lang, branchName = '', branchCode = '' }) {
  const [form, setForm] = useState({ name: '', phone: '', gst_number: '', address: '' })
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return
    setSaving(true)
    await onCreate({
      ...form,
      gst_number: form.gst_number ? form.gst_number.trim().toUpperCase() : null
    })
    setSaving(false)
  }

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={lang === 'ta' ? 'புதிய வாடிக்கையாளர் சேர்க்க' : 'Add New Customer'}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {branchName && (
          <div className="p-2.5 bg-blue-50/80 border border-blue-200 rounded-xl text-xs flex items-center justify-between">
            <span className="font-bold text-gray-700">{lang === 'ta' ? 'கிளை:' : 'Branch:'}</span>
            <span className="font-black text-[#0B3B82] flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-[#D31018]" />
              {branchName} {branchCode && `(${branchCode})`}
            </span>
          </div>
        )}
        <Input
          label={lang === 'ta' ? 'வாடிக்கையாளர் பெயர் *' : 'Customer Name *'}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="e.g. R. Subramanian"
          required
          autoFocus
        />
        <Input
          label={lang === 'ta' ? 'தொலைபேசி எண் (Mobile)' : 'Phone Number'}
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          placeholder="+91 94431 00000"
        />
        <Input
          label={lang === 'ta' ? 'ஜிஎஸ்டி எண் (GSTIN / GST No)' : 'GSTIN / GST Number'}
          value={form.gst_number}
          onChange={(e) => setForm({ ...form, gst_number: e.target.value.toUpperCase() })}
          placeholder="e.g. 33AAAAA0000A1Z5"
          maxLength={15}
        />
        <Textarea
          label={lang === 'ta' ? 'முகவரி' : 'Address'}
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
          placeholder="Street, City, Pincode"
          rows={2}
        />
        <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
          <Button type="button" variant="outline" onClick={onClose}>
            {lang === 'ta' ? 'ரத்து' : 'Cancel'}
          </Button>
          <Button
            type="submit"
            disabled={saving}
            className="bg-[#0B3B82] hover:bg-[#072B63] text-white font-bold"
          >
            {saving
              ? (lang === 'ta' ? 'சேர்க்கப்படுகிறது...' : 'Adding...')
              : (lang === 'ta' ? 'சேர்க்க' : 'Add Customer')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
