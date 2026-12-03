// Entities from PROPOSAL.md, shaped like the API (docs/api-contract.md). Dates are ISO strings.

export type Id = number

export const ROLES = ['STAFF', 'MANAGER'] as const
export type Role = (typeof ROLES)[number]

export const UNITS = ['CASE', 'BOX', 'BAG', 'PACK', 'PIECE'] as const
export type Unit = (typeof UNITS)[number]

export const MOVEMENT_TYPES = ['IN', 'OUT', 'ADJUST'] as const
export type MovementType = (typeof MOVEMENT_TYPES)[number]

export const REASONS = {
  IN: ['PURCHASE', 'RETURN_FROM_SHOP'],
  OUT: ['TO_SHOP', 'DAMAGED', 'EXPIRED', 'RETURN_TO_SUPPLIER'],
} as const
export type InReason = (typeof REASONS.IN)[number]
export type OutReason = (typeof REASONS.OUT)[number]
export type Reason = InReason | OutReason

// A write-off is a request: it needs a note and the manager's approval
export const WRITE_OFF_REASONS: readonly Reason[] = ['DAMAGED', 'EXPIRED', 'RETURN_TO_SUPPLIER']
export type WriteOffReason = 'DAMAGED' | 'EXPIRED' | 'RETURN_TO_SUPPLIER'
export type WriteOffStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

// passwordHash stays on the server
export interface User {
  id: Id
  fullName: string
  username: string
  phone: string
  role: Role
  isActive: boolean
  mustChangePassword: boolean
  createdAt: string
  updatedAt: string
}

export interface Category {
  id: Id
  name: string
  description: string
  createdAt: string
  updatedAt: string
}

export interface Supplier {
  id: Id
  name: string
  phone: string
  email: string
  address: string
  createdAt: string
  updatedAt: string
}

export interface Product {
  id: Id
  sku: string
  name: string
  categoryId: Id
  supplierIds: Id[] // the bridge table ProductSupplier
  preferredSupplierId: Id | null // one of supplierIds; null only when there is none
  unit: Unit
  costPrice: number
  quantity: number
  reorderLevel: number
  targetLevel: number
  isActive: boolean
  imageUrl: string | null
  createdAt: string
  updatedAt: string
}

// The stock ledger: every row is a real change of the quantity
export interface StockMovement {
  id: Id
  productId: Id
  userId: Id // who changed the stock
  type: MovementType
  reason: Reason | null // null for ADJUST
  change: number // signed: +12, -3
  quantityAfter: number
  unitCost: number
  deliveryId: Id | null // PURCHASE lines
  writeOffId: Id | null // the approved write-off
  note: string | null
  createdAt: string
}

export interface Delivery {
  id: Id
  supplierId: Id
  invoiceNo: string | null
  receivedById: Id
  receivedAt: string
}

export interface WriteOff {
  id: Id
  productId: Id
  reason: WriteOffReason
  quantity: number
  note: string
  supplierId: Id | null // RETURN_TO_SUPPLIER only
  status: WriteOffStatus
  requestedById: Id
  createdAt: string
  reviewedById: Id | null
  reviewedAt: string | null
  rejectReason: string | null
}

// One row of the moves lists, built in api/movements.ts: a stock movement (with its delivery or write-off),
// or a write-off request that has not changed the stock (pending or rejected)
export const MOVE_STATUSES = ['APPLIED', 'PENDING', 'REJECTED'] as const
export type MoveStatus = (typeof MOVE_STATUSES)[number]

export interface Move {
  key: string // "12" for movement 12, "w3" for write-off request 3: the address is /moves/<key>
  kind: 'movement' | 'writeOff'
  id: Id
  productId: Id
  userId: Id // who recorded it; for a write-off, who asked
  type: MovementType
  reason: Reason | null
  change: number
  quantityAfter: number // a request: the quantity now
  unitCost: number // a request: the cost price now
  status: MoveStatus
  supplierId: Id | null // the delivery's supplier, or the supplier of a return
  invoiceNo: string | null
  note: string | null
  reviewedById: Id | null
  rejectReason: string | null
  createdAt: string
}

export interface LoginInput {
  username: string
  password: string
}

// What the Record stock form sends; the server works out the rest
export interface NewMovement {
  productId: Id
  type: 'IN' | 'OUT'
  reason: Reason
  quantity: number
  supplierId: Id | null // PURCHASE and RETURN_TO_SUPPLIER
  invoiceNo: string | null // PURCHASE
  note: string | null
}

// What the manager types in the product form; the server keeps quantity (starts at 0), isActive and imageUrl
export type ProductInput = Pick<
  Product,
  'sku' | 'name' | 'categoryId' | 'supplierIds' | 'preferredSupplierId' | 'unit' | 'costPrice' | 'reorderLevel' | 'targetLevel'
>

export interface Page<T> {
  items: T[]
  total: number
  page: number
  perPage: number
}

export interface ApiError {
  status: number
  message: string
  fields?: Record<string, string>
}
