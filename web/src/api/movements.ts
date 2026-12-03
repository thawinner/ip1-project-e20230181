import { http, HttpError } from './http'
import { getProduct, listAllProducts } from './products'
import { listSuppliers } from './suppliers'
import { listUsers } from './users'
import { checkAdjustment, checkMovement } from '@/utils/movementRules'
import { reasonLabel, todayKey } from '@/utils/format'
import { sortRows, type SortState } from '@/utils/sort'
import type {
  Delivery,
  Id,
  Move,
  MoveStatus,
  MovementType,
  NewMovement,
  Page,
  Product,
  Reason,
  StockMovement,
  User,
  WriteOff,
} from '@/types'

// ---------- Reading: the ledger and its two documents, as rows for the lists ----------

function movementRow(m: StockMovement, delivery?: Delivery, writeOff?: WriteOff): Move {
  return {
    key: String(m.id),
    kind: 'movement',
    id: m.id,
    productId: m.productId,
    userId: writeOff?.requestedById ?? m.userId,
    type: m.type,
    reason: m.reason,
    change: m.change,
    quantityAfter: m.quantityAfter,
    unitCost: m.unitCost,
    status: 'APPLIED',
    supplierId: delivery?.supplierId ?? writeOff?.supplierId ?? null,
    invoiceNo: delivery?.invoiceNo ?? null,
    note: writeOff?.note ?? m.note,
    reviewedById: writeOff?.reviewedById ?? null,
    rejectReason: null,
    createdAt: m.createdAt,
  }
}

// A write-off request that has not changed the stock: pending, or rejected
function requestRow(w: WriteOff, product: Product | undefined): Move {
  return {
    key: `w${w.id}`,
    kind: 'writeOff',
    id: w.id,
    productId: w.productId,
    userId: w.requestedById,
    type: 'OUT',
    reason: w.reason,
    change: -w.quantity,
    quantityAfter: product?.quantity ?? 0,
    unitCost: product?.costPrice ?? 0,
    status: w.status === 'REJECTED' ? 'REJECTED' : 'PENDING',
    supplierId: w.supplierId,
    invoiceNo: null,
    note: w.note,
    reviewedById: w.reviewedById,
    rejectReason: w.rejectReason,
    createdAt: w.createdAt,
  }
}

// Mock only: every movement plus the requests that did not change the stock, newest first.
// The real API answers GET /movements and GET /write-offs; the app puts them together the same way.
async function loadMoves(filter: { productId?: Id; since?: string } = {}): Promise<Move[]> {
  const [ledger, writeOffs, deliveries, products] = await Promise.all([
    http.get<StockMovement[]>('/movements', { productId: filter.productId, createdAt_gte: filter.since }),
    http.get<WriteOff[]>('/write-offs', { productId: filter.productId }),
    http.get<Delivery[]>('/deliveries'),
    listAllProducts(),
  ])
  const writeOffById = new Map(writeOffs.map((w) => [w.id, w]))
  const deliveryById = new Map(deliveries.map((d) => [d.id, d]))
  const productById = new Map(products.map((p) => [p.id, p]))
  const rows = [
    ...ledger.map((m) =>
      movementRow(
        m,
        m.deliveryId === null ? undefined : deliveryById.get(m.deliveryId),
        m.writeOffId === null ? undefined : writeOffById.get(m.writeOffId),
      ),
    ),
    ...writeOffs
      .filter((w) => w.status !== 'APPROVED' && (!filter.since || w.createdAt >= filter.since))
      .map((w) => requestRow(w, productById.get(w.productId))),
  ]
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
}

export function listByProduct(productId: Id) {
  return loadMoves({ productId })
}

export async function listByUser(userId: Id) {
  return (await loadMoves()).filter((m) => m.userId === userId)
}

export async function listRecent(limit = 6) {
  return (await loadMoves()).slice(0, limit)
}

// The Approvals page: oldest first
export async function listPending() {
  const [writeOffs, products] = await Promise.all([
    http.get<WriteOff[]>('/write-offs', { status: 'PENDING', _sort: 'createdAt', _order: 'asc' }),
    listAllProducts(),
  ])
  return writeOffs.map((w) => requestRow(w, products.find((p) => p.id === w.productId)))
}

// "12" is movement 12; "w3" is write-off request 3 (once approved, shown as its movement)
export async function getMove(key: string): Promise<Move> {
  const request = /^w(\d+)$/.exec(key)
  if (request) {
    const w = await http.get<WriteOff>(`/write-offs/${request[1]}`)
    if (w.status === 'APPROVED') {
      const [m] = await http.get<StockMovement[]>('/movements', { writeOffId: w.id })
      if (m) return movementRow(m, undefined, w)
    }
    return requestRow(w, await getProduct(w.productId))
  }
  if (!/^\d+$/.test(key)) throw new HttpError(404, 'Not found')
  const m = await http.get<StockMovement>(`/movements/${key}`)
  const [delivery, writeOff] = await Promise.all([
    m.deliveryId === null ? undefined : http.get<Delivery>(`/deliveries/${m.deliveryId}`),
    m.writeOffId === null ? undefined : http.get<WriteOff>(`/write-offs/${m.writeOffId}`),
  ])
  return movementRow(m, delivery, writeOff)
}

