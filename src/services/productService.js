import { supabase } from './supabase'

export async function getProducts(companyId, search = '') {
  let query = supabase
    .from('ns_products')
    .select(`
      id,
      name,
      sku,
      hsn_code,
      price,
      unit,
      gst_percentage,
      barcode,
      image_url,
      is_active,
      category_id,
      ns_categories ( id, name )
    `)
    .order('name', { ascending: true })

  if (search) {
    query = query.or(`name.ilike.%${search}%,sku.ilike.%${search}%,barcode.ilike.%${search}%,hsn_code.ilike.%${search}%`)
  }

  const { data, error } = await query
  if (error) throw error

  // Flatten categories alias for compatibility
  return (data || []).map(p => ({
    ...p,
    categories: p.ns_categories
  }))
}

/**
 * Uploads a product image with automatic fallback to optimized base64
 */
export async function uploadProductImage(file) {
  if (!file) return null

  // 1. Try uploading to Supabase Storage bucket 'product-images'
  try {
    const fileExt = file.name.split('.').pop()
    const fileName = `ns_product_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`
    const filePath = `products/${fileName}`

    const { data, error } = await supabase.storage
      .from('product-images')
      .upload(filePath, file, { cacheControl: '3600', upsert: true })

    if (!error && data) {
      const { data: publicUrlData } = supabase.storage
        .from('product-images')
        .getPublicUrl(filePath)
      if (publicUrlData?.publicUrl) {
        return publicUrlData.publicUrl
      }
    }
  } catch (storageErr) {
    console.warn('Storage upload warning, using resilient fallback:', storageErr)
  }

  // 2. Resilient Base64 Fallback
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const MAX_WIDTH = 500
        const MAX_HEIGHT = 500
        let width = img.width
        let height = img.height

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width
            width = MAX_WIDTH
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height
            height = MAX_HEIGHT
          }
        }

        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      }
      img.onerror = () => resolve(e.target.result)
      img.src = e.target.result
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export async function createProduct(product) {
  const { data, error } = await supabase
    .from('ns_products')
    .insert(product)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateProduct(id, updates) {
  const { data, error } = await supabase
    .from('ns_products')
    .update(updates)
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteProduct(id) {
  const { error } = await supabase
    .from('ns_products')
    .delete()
    .eq('id', id)
  if (error) throw error
}

export async function getCategories() {
  const { data, error } = await supabase
    .from('ns_categories')
    .select('*')
    .order('name', { ascending: true })
  if (error) throw error
  return data
}

export async function createCategory(companyId, name) {
  const { data, error } = await supabase
    .from('ns_categories')
    .insert({ name })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteCategory(id) {
  const { error } = await supabase
    .from('ns_categories')
    .delete()
    .eq('id', id)
  if (error) throw error
}
