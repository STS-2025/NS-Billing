import { supabase } from './supabase'

const LOCAL_STOCK_KEY = 'ns_local_branch_inventory'
const LOCAL_MOVEMENTS_KEY = 'ns_local_stock_movements'

// Helper to get local cache
function getLocalStockMap() {
  try {
    const raw = localStorage.getItem(LOCAL_STOCK_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch (e) {
    return {}
  }
}

function saveLocalStockMap(map) {
  try {
    localStorage.setItem(LOCAL_STOCK_KEY, JSON.stringify(map))
  } catch (e) {
    console.warn('Could not save local stock cache:', e)
  }
}

function getLocalMovements() {
  try {
    const raw = localStorage.getItem(LOCAL_MOVEMENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch (e) {
    return []
  }
}

function saveLocalMovement(movement) {
  try {
    const list = getLocalMovements()
    list.unshift({ ...movement, id: movement.id || `mov_${Date.now()}`, created_at: new Date().toISOString() })
    localStorage.setItem(LOCAL_MOVEMENTS_KEY, JSON.stringify(list.slice(0, 500)))
  } catch (e) {
    console.warn('Could not save local movement:', e)
  }
}

/**
 * Fetch full stock inventory across branches or for a single branch.
 * Gracefully merges Supabase ns_inventory with products & branches,
 * and maintains local offline backup.
 */
export async function getStockInventory({ branchId = null, search = '', categoryId = '', lowStockOnly = false } = {}) {
  // 1. Fetch active branches
  let branches = []
  try {
    const { data, error } = await supabase
      .from('ns_branches')
      .select('id, name, code, is_active')
      .order('name')
    if (!error && data) branches = data
  } catch (err) {
    console.warn('Error fetching branches for stock:', err)
  }

  // 2. Fetch active products
  let products = []
  try {
    const { data, error } = await supabase
      .from('ns_products')
      .select('id, name, sku, price, unit, gst_percentage, category_id, image_url, is_active')
      .order('name')
    if (!error && data) products = data
  } catch (err) {
    console.warn('Error fetching products for stock:', err)
  }

  // 3. Fetch categories for display
  let categories = []
  try {
    const { data, error } = await supabase
      .from('ns_categories')
      .select('id, name')
    if (!error && data) categories = data
  } catch (err) {
    console.warn('Error fetching categories for stock:', err)
  }
  const categoryMap = {}
  categories.forEach(c => { categoryMap[c.id] = c.name })

  // 4. Fetch Supabase ns_inventory
  let dbInventory = []
  let tableAvailable = false
  try {
    let query = supabase.from('ns_inventory').select('*')
    if (branchId) {
      query = query.eq('branch_id', branchId)
    }
    const { data, error } = await query
    if (!error && data) {
      dbInventory = data
      tableAvailable = true
    }
  } catch (err) {
    console.warn('ns_inventory table not yet queried or offline:', err)
  }

  // Build lookup maps
  const dbStockMap = {}
  dbInventory.forEach(inv => {
    dbStockMap[`${inv.branch_id}_${inv.product_id}`] = inv
  })

  const localStockMap = getLocalStockMap()

  // Target branches to build inventory for
  const targetBranches = branchId
    ? branches.filter(b => b.id === branchId)
    : branches

  // If no branches fetched from DB, create a default fallback branch so UI never shows blank
  const activeBranches = targetBranches.length > 0 ? targetBranches : [
    { id: branchId || 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf', name: 'Coimbatore', code: 'CBE', is_active: true }
  ]

  const items = []
  let totalStockQty = 0
  let totalStockValue = 0
  let lowStockCount = 0
  let outOfStockCount = 0

  for (const b of activeBranches) {
    for (const p of products) {
      const key = `${b.id}_${p.id}`
      const dbRecord = dbStockMap[key]
      const localRecord = localStockMap[key]

      // Quantity determination with timestamp-aware reconciliation
      let qty = 0
      let minAlert = 10
      let lastUpdated = null

      if (dbRecord && localRecord) {
        const dbTime = dbRecord.last_updated_at ? new Date(dbRecord.last_updated_at).getTime() : 0
        const localTime = localRecord.last_updated_at ? new Date(localRecord.last_updated_at).getTime() : 0
        if (localTime > dbTime) {
          qty = Number(localRecord.quantity) || 0
          minAlert = Number(localRecord.min_stock_alert) || 10
          lastUpdated = localRecord.last_updated_at
        } else {
          qty = Number(dbRecord.quantity) || 0
          minAlert = Number(dbRecord.min_stock_alert) || 10
          lastUpdated = dbRecord.last_updated_at
        }
      } else if (dbRecord) {
        qty = Number(dbRecord.quantity) || 0
        minAlert = Number(dbRecord.min_stock_alert) || 10
        lastUpdated = dbRecord.last_updated_at
      } else if (localRecord) {
        qty = Number(localRecord.quantity) || 0
        minAlert = Number(localRecord.min_stock_alert) || 10
        lastUpdated = localRecord.last_updated_at
      } else {
        // Default initial stock if new product
        qty = 0
        minAlert = 10
      }

      // Sync into local cache for resilience
      localStockMap[key] = {
        branch_id: b.id,
        product_id: p.id,
        quantity: qty,
        min_stock_alert: minAlert,
        last_updated_at: lastUpdated,
      }

      const basePrice = Number(p.price) || 0
      const gstPct = Number(p.gst_percentage) || 0
      const finalPrice = Math.round(basePrice * (1 + gstPct / 100) * 100) / 100
      const lineValue = Math.round(basePrice * qty * 100) / 100
      const lineFinalValue = Math.round(finalPrice * qty * 100) / 100

      let status = 'in_stock'
      if (qty <= 0) {
        status = 'out_of_stock'
        outOfStockCount++
      } else if (qty <= minAlert) {
        status = 'low_stock'
        lowStockCount++
      }

      totalStockQty += qty
      totalStockValue += lineFinalValue

      items.push({
        id: dbRecord?.id || `inv_${key}`,
        branch_id: b.id,
        branch_name: b.name,
        branch_code: b.code,
        product_id: p.id,
        product_name: p.name,
        product_sku: p.sku || '',
        product_image: p.image_url || '',
        category_id: p.category_id || '',
        category_name: categoryMap[p.category_id] || (p.category_id ? 'Category' : 'General'),
        unit: p.unit || 'Per Bag',
        base_price: basePrice,
        gst_percentage: gstPct,
        final_price: finalPrice,
        quantity: qty,
        min_stock_alert: minAlert,
        status,
        stock_value: lineValue,
        stock_final_value: lineFinalValue,
        last_updated_at: lastUpdated,
      })
    }
  }

  saveLocalStockMap(localStockMap)

  // Apply filters
  let filtered = items
  if (categoryId) {
    filtered = filtered.filter(i => i.category_id === categoryId)
  }
  if (search.trim()) {
    const s = search.toLowerCase()
    filtered = filtered.filter(i =>
      i.product_name.toLowerCase().includes(s) ||
      i.product_sku.toLowerCase().includes(s) ||
      i.branch_name.toLowerCase().includes(s) ||
      i.unit.toLowerCase().includes(s)
    )
  }
  if (lowStockOnly) {
    filtered = filtered.filter(i => i.status === 'low_stock' || i.status === 'out_of_stock')
  }

  return {
    items: filtered,
    branches,
    products,
    categories,
    tableAvailable,
    summary: {
      totalProducts: products.length,
      totalStockQty,
      totalStockValue,
      lowStockCount,
      outOfStockCount,
      totalTrackedRecords: items.length,
    }
  }
}

/**
 * Update stock for a specific branch and product.
 * Supports:
 * - 'inward': adds amount (received shipment)
 * - 'damage': deducts amount (spoilage / return)
 * - 'set': sets absolute stock quantity (inventory count)
 */
export async function updateBranchStock({
  branchId,
  productId,
  type = 'inward',
  quantity = 0,
  minStockAlert = 10,
  reason = '',
  userName = 'Branch Admin'
}) {
  if (!branchId || !productId) throw new Error('Branch ID and Product ID are required')

  const changeQty = Number(quantity) || 0
  const minAlert = Number(minStockAlert) >= 0 ? Number(minStockAlert) : 10

  // 1. Fetch current stock
  const key = `${branchId}_${productId}`
  const localMap = getLocalStockMap()
  let currentQty = localMap[key]?.quantity ? Number(localMap[key].quantity) : 0

  try {
    const { data } = await supabase
      .from('ns_inventory')
      .select('quantity, min_stock_alert')
      .eq('branch_id', branchId)
      .eq('product_id', productId)
      .maybeSingle()
    if (data && data.quantity != null) {
      currentQty = Number(data.quantity)
    }
  } catch (err) {
    // Fallback to local
  }

  // 2. Compute new stock
  let newQty = currentQty
  let movementDelta = changeQty

  if (type === 'inward') {
    newQty = currentQty + changeQty
    movementDelta = changeQty
  } else if (type === 'damage') {
    newQty = Math.max(0, currentQty - changeQty)
    movementDelta = -changeQty
  } else if (type === 'set') {
    newQty = Math.max(0, changeQty)
    movementDelta = newQty - currentQty
  }

  const nowIso = new Date().toISOString()

  // 3. Update local cache
  localMap[key] = {
    branch_id: branchId,
    product_id: productId,
    quantity: newQty,
    min_stock_alert: minAlert,
    last_updated_at: nowIso,
  }
  saveLocalStockMap(localMap)

  // 4. Save movement locally
  saveLocalMovement({
    branch_id: branchId,
    product_id: productId,
    movement_type: type,
    quantity: movementDelta,
    previous_stock: currentQty,
    new_stock: newQty,
    reason: reason || (type === 'inward' ? 'Stock Received' : type === 'damage' ? 'Damage / Reduction' : 'Physical Stock Audit'),
    user_name: userName,
  })

  // 5. Try updating Supabase ns_inventory & ns_stock_movements
  try {
    const { error: upsertErr } = await supabase
      .from('ns_inventory')
      .upsert({
        branch_id: branchId,
        product_id: productId,
        quantity: newQty,
        min_stock_alert: minAlert,
        last_updated_at: nowIso,
      }, { onConflict: 'branch_id,product_id' })

    if (upsertErr) console.warn('Supabase ns_inventory upsert notice:', upsertErr.message)

    await supabase
      .from('ns_stock_movements')
      .insert({
        branch_id: branchId,
        product_id: productId,
        movement_type: type,
        quantity: movementDelta,
        previous_stock: currentQty,
        new_stock: newQty,
        reason: reason || (type === 'inward' ? 'Stock Received' : type === 'damage' ? 'Damage / Reduction' : 'Physical Stock Audit'),
        user_name: userName,
      })
  } catch (err) {
    console.warn('Supabase inventory update error (using local storage):', err)
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ns_stock_updated', { detail: { branchId, productId, newQty } }))
  }

  return { previousQty: currentQty, newQty }
}

/**
 * Fetch stock movement logs
 */
export async function getStockMovements({ branchId = null, productId = null, limit = 50 } = {}) {
  let dbMovements = []
  try {
    let query = supabase
      .from('ns_stock_movements')
      .select('*, ns_products(name, unit, sku), ns_branches(name, code)')
      .order('created_at', { ascending: false })
      .limit(limit)

    if (branchId) query = query.eq('branch_id', branchId)
    if (productId) query = query.eq('product_id', productId)

    const { data, error } = await query
    if (!error && data && data.length > 0) {
      return data.map(m => ({
        ...m,
        product_name: m.ns_products?.name || 'Product',
        product_sku: m.ns_products?.sku || '',
        product_unit: m.ns_products?.unit || '',
        branch_name: m.ns_branches?.name || 'Branch',
        branch_code: m.ns_branches?.code || '',
      }))
    }
  } catch (err) {
    console.warn('Error fetching db movements:', err)
  }

  // Fallback to local movements
  let localList = getLocalMovements()
  if (branchId) localList = localList.filter(m => m.branch_id === branchId)
  if (productId) localList = localList.filter(m => m.product_id === productId)
  return localList.slice(0, limit)
}

/**
 * Automatically deduct inventory when a bill is generated
 */
export async function deductSaleStock({ branchId, items, invoiceNumber, salespersonName, syncRemote = true }) {
  if (!branchId || !items || items.length === 0) return

  const localMap = getLocalStockMap()
  const nowIso = new Date().toISOString()

  for (const item of items) {
    if (!item.product_id) continue
    const key = `${branchId}_${item.product_id}`
    const qtyDeducted = Number(item.quantity) || 1
    const current = localMap[key]?.quantity ? Number(localMap[key].quantity) : 0
    const newQty = Math.max(0, current - qtyDeducted)

    localMap[key] = {
      ...(localMap[key] || {}),
      branch_id: branchId,
      product_id: item.product_id,
      quantity: newQty,
      last_updated_at: nowIso,
    }

    if (syncRemote) {
      saveLocalMovement({
        branch_id: branchId,
        product_id: item.product_id,
        movement_type: 'sale',
        quantity: -qtyDeducted,
        previous_stock: current,
        new_stock: newQty,
        reason: `Bill #${invoiceNumber}`,
        user_name: salespersonName || 'Staff',
      })

      // Also attempt Supabase update only when remote deduction did not already happen in SQL RPC
      try {
        await supabase
          .from('ns_inventory')
          .upsert({
            branch_id: branchId,
            product_id: item.product_id,
            quantity: newQty,
            last_updated_at: nowIso,
          }, { onConflict: 'branch_id,product_id' })

        await supabase
          .from('ns_stock_movements')
          .insert({
            branch_id: branchId,
            product_id: item.product_id,
            movement_type: 'sale',
            quantity: -qtyDeducted,
            previous_stock: current,
            new_stock: newQty,
            reason: `Bill #${invoiceNumber}`,
            user_name: salespersonName || 'Staff',
          })
      } catch (e) {
        // Ignore
      }
    }
  }

  saveLocalStockMap(localMap)

  // Dispatch events to immediately notify salesperson billing & branch stock UI
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ns_stock_updated', { detail: { branchId, invoiceNumber } }))
    try {
      localStorage.setItem('ns_stock_sync_pulse', `${Date.now()}_${branchId}`)
    } catch (e) {
      // Ignore
    }
  }
}