// Mock only: the real API answers 404 itself when a storekeeper asks for someone else's move (story 6)
export async function getMoveFor(key: string, user: User) {
  const move = await getMove(key)
  if (user.role === 'STAFF' && move.userId !== user.id) throw new HttpError(404, 'Not found')
  return move
}

export interface MovementQuery {
  userId?: Id // only this person's moves
  types?: readonly MovementType[] // any of these (empty = all)
  statuses?: readonly MoveStatus[]
  reasons?: readonly Reason[]
  since?: string // "2026-10-12": moves on or after this day
  search?: string
  sort?: SortState // newest first when not given
  page: number
  perPage: number
}

export interface MovementPage extends Page<Move> {
  appliedValue: number // value of the applied moves in the whole result, for the total row
}

// Mock only: json-server cannot search across products, people and suppliers, so the browser filters and
// pages here. The real API does it in one query: GET /movements?search=…&page=…
export async function listMovements(query: MovementQuery): Promise<MovementPage> {
  let items = await loadMoves({ since: query.since })
  if (query.userId !== undefined) items = items.filter((m) => m.userId === query.userId)
  const { types, statuses } = query
  if (types?.length) items = items.filter((m) => types.includes(m.type))
  if (statuses?.length) items = items.filter((m) => statuses.includes(m.status))
  const reasons = query.reasons
  if (reasons?.length) items = items.filter((m) => m.reason !== null && reasons.includes(m.reason))

  const text = query.search?.trim().toLowerCase()
  const sort = query.sort
  const byName = sort?.id === 'product' || sort?.id === 'user'
  const [products, users, suppliers] = text || byName
    ? await Promise.all([listAllProducts(), listUsers(), listSuppliers()])
    : [[], [], []]
  if (text) {
    items = items.filter((m) => {
      const product = products.find((p) => p.id === m.productId)
      const words = [
        product?.name,
        product?.sku,
        m.invoiceNo,
        m.note,
        users.find((u) => u.id === m.userId)?.fullName,
        suppliers.find((s) => s.id === m.supplierId)?.name,
      ]
      return words.some((w) => w?.toLowerCase().includes(text))
    })
  }

  items = sortRows(items, sort ?? null, {
    date: (m) => m.createdAt,
    product: (m) => products.find((p) => p.id === m.productId)?.name ?? '',
    type: (m) => m.type,
    reason: (m) => reasonLabel(m),
    quantity: (m) => m.change,
    user: (m) => users.find((u) => u.id === m.userId)?.fullName ?? '',
    value: (m) => m.change * m.unitCost,
    status: (m) => m.status,
  })

  const appliedValue = items
    .filter((m) => m.status === 'APPLIED')
    .reduce((sum, m) => sum + m.change * m.unitCost, 0)
  const start = (query.page - 1) * query.perPage
  return {
    items: items.slice(start, start + query.perPage),
    total: items.length,
    page: query.page,
    perPage: query.perPage,
    appliedValue,
  }
}

// ---------- Writing. Mock only: below, the browser does the server's work (checks, quantityAfter,
// the product's quantity). In M3 each function becomes one request, named above it. ----------

function now() {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 19)
}

const ARCHIVED = 'This product is archived. Restore it first'

async function activeProduct(id: Id) {
  const product = await getProduct(id)
  if (!product.isActive) throw new HttpError(409, ARCHIVED)
  return product
}

function checkInput(input: NewMovement, product: Product) {
  const errors = checkMovement(input, product)
  const first = Object.values(errors)[0]
  if (first) throw new HttpError(400, first, errors)
}

// One row in the ledger, and the product's quantity with it
async function changeStock(
  product: Product,
  user: User,
  row: Pick<StockMovement, 'type' | 'reason' | 'change'> & Partial<Pick<StockMovement, 'deliveryId' | 'writeOffId' | 'note'>>,
) {
  const quantityAfter = product.quantity + row.change
  const movement = await http.post<StockMovement>('/movements', {
    productId: product.id,
    userId: user.id,
    type: row.type,
    reason: row.reason,
    change: row.change,
    quantityAfter,
    unitCost: product.costPrice,
    deliveryId: row.deliveryId ?? null,
    writeOffId: row.writeOffId ?? null,
    note: row.note ?? null,
    createdAt: now(),
  })
  await http.patch(`/products/${product.id}`, { quantity: quantityAfter, updatedAt: now() })
  return movement
}

// POST /movements: goods back from the shop, or sent to the shop
export async function recordMovement(input: NewMovement, user: User): Promise<Move> {
  const product = await activeProduct(input.productId)
  checkInput(input, product)
  const change = input.type === 'IN' ? input.quantity : -input.quantity
  const movement = await changeStock(product, user, {
    type: input.type,
    reason: input.reason,
    change,
    note: input.note?.trim() || null,
  })
  return movementRow(movement)
}

