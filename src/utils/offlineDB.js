import { openDB } from 'idb'

const DB_NAME = 'ns-billing-offline'
const DB_VERSION = 1

async function getDB() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('draft_bills')) {
        db.createObjectStore('draft_bills', { keyPath: 'localId' })
      }
      if (!db.objectStoreNames.contains('cached_products')) {
        db.createObjectStore('cached_products', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('cached_customers')) {
        db.createObjectStore('cached_customers', { keyPath: 'id' })
      }
    },
  })
}

export async function saveDraftBill(draft) {
  const db = await getDB()
  const localId = draft.localId || `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const record = {
    ...draft,
    localId,
    status: 'pending_sync',
    createdAt: draft.createdAt || new Date().toISOString(),
  }
  await db.put('draft_bills', record)
  return record
}

export async function getDraftBills() {
  const db = await getDB()
  return db.getAll('draft_bills')
}

export async function getPendingDraftBills() {
  const db = await getDB()
  const all = await db.getAll('draft_bills')
  return all.filter((d) => d.status === 'pending_sync')
}

export async function markDraftSynced(localId, invoiceNumber) {
  const db = await getDB()
  const draft = await db.get('draft_bills', localId)
  if (draft) {
    draft.status = 'synced'
    draft.invoiceNumber = invoiceNumber
    draft.syncedAt = new Date().toISOString()
    await db.put('draft_bills', draft)
  }
}

export async function markDraftError(localId, error) {
  const db = await getDB()
  const draft = await db.get('draft_bills', localId)
  if (draft) {
    draft.status = 'error'
    draft.error = error
    await db.put('draft_bills', draft)
  }
}

export async function deleteDraft(localId) {
  const db = await getDB()
  await db.delete('draft_bills', localId)
}

export async function cacheProducts(companyId, products) {
  const db = await getDB()
  const tx = db.transaction('cached_products', 'readwrite')
  await tx.store.clear()
  for (const p of products) {
    await tx.store.put({ ...p, companyId })
  }
  await tx.done
}

export async function getCachedProducts(companyId) {
  const db = await getDB()
  const all = await db.getAll('cached_products')
  return all.filter((p) => p.companyId === companyId)
}

export async function cacheCustomers(companyId, customers) {
  const db = await getDB()
  const tx = db.transaction('cached_customers', 'readwrite')
  await tx.store.clear()
  for (const c of customers) {
    await tx.store.put({ ...c, companyId })
  }
  await tx.done
}

export async function getCachedCustomers(companyId) {
  const db = await getDB()
  const all = await db.getAll('cached_customers')
  return all.filter((c) => c.companyId === companyId)
}
