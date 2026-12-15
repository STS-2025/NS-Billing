import { useState, useEffect } from 'react'
import { Plus, Trash2, Layers } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { getCategories, createCategory, deleteCategory } from '../../services/productService'
import { Card } from '../../components/common/Card'
import { Button } from '../../components/common/Button'
import { Modal } from '../../components/common/Modal'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { Input } from '../../components/common/Form'
import { EmptyState } from '../../components/common/EmptyState'
import { InlineLoader } from '../../components/common/Spinner'
import { useToast } from '../../components/common/Toast'

export function CategoriesPage() {
  const { companyId } = useAuth()
  const { t, lang } = useLanguage()
  const toast = useToast()
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(null)

  const load = async () => {
    setLoading(true)
    try {
      const data = await getCategories()
      setCategories(data || [])
    } catch (err) {
      toast.error(lang === 'ta' ? 'வகைகளை ஏற்றுவதில் பிழை' : 'Failed to load categories')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [companyId])

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!name.trim()) {
      toast.error(lang === 'ta' ? 'வகையின் பெயர் தேவை' : 'Category name is required')
      return
    }
    setSaving(true)
    try {
      await createCategory(companyId, name.trim())
      toast.success(lang === 'ta' ? 'வகை சேர்க்கப்பட்டது' : 'Category created successfully')
      setName('')
      setShowForm(false)
      load()
    } catch (err) {
      toast.error(err.message || 'Failed to create category')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (cat) => {
    try {
      await deleteCategory(cat.id)
      toast.success(lang === 'ta' ? 'வகை நீக்கப்பட்டது' : 'Category deleted')
      load()
    } catch (err) {
      toast.error(lang === 'ta' ? 'வகையை நீக்க முடியவில்லை' : 'Failed to delete category')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-[#0B3B82] tracking-tight">
            {lang === 'ta' ? 'பொருள் வகைகள் மேலாண்மை' : 'Product Categories'}
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            {lang === 'ta' ? 'அனைத்து கிளைகளுக்கும் பொதுவான பெருங்காய வகைகளை உருவாக்கவும்' : 'Organize NS Asafoetida products into shared categories across all branches'}
          </p>
        </div>
        <Button onClick={() => setShowForm(true)} className="bg-[#D31018] hover:bg-red-700 text-white font-bold">
          <Plus className="w-4 h-4" /> {lang === 'ta' ? 'வகை சேர்க்க' : 'Add Category'}
        </Button>
      </div>

      {loading ? (
        <InlineLoader message={lang === 'ta' ? 'வகைகள் ஏற்றப்படுகின்றன...' : 'Loading categories...'} />
      ) : categories.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={Layers}
            title={lang === 'ta' ? 'வகைகள் இன்னும் இல்லை' : 'No categories yet'}
            message={lang === 'ta' ? 'அனைத்து கிளைகளுக்கும் பயன்படுத்த புதிய வகையை சேர்க்கவும்.' : 'Create shared categories to organize products across all branches.'}
            action={
              <Button onClick={() => setShowForm(true)} className="bg-[#D31018] text-white">
                <Plus className="w-4 h-4" /> {lang === 'ta' ? 'வகை சேர்க்க' : 'Add Category'}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((c) => (
            <Card key={c.id} className="p-5 flex items-center justify-between hover:shadow-md transition-shadow border border-gray-200">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0B3B82] flex items-center justify-center font-bold">
                  <Layers className="w-5 h-5 text-[#0B3B82]" />
                </div>
                <span className="font-bold text-gray-900 text-sm">{c.name}</span>
              </div>
              <button
                onClick={() => setConfirmDelete(c)}
                className="p-2 rounded-lg hover:bg-red-50 text-red-500 transition-colors cursor-pointer"
                title={lang === 'ta' ? 'நீக்குக' : 'Delete'}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title={lang === 'ta' ? 'புதிய வகை சேர்க்க' : 'Add Shared Category'} size="sm">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label={lang === 'ta' ? 'வகையின் பெயர் *' : 'Category Name *'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Compounded Asafoetida, Pure Hing"
            autoFocus
            required
          />
          <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
            <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
              {t('btn_cancel')}
            </Button>
            <Button type="submit" disabled={saving} className="bg-[#0B3B82] text-white font-bold">
              {saving ? (lang === 'ta' ? 'சேமிக்கப்படுகிறது...' : 'Creating...') : (lang === 'ta' ? 'உருவாக்குக' : 'Create')}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => handleDelete(confirmDelete)}
        title={lang === 'ta' ? 'வகையை நீக்கவா?' : 'Delete Category?'}
        message={lang === 'ta' ? `"${confirmDelete?.name}" வகையை நீக்க விரும்புகிறீர்களா?` : `Delete "${confirmDelete?.name}"? Products in this category will remain uncategorized.`}
        confirmLabel={lang === 'ta' ? 'நீக்கு' : 'Delete'}
        danger
      />
    </div>
  )
}