async function addLine(delivery: Delivery, product: Product, quantity: number, user: User) {
  // A supplier who delivers a product joins its supplier list (and is preferred if it had none)
  if (!product.supplierIds.includes(delivery.supplierId)) {
    product = await http.patch<Product>(`/products/${product.id}`, {
      supplierIds: [...product.supplierIds, delivery.supplierId],
      preferredSupplierId: product.preferredSupplierId ?? delivery.supplierId,
      updatedAt: now(),
    })
  }
  const movement = await changeStock(product, user, { type: 'IN', reason: 'PURCHASE', change: quantity, deliveryId: delivery.id })
  return movementRow(movement, delivery)
}

// POST /deliveries: a new delivery with its first product (the form records one product at a time)
export async function createDelivery(input: NewMovement, user: User) {
  const product = await activeProduct(input.productId)
  checkInput(input, product)
  const delivery = await http.post<Delivery>('/deliveries', {
    supplierId: input.supplierId,
    invoiceNo: input.invoiceNo?.trim() || null,
    receivedById: user.id,
    receivedAt: now(),
  })
  return { delivery, move: await addLine(delivery, product, input.quantity, user) }
}

// POST /deliveries/:id/lines: the next product of the same delivery, by the person who received it, that day
export async function addDeliveryLine(deliveryId: Id, input: NewMovement, user: User) {
  const product = await activeProduct(input.productId)
  checkInput(input, product)
  const delivery = await http.get<Delivery>(`/deliveries/${deliveryId}`)
  if (delivery.receivedById !== user.id || delivery.receivedAt.slice(0, 10) !== todayKey()) {
    throw new HttpError(409, 'This delivery can no longer be changed')
  }
  return addLine(delivery, product, input.quantity, user)
}

// POST /write-offs: a storekeeper's request waits for the manager; a manager's own is approved at once
export async function createWriteOff(input: NewMovement, user: User): Promise<Move> {
  const product = await activeProduct(input.productId)
  checkInput(input, product)
  const manager = user.role === 'MANAGER'
  const writeOff = await http.post<WriteOff>('/write-offs', {
    productId: product.id,
    reason: input.reason,
    quantity: input.quantity,
    note: input.note?.trim() ?? '',
    supplierId: input.reason === 'RETURN_TO_SUPPLIER' ? input.supplierId : null,
    status: manager ? 'APPROVED' : 'PENDING',
    requestedById: user.id,
    createdAt: now(),
    reviewedById: manager ? user.id : null,
    reviewedAt: manager ? now() : null,
    rejectReason: null,
  })
  if (!manager) return requestRow(writeOff, product)
  const movement = await changeStock(product, user, {
    type: 'OUT',
    reason: writeOff.reason,
    change: -writeOff.quantity,
    writeOffId: writeOff.id,
  })
  return movementRow(movement, undefined, writeOff)
}

// PATCH /write-offs/:id/approve: the stock is checked again, then the movement is made
export async function approveWriteOff(id: Id, manager: User): Promise<Move> {
  const writeOff = await http.get<WriteOff>(`/write-offs/${id}`)
  if (writeOff.status !== 'PENDING') throw new HttpError(409, 'This write-off was already reviewed')
  const product = await getProduct(writeOff.productId)
  if (product.quantity < writeOff.quantity) throw new HttpError(400, `Not enough stock: only ${product.quantity} left`)
  const approved = await http.patch<WriteOff>(`/write-offs/${id}`, {
    status: 'APPROVED',
    reviewedById: manager.id,
    reviewedAt: now(),
  })
  const movement = await changeStock(product, manager, {
    type: 'OUT',
    reason: approved.reason,
    change: -approved.quantity,
    writeOffId: id,
  })
  return movementRow(movement, undefined, approved)
}

// PATCH /write-offs/:id/reject: needs a reason; the stock does not change
export async function rejectWriteOff(id: Id, reason: string, manager: User): Promise<Move> {
  const missing = 'Please give a reason for rejecting'
  if (!reason.trim()) throw new HttpError(400, missing, { rejectReason: missing })
  const writeOff = await http.get<WriteOff>(`/write-offs/${id}`)
  if (writeOff.status !== 'PENDING') throw new HttpError(409, 'This write-off was already reviewed')
  const rejected = await http.patch<WriteOff>(`/write-offs/${id}`, {
    status: 'REJECTED',
    rejectReason: reason.trim(),
    reviewedById: manager.id,
    reviewedAt: now(),
  })
  return requestRow(rejected, await getProduct(rejected.productId))
}

// POST /products/:id/adjust (story 8): counted 18 when the system says 20 saves an adjustment of -2 with the note
export async function adjustStock(productId: Id, counted: number, note: string, manager: User): Promise<Move> {
  const product = await activeProduct(productId)
  const errors = checkAdjustment(counted, note, product)
  const first = Object.values(errors)[0]
  if (first) throw new HttpError(400, first, errors)
  const movement = await changeStock(product, manager, {
    type: 'ADJUST',
    reason: null,
    change: counted - product.quantity,
    note: note.trim(),
  })
  return movementRow(movement)
}
