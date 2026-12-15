import { useState, useEffect, useRef, useMemo } from 'react'
import {
  Plus, Pencil, Trash2, Package, Layers, Upload,
  Image as ImageIcon, X, Check, Eye, Tag
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import {
  getProducts, createProduct, updateProduct, deleteProduct,
  getCategories, uploadProductImage
} from '../../services/productService'
import { getProductEntity, saveProductEntityOverride } from '../../utils/invoicePDF'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Badge } from '../../components/common/Badge'
import { Modal } from '../../components/common/Modal'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { Input, Select } from '../../components/common/Form'
import { SearchInput } from '../../components/common/SearchInput'
import { EmptyState } from '../../components/common/EmptyState'
import { InlineLoader } from '../../components/common/Spinner'
import { useToast } from '../../components/common/Toast'
import { formatCurrency } from '../../utils/format'

export function ProductsPage() {
  const { companyId } = useAuth()
  const { t, lang } = useLanguage()
  const toast = useToast()
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [previewImage, setPreviewImage] = useState(null)
  const [selectedCategory, setSelectedCategory] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [p, c] = await Promise.all([
        getProducts(companyId, search),
        getCategories(companyId)
      ])
      setProducts(p || [])
      setCategories(c || [])
    } catch (err) {
      toast.error(lang === 'ta' ? 'தயாரிப்புகளை ஏற்ற முடியவில்லை' : 'Failed to load products')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const t = setTimeout(load, 300)
    return () => clearTimeout(t)
  }, [search])

  const filteredProducts = useMemo(() => {
    if (!selectedCategory) return products
    return products.filter((p) => p.category_id === selectedCategory)
  }, [products, selectedCategory])

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-[#0B3B82] tracking-tight">
            {t('prod_page_title')}
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            {t('prod_page_sub')}
          </p>
        </div>
        <Button
          onClick={() => { setEditing(null); setShowForm(true) }}
          className="bg-[#D31018] hover:bg-red-700 text-white font-bold"
        >
          <Plus className="w-4 h-4" /> {t('prod_add_btn')}
        </Button>
      </div>

      {/* Search & Category Filter on the Same Line */}
      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-gray-200/80 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search Box on the Left */}
          <div className="w-full md:w-80 lg:w-96 shrink-0">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t('prod_search_placeholder')}
              className="w-full"
            />
          </div>

          {/* Category Filter Chips on the Right (Same Line) */}
          {categories.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 no-scrollbar touch-manipulation">
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className={`px-3 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer shadow-2xs ${
                  selectedCategory === ''
                    ? 'bg-[#0B3B82] text-white shadow-xs'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-transparent'
                }`}
              >
                {t('all_categories')} ({products.length})
              </button>
              {categories.map((c) => {
                const count = products.filter(p => p.category_id === c.id).length
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCategory(c.id)}
                    className={`px-3 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer shadow-2xs ${
                      selectedCategory === c.id
                        ? 'bg-[#D31018] text-white shadow-xs'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-transparent'
                    }`}
                  >
                    {c.name} ({count})
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <InlineLoader message={lang === 'ta' ? 'தயாரிப்புகள் ஏற்றப்படுகின்றன...' : 'Loading products...'} />
      ) : filteredProducts.length === 0 ? (
        <Card>
          <EmptyState
            icon={Package}
            title={selectedCategory ? (lang === 'ta' ? 'இந்த பிரிவில் பொருட்கள் இல்லை' : 'No products in this category') : t('prod_no_found')}
            message={
              selectedCategory
                ? (lang === 'ta' ? 'தேர்ந்தெடுக்கப்பட்ட பிரிவில் பொருட்கள் எதுவும் கிடைக்கவில்லை.' : 'Try selecting a different category or clearing the category filter.')
                : (lang === 'ta' ? 'புதிய பெருங்காய தயாரிப்பை சேர்க்க Add Product பொத்தானை அழுத்தவும்.' : 'Add your first NS Asafoetida product with price and photo to start counter billing.')
            }
            action={
              selectedCategory ? (
                <Button onClick={() => setSelectedCategory('')} variant="outline">
                  {lang === 'ta' ? 'அனைத்துப் பொருட்களையும் காட்டு' : 'Show All Products'}
                </Button>
              ) : (
                <Button
                  onClick={() => setShowForm(true)}
                  className="bg-[#D31018] text-white"
                >
                  <Plus className="w-4 h-4" /> {t('prod_add_btn')}
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          {/* Desktop & Tablet Table View */}
          <div className="hidden md:block bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-xs text-left">
                <thead className="bg-[#0B3B82] text-white uppercase font-black tracking-wider text-[11px]">
                  <tr>
                    <th className="px-3 py-3.5 text-center">{t('col_photo')}</th>
                    <th className="px-4 py-3.5">{t('col_prod_name')}</th>
                    <th className="px-3 py-3.5">{t('col_category')}</th>
                    <th className="px-3 py-3.5 text-center">{t('col_unit')}</th>
                    <th className="px-4 py-3.5 text-right font-black">{lang === 'ta' ? 'அடிப்படை விலை (₹)' : 'Base Price (₹)'}</th>
                    <th className="px-3 py-3.5 text-center">{lang === 'ta' ? 'வரி (GST %)' : 'Tax (GST %)'}</th>
                    <th className="px-3 py-3.5 text-right text-red-200">{lang === 'ta' ? 'வரித் தொகை (₹)' : 'Tax Amount (₹)'}</th>
                    <th className="px-4 py-3.5 text-right text-amber-300 font-black">{lang === 'ta' ? 'மொத்த விலை (₹)' : 'Final Price (₹)'}</th>
                    <th className="px-3 py-3.5 text-center">{t('col_status')}</th>
                    <th className="px-4 py-3.5 text-right">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-medium">
                  {filteredProducts.map((p) => {
                    const basePrice = Number(p.price) || 0
                    const gstPct = Number(p.gst_percentage) || 0
                    const taxAmt = Math.round((basePrice * gstPct / 100) * 100) / 100
                    const finalPrice = Math.round((basePrice + taxAmt) * 100) / 100
                    const pEntity = getProductEntity(p)

                    return (
                      <tr key={p.id} className="hover:bg-blue-50/40 transition-colors">
                        {/* Product Image Thumbnail */}
                        <td className="px-3 py-2.5 text-center">
                          {p.image_url ? (
                            <div
                              onClick={() => setPreviewImage(p.image_url)}
                              className="w-10 h-10 mx-auto rounded-xl overflow-hidden border border-gray-200 bg-white p-0.5 shadow-2xs cursor-pointer hover:scale-105 transition-transform"
                              title="Click to view full photo"
                            >
                              <img
                                src={p.image_url}
                                alt={p.name}
                                className="w-full h-full object-contain rounded-lg"
                              />
                            </div>
                          ) : (
                            <div className="w-10 h-10 mx-auto rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400">
                              <ImageIcon className="w-4 h-4" />
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-black text-gray-900 text-sm leading-snug">{p.name}</span>
                            <span className={`text-[9px] font-black px-1.5 py-0.2 rounded border shrink-0 ${
                              pEntity === 'vermicelli'
                                ? 'bg-amber-50 text-amber-900 border-amber-200'
                                : pEntity === 'pasta'
                                  ? 'bg-orange-50 text-orange-900 border-orange-200'
                                  : 'bg-blue-50 text-[#0B3B82] border-blue-200'
                            }`}>
                              {pEntity === 'vermicelli' ? '🌾 Vermicelli' : pEntity === 'pasta' ? '🍝 Pasta' : '⭐ NS'}
                            </span>
                          </div>
                          <div className="text-[10px] text-gray-500 font-mono mt-0.5 flex items-center gap-1.5">
                            <span>SKU: {p.sku || '-'}</span>
                            <span className="text-gray-300">•</span>
                            <span className="font-bold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200">
                              HSN: {p.hsn_code || '0910'}
                            </span>
                          </div>
                        </td>

                        <td className="px-3 py-3 text-gray-700">
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#0B3B82] font-bold text-[11px] border border-blue-100">
                            {p.categories?.name || t('category_general')}
                          </span>
                        </td>

                        <td className="px-3 py-3 text-center">
                          <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-bold text-[11px]">
                            {p.unit}
                          </span>
                        </td>

                        {/* Base Price (Taxable) */}
                        <td className="px-4 py-3 text-right font-bold text-gray-800 text-sm font-mono">
                          {formatCurrency(basePrice)}
                        </td>

                        {/* Tax / GST % */}
                        <td className="px-3 py-3 text-center font-bold text-gray-700">
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-black">
                            {gstPct}%
                          </span>
                        </td>

                        {/* Tax Amount (₹) */}
                        <td className="px-3 py-3 text-right font-bold text-[#D31018] text-xs font-mono">
                          + {formatCurrency(taxAmt)}
                        </td>

                        {/* Final Price with Tax (₹) */}
                        <td className="px-4 py-3 text-right font-black text-sm text-[#0B3B82] font-mono">
                          {formatCurrency(finalPrice)}
                        </td>

                        <td className="px-3 py-3 text-center">
                          <Badge variant={p.is_active ? 'success' : 'neutral'}>
                            {p.is_active ? t('status_active') : t('status_inactive')}
                          </Badge>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => { setEditing(p); setShowForm(true) }}
                              className="p-1.5 rounded-lg hover:bg-blue-100 text-[#0B3B82] transition-colors"
                              title={t('modal_edit_product')}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setConfirmDelete(p)}
                              className="p-1.5 rounded-lg hover:bg-red-100 text-[#D31018] transition-colors"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card Grid for Smartphones */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredProducts.map((p) => {
              const basePrice = Number(p.price) || 0
              const gstPct = Number(p.gst_percentage) || 0
              const taxAmt = Math.round((basePrice * gstPct / 100) * 100) / 100
              const finalPrice = Math.round((basePrice + taxAmt) * 100) / 100
              const pEntity = getProductEntity(p)

              return (
                <Card key={p.id} className="p-3.5 border border-gray-200 shadow-xs">
                  <div className="flex items-start gap-3">
                    {p.image_url ? (
                      <div
                        onClick={() => setPreviewImage(p.image_url)}
                        className="w-14 h-14 rounded-xl bg-white border border-gray-200 p-0.5 shrink-0 overflow-hidden cursor-pointer"
                      >
                        <img src={p.image_url} alt={p.name} className="w-full h-full object-contain" />
                      </div>
                    ) : (
                      <div className="w-14 h-14 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 shrink-0">
                        <ImageIcon className="w-6 h-6" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-1 mb-1">
                        <div className="min-w-0">
                          <h3 className="font-black text-gray-900 text-sm leading-snug">{p.name}</h3>
                          <span className={`inline-block text-[9px] font-black px-1.5 py-0.2 rounded border mt-0.5 ${
                            pEntity === 'vermicelli'
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : pEntity === 'pasta'
                                ? 'bg-orange-50 text-orange-900 border-orange-200'
                                : 'bg-blue-50 text-[#0B3B82] border-blue-200'
                          }`}>
                            {pEntity === 'vermicelli' ? '🌾 Vermicelli' : pEntity === 'pasta' ? '🍝 Pasta' : '⭐ NS'}
                          </span>
                        </div>
                        <Badge variant={p.is_active ? 'success' : 'neutral'} size="sm">
                          {p.is_active ? t('status_active') : t('status_inactive')}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-gray-500 mb-2 flex-wrap">
                        <span className="font-mono text-gray-700 font-bold">{p.sku || '-'}</span>
                        <span>•</span>
                        <span className="font-bold text-gray-700 bg-gray-100 px-1.5 py-0.2 rounded border border-gray-200">
                          HSN: {p.hsn_code || '0910'}
                        </span>
                        <span>•</span>
                        <span className="font-bold text-gray-700">{p.unit}</span>
                        <span>•</span>
                        <span className="text-amber-700 font-bold">GST {p.gst_percentage}%</span>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                        <div>
                          <div className="text-[10px] text-gray-500">
                            Base: <b>{formatCurrency(basePrice)}</b> • Tax: <b className="text-[#D31018]">+{formatCurrency(taxAmt)}</b>
                          </div>
                          <div className="text-base font-black text-[#0B3B82]">
                            {formatCurrency(finalPrice)} <span className="text-[10px] font-bold text-gray-400">({lang === 'ta' ? 'வரியுடன்' : 'with tax'})</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => { setEditing(p); setShowForm(true) }}
                            className="px-2.5 py-1 bg-blue-50 text-[#0B3B82] rounded-lg text-xs font-bold flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>{lang === 'ta' ? 'திருத்துக' : 'Edit'}</span>
                          </button>
                          <button
                            onClick={() => setConfirmDelete(p)}
                            className="p-1.5 bg-red-50 text-[#D31018] rounded-lg text-xs hover:bg-red-100"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        </>
      )}

      {/* Add / Edit Product Modal with Image Upload */}
      {showForm && (
        <ProductFormModal
          product={editing}
          categories={categories}
          companyId={companyId}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); load() }}
        />
      )}

      {/* Full Photo Preview Modal */}
      {previewImage && (
        <Modal isOpen={true} onClose={() => setPreviewImage(null)} title={t('label_product_photo')} size="sm">
          <div className="p-2 text-center">
            <img
              src={previewImage}
              alt="Product full preview"
              className="max-h-80 mx-auto object-contain rounded-xl shadow-md border border-gray-200"
            />
            <div className="mt-4">
              <Button onClick={() => setPreviewImage(null)} variant="outline">
                {lang === 'ta' ? 'மூடு' : 'Close'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async () => {
          try {
            await deleteProduct(confirmDelete.id)
            toast.success(lang === 'ta' ? 'தயாரிப்பு நீக்கப்பட்டது' : 'Product deleted')
            load()
          } catch (err) {
            toast.error(lang === 'ta' ? 'நீக்குவதில் பிழை ஏற்பட்டது' : 'Failed to delete product')
          }
        }}
        title={lang === 'ta' ? 'தயாரிப்பை நீக்கவா?' : 'Delete Product?'}
        message={lang === 'ta' ? `"${confirmDelete?.name}"-ஐ நிச்சயமாக நீக்க விரும்புகிறீர்களா?` : `Are you sure you want to delete "${confirmDelete?.name}"? This action cannot be undone.`}
        confirmLabel={lang === 'ta' ? 'நீக்குக' : 'Delete'}
        danger
      />
    </div>
  )
}

function ProductFormModal({ product, categories, companyId, onClose, onSaved }) {
  const { t, lang } = useLanguage()
  const toast = useToast()
  const fileInputRef = useRef(null)

  const initialGst = product?.gst_percentage !== undefined ? Number(product.gst_percentage) : 5.00
  const initialBasePrice = product?.price ? Number(product.price) : ''
  const initialFinalPrice = initialBasePrice ? (initialBasePrice * (1 + initialGst / 100)).toFixed(2) : ''
  const initialEntity = product?.billing_entity || getProductEntity(product) || 'ns'
  const defaultHsnForEntity = (ent) => ent === 'ns' ? '0910' : (ent === 'pasta' ? '190230' : '1902')
  const initialHsn = product?.hsn_code || defaultHsnForEntity(initialEntity)

  const [form, setForm] = useState({
    name: product?.name || '',
    sku: product?.sku || '',
    hsn_code: initialHsn,
    billing_entity: initialEntity,
    category_id: product?.category_id || '',
    price: initialBasePrice !== '' ? String(initialBasePrice) : '',
    unit: product?.unit || 'Per Bag',
    gst_percentage: initialGst,
    barcode: product?.barcode || '',
    image_url: product?.image_url || '',
    is_active: product?.is_active ?? true,
  })

  const [finalPrice, setFinalPrice] = useState(initialFinalPrice)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [saving, setSaving] = useState(false)

  const QUICK_UNITS = ['Per Bag', 'Per Bundle', 'Per Box', 'Per Jar', 'kg', 'pcs', 'pkts']
  const GST_RATES = [5, 12, 18, 0]

  const handleBasePriceChange = (val) => {
    setForm(prev => ({ ...prev, price: val }))
    if (val === '' || isNaN(val)) {
      setFinalPrice('')
      return
    }
    const gst = Number(form.gst_percentage) || 0
    const final = Number(val) * (1 + gst / 100)
    setFinalPrice(final.toFixed(2))
  }

  const handleFinalPriceChange = (val) => {
    setFinalPrice(val)
    if (val === '' || isNaN(val)) {
      setForm(prev => ({ ...prev, price: '' }))
      return
    }
    const gst = Number(form.gst_percentage) || 0
    const base = Number(val) / (1 + gst / 100)
    setForm(prev => ({ ...prev, price: base.toFixed(2) }))
  }

  const handleGstChange = (newGst) => {
    setForm(prev => ({ ...prev, gst_percentage: newGst }))
    if (form.price !== '' && !isNaN(form.price)) {
      const final = Number(form.price) * (1 + (Number(newGst) || 0) / 100)
      setFinalPrice(final.toFixed(2))
    }
  }

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      toast.error(lang === 'ta' ? 'சரியான படக் கோப்பைத் தேர்ந்தெடுக்கவும்' : 'Please select a valid image file (PNG, JPG, WEBP)')
      return
    }

    setUploadingImage(true)
    try {
      const uploadedUrl = await uploadProductImage(file)
      if (uploadedUrl) {
        setForm(prev => ({ ...prev, image_url: uploadedUrl }))
        toast.success(lang === 'ta' ? 'புகைப்படம் வெற்றிகரமாக பதிவேற்றப்பட்டது!' : 'Product image uploaded successfully!')
      }
    } catch (err) {
      console.error('Image upload failed:', err)
      toast.error(lang === 'ta' ? 'படப் பதிவேற்றம் தோல்வியடைந்தது' : 'Image upload failed. Please try a different image.')
    } finally {
      setUploadingImage(false)
    }
  }

  const handleRemoveImage = () => {
    setForm(prev => ({ ...prev, image_url: '' }))
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) { toast.error(lang === 'ta' ? 'தயாரிப்பின் பெயர் தேவை' : 'Product name is required'); return }
    if (!form.price || Number(form.price) < 0) { toast.error(lang === 'ta' ? 'சரியான விலை தேவை' : 'Valid price is required'); return }

    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim(),
        hsn_code: form.hsn_code?.trim() || defaultHsnForEntity(form.billing_entity),
        price: Number(form.price),
        unit: form.unit.trim() || 'pcs',
        gst_percentage: Number(form.gst_percentage) || 0,
        barcode: form.barcode.trim(),
        category_id: form.category_id || null,
        image_url: form.image_url || '',
        is_active: form.is_active,
        billing_entity: form.billing_entity || 'ns',
      }

      let saved = null
      if (product) {
        try {
          saved = await updateProduct(product.id, payload)
        } catch (colErr) {
          const { billing_entity, ...rest } = payload
          try {
            saved = await updateProduct(product.id, rest)
          } catch (hsnErr) {
            const { hsn_code, ...baseRest } = rest
            saved = await updateProduct(product.id, baseRest)
          }
        }
        saveProductEntityOverride(product.id, form.billing_entity || 'ns')
        toast.success(lang === 'ta' ? 'தயாரிப்பு புதுப்பிக்கப்பட்டது' : 'Product updated')
      } else {
        try {
          saved = await createProduct(payload)
        } catch (colErr) {
          const { billing_entity, ...rest } = payload
          try {
            saved = await createProduct(rest)
          } catch (hsnErr) {
            const { hsn_code, ...baseRest } = rest
            saved = await createProduct(baseRest)
          }
        }
        if (saved?.id) {
          saveProductEntityOverride(saved.id, form.billing_entity || 'ns')
        }
        toast.success(lang === 'ta' ? 'தயாரிப்பு உருவாக்கப்பட்டது' : 'Product created')
      }
      onSaved()
    } catch (err) {
      toast.error(err.message || (lang === 'ta' ? 'சேமிப்பதில் பிழை ஏற்பட்டது' : 'Failed to save product'))
    } finally {
      setSaving(false)
    }
  }

  const baseNum = Number(form.price) || 0
  const gstPct = Number(form.gst_percentage) || 0
  const taxAmount = (baseNum * (gstPct / 100))
  const finalNum = baseNum + taxAmount

  return (
    <Modal isOpen={true} onClose={onClose} title={product ? t('modal_edit_product') : t('modal_add_product')} size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* 1. Product Tax Entity / Billing Category Selector (NS Asafoetida, Vermicelli, Pasta) */}
        <div className="bg-gradient-to-r from-blue-50/70 via-amber-50/50 to-orange-50/70 p-3 sm:p-3.5 rounded-2xl border border-gray-200 shadow-2xs">
          <label className="text-xs font-black text-gray-900 mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#0B3B82]" />
              <span>{lang === 'ta' ? 'பில்லிங் நிறுவனம் / தயாரிப்பு வகை *' : 'Tax & Billing Entity *'}</span>
            </span>
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              {lang === 'ta' ? 'இன்வாய்ஸ் நிறுவனம்' : 'Assigns Invoice Entity'}
            </span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              {
                id: 'ns',
                title: lang === 'ta' ? 'என்.எஸ் பெருங்காயம்' : 'NS Asafoetida',
                sub: 'N.S. MUTHIAH & SONS',
                icon: '⭐',
                activeClass: 'bg-blue-50 border-[#0B3B82] text-[#0B3B82] ring-2 ring-[#0B3B82]/20'
              },
              {
                id: 'vermicelli',
                title: lang === 'ta' ? 'சேமியா' : 'Vermicelli',
                sub: 'R.Padmavathi & Co',
                icon: '🌾',
                activeClass: 'bg-amber-50 border-amber-600 text-amber-950 ring-2 ring-amber-500/20'
              },
              {
                id: 'pasta',
                title: lang === 'ta' ? 'பாஸ்தா' : 'Pasta',
                sub: 'M.Ramachandran & Bror',
                icon: '🍝',
                activeClass: 'bg-orange-50 border-orange-600 text-orange-950 ring-2 ring-orange-500/20'
              }
            ].map((ent) => {
              const isSelected = form.billing_entity === ent.id
              return (
                <button
                  key={ent.id}
                  type="button"
                  onClick={() => setForm((prev) => {
                    const nextEntity = ent.id
                    const shouldAutoUpdateHsn = !prev.hsn_code || prev.hsn_code === '0910' || prev.hsn_code === '1902' || prev.hsn_code === '190230'
                    return {
                      ...prev,
                      billing_entity: nextEntity,
                      hsn_code: shouldAutoUpdateHsn ? defaultHsnForEntity(nextEntity) : prev.hsn_code
                    }
                  })}
                  className={`p-2.5 sm:p-3 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-2 shadow-2xs ${
                    isSelected
                      ? `${ent.activeClass} font-black shadow-xs`
                      : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xl shrink-0">{ent.icon}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-black truncate">{ent.title}</p>
                      <p className="text-[10px] text-gray-500 font-medium truncate">{ent.sub}</p>
                    </div>
                  </div>
                  {isSelected && (
                    <div className="w-5 h-5 rounded-full bg-current text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Product Image Upload Section */}
        <div>
          <label className="text-xs font-bold text-gray-700 mb-1.5 block">
            {t('label_product_photo')}
          </label>

          <div className="flex items-center gap-4 p-3 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-300">
            {/* Image Preview */}
            <div className="w-20 h-20 rounded-xl bg-white border border-gray-200 overflow-hidden flex items-center justify-center relative shrink-0 shadow-xs">
              {form.image_url ? (
                <>
                  <img
                    src={form.image_url}
                    alt="Preview"
                    className="w-full h-full object-contain p-1"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="absolute top-1 right-1 w-5 h-5 bg-red-600 hover:bg-red-700 text-white rounded-full flex items-center justify-center text-[10px] shadow"
                    title="Remove Image"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </>
              ) : (
                <div className="text-center p-2 text-gray-400">
                  <ImageIcon className="w-6 h-6 mx-auto mb-1 opacity-60" />
                  <span className="text-[9px] block">{t('no_photo')}</span>
                </div>
              )}
            </div>

            {/* Upload Buttons */}
            <div className="flex-1 min-w-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
                id="product-image-upload"
                disabled={uploadingImage}
              />
              <label
                htmlFor="product-image-upload"
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  uploadingImage
                    ? 'bg-gray-200 text-gray-500 cursor-wait'
                    : 'bg-[#0B3B82] hover:bg-[#072B63] text-white shadow-xs'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingImage ? (lang === 'ta' ? 'பதிவேற்றப்படுகிறது...' : 'Uploading Image...') : form.image_url ? t('btn_change_photo') : t('btn_upload_photo')}</span>
              </label>

              <p className="text-[10px] text-gray-500 mt-1.5">
                {t('photo_hint')}
              </p>
            </div>
          </div>
        </div>

        <Input
          label={`${t('col_prod_name')} *`}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="e.g. N.S.Misky Kayam 50g x 40 pkts Bags"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label={t('col_sku')}
            value={form.sku}
            onChange={(e) => setForm({ ...form, sku: e.target.value })}
            placeholder="e.g. NS-BAG-50G"
          />

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-gray-700">
                {lang === 'ta' ? 'HSN / SAC குறியீடு *' : 'HSN / SAC Code *'}
              </label>
              <span className="text-[10px] text-gray-400 font-medium">{lang === 'ta' ? 'இன்வாய்ஸ்' : 'Invoice'}</span>
            </div>
            <Input
              value={form.hsn_code}
              onChange={(e) => setForm({ ...form, hsn_code: e.target.value })}
              placeholder="e.g. 0910"
              required
            />
            <div className="flex items-center gap-1 mt-1.5 flex-wrap">
              {[
                { code: '0910' },
                { code: '1902' },
                { code: '190230' }
              ].map(({ code }) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, hsn_code: code }))}
                  className={`px-1.5 py-0.5 text-[10px] font-bold rounded border cursor-pointer transition-all ${
                    form.hsn_code === code
                      ? 'bg-[#0B3B82] text-white border-[#0B3B82] shadow-2xs'
                      : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                  }`}
                  title={`Set HSN to ${code}`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>

          <Select
            label={t('col_category')}
            value={form.category_id}
            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
          >
            <option value="">{t('category_general')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>

        {/* Pricing & Tax Details Box (Matching Excel Price List) */}
        <div className="p-4 bg-gradient-to-br from-amber-50/60 via-red-50/30 to-blue-50/40 rounded-2xl border border-amber-200/80 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-amber-200/60 pb-2">
            <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-amber-700" />
              <span>{lang === 'ta' ? 'விலை மற்றும் வரி கணக்கீடு (Excel முறை)' : 'Price & GST Calculation (Excel Rate List)'}</span>
            </span>
            <span className="text-[11px] font-semibold text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-full border border-amber-300/60">
              {lang === 'ta' ? 'தானியங்கி கணக்கீடு' : 'Auto Bidirectional Calc'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* 1. Base Taxable Price */}
            <div>
              <label className="text-xs font-bold text-gray-700 mb-1 block">
                {lang === 'ta' ? '1. வரிக்கு முன் விலை (₹) *' : '1. Base Price (Excl. GST) ₹ *'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={form.price}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === '' || /^\d*\.?\d*$/.test(val)) {
                    handleBasePriceChange(val)
                  }
                }}
                placeholder="2310.48"
                required
                className="w-full px-3 py-2 text-sm font-semibold rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#0B3B82] focus:border-transparent bg-white shadow-inner"
              />
              <span className="text-[10px] text-gray-500 mt-1 block">
                {lang === 'ta' ? 'Taxable Amount' : 'Net Taxable'}
              </span>
            </div>

            {/* 2. GST Percentage */}
            <div>
              <label className="text-xs font-bold text-gray-700 mb-1 block">
                {lang === 'ta' ? '2. GST வரி (%)' : '2. GST Tax Rate (%)'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={form.gst_percentage}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === '' || /^\d*\.?\d*$/.test(val)) {
                    handleGstChange(val)
                  }
                }}
                placeholder="5.00"
                className="w-full px-3 py-2 text-sm font-semibold rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#0B3B82] focus:border-transparent bg-white shadow-inner"
              />
              <div className="flex gap-1.5 mt-1.5">
                {GST_RATES.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => handleGstChange(rate)}
                    className={`px-1.5 py-0.5 text-[10px] font-bold rounded-md transition-all ${
                      Number(form.gst_percentage) === rate
                        ? 'bg-[#0B3B82] text-white shadow-xs'
                        : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {rate}%
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Final Net Price (Incl. GST) */}
            <div>
              <label className="text-xs font-bold text-[#D31018] mb-1 block">
                {lang === 'ta' ? '3. வரியுடன் மொத்த விலை (₹)' : '3. Final Price (Incl. GST) ₹'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={finalPrice}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === '' || /^\d*\.?\d*$/.test(val)) {
                    handleFinalPriceChange(val)
                  }
                }}
                placeholder="2426.00"
                className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-red-300 focus:outline-none focus:ring-2 focus:ring-[#D31018] focus:border-transparent bg-red-50/40 text-red-950 shadow-inner"
              />
              <span className="text-[10px] text-gray-500 mt-1 block">
                {lang === 'ta' ? 'விற்பனை விலை (Selling Price)' : 'Total Net Selling Price'}
              </span>
            </div>
          </div>

          {/* Live Formula Display matching User's Excel Sheet */}
          <div className="bg-white/90 p-2.5 rounded-xl border border-amber-300/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-gray-600 font-medium">
                {lang === 'ta' ? 'கணக்கீடு:' : 'Formula:'}
              </span>
              <span className="font-semibold text-gray-800">
                ₹{baseNum.toFixed(2)}
              </span>
              <span className="text-gray-400 font-bold">+</span>
              <span className="font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                GST {gstPct}% = ₹{taxAmount.toFixed(2)}
              </span>
              <span className="text-gray-400 font-bold">=</span>
              <span className="font-extrabold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                ₹{finalNum.toFixed(2)}
              </span>
            </div>
            <span className="text-[10px] text-gray-500 italic">
              {lang === 'ta' ? '(Excel விலைப்பட்டியல் ஃபார்முலா)' : '(Matches Excel price sheet)'}
            </span>
          </div>
        </div>

        {/* Unit and Packaging Section */}
        <div>
          <label className="text-xs font-bold text-gray-700 mb-1 block">
            {t('col_unit')} / {lang === 'ta' ? 'அளவு முறை' : 'Packaging'}
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              placeholder="Per Bag / Per Bundle / Per Box / kg / pcs"
              className="flex-1 px-3 py-2 text-sm rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#0B3B82] focus:border-transparent bg-white"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {QUICK_UNITS.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setForm(prev => ({ ...prev, unit: u }))}
                className={`px-2 py-1 text-xs font-medium rounded-lg transition-all ${
                  form.unit === u
                    ? 'bg-[#0B3B82] text-white shadow-xs font-bold'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-200'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        <Input
          label={lang === 'ta' ? 'பார்-கோடு' : 'Barcode / EAN'}
          value={form.barcode}
          onChange={(e) => setForm({ ...form, barcode: e.target.value })}
          placeholder="Scan barcode or enter code"
        />

        <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            className="rounded text-[#D31018] focus:ring-[#D31018]"
          />
          <span>{t('field_active_product')}</span>
        </label>

        <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('btn_cancel')}
          </Button>
          <Button
            type="submit"
            disabled={saving || uploadingImage}
            className="bg-[#0B3B82] hover:bg-[#072B63] text-white font-bold"
          >
            {saving ? t('btn_saving') : product ? t('btn_update') : t('btn_create_prod')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
