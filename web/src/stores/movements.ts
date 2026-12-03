import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import * as movementsApi from '@/api/movements'
import { getProduct } from '@/api/products'
import { HttpError } from '@/api/http'
import { useAuthStore } from './auth'
import { useProductStore } from './products'
import { errorMessage } from '@/utils/errors'
import { isWriteOff } from '@/utils/movementRules'
import { todayKey } from '@/utils/format'
import type { Id, Move, NewMovement, User } from '@/types'

// The delivery being unpacked: its next product is added to it (same supplier and invoice, the same day)
interface OpenDelivery {
  id: Id
  supplierId: Id
  invoiceNo: string | null
  day: string
}

export const useMovementStore = defineStore('movements', () => {
  const forProduct = ref<Move[]>([])
  const mine = ref<Move[]>([])
  const recent = ref<Move[]>([])
  const pending = ref<Move[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const saving = ref(false)

  const lastDelivery = ref<OpenDelivery | null>(null)

  // The Moves and My moves lists (one page) and the Move page
  const page = ref<movementsApi.MovementPage>({ items: [], total: 0, page: 1, perPage: 10, appliedValue: 0 })
  const pageLoading = ref(false)
  const pageError = ref<string | null>(null)
  const current = ref<Move | null>(null)
  const currentKey = ref('') // the key asked for: "w3" stays the page of request 3 after it is approved
  const currentLoading = ref(false)
  const currentError = ref<string | null>(null)
  const currentNotFound = ref(false)

  const pendingCount = computed(() => pending.value.length)

  function currentUser(): User {
    const auth = useAuthStore()
    if (!auth.user) throw new HttpError(401, 'Your session has expired, please log in again')
    return auth.user
  }

  async function load(target: typeof forProduct, request: () => Promise<Move[]>) {
    loading.value = true
    error.value = null
    try {
      target.value = await request()
    } catch (e) {
      error.value = errorMessage(e)
    } finally {
      loading.value = false
    }
  }

  const fetchByProduct = (productId: Id) => load(forProduct, () => movementsApi.listByProduct(productId))
  const fetchMine = () => load(mine, () => movementsApi.listByUser(currentUser().id))
  const fetchRecent = () => load(recent, () => movementsApi.listRecent())
  const fetchPending = () => load(pending, movementsApi.listPending)

  async function fetchPage(query: Omit<movementsApi.MovementQuery, 'userId'>, mineOnly: boolean) {
    pageLoading.value = true
    pageError.value = null
    try {
      page.value = await movementsApi.listMovements({ ...query, userId: mineOnly ? currentUser().id : undefined })
    } catch (e) {
      pageError.value = errorMessage(e)
    } finally {
      pageLoading.value = false
    }
  }

  async function fetchOne(key: string) {
    currentKey.value = key
    currentLoading.value = true
    currentError.value = null
    currentNotFound.value = false
    try {
      current.value = await movementsApi.getMoveFor(key, currentUser())
    } catch (e) {
      current.value = null
      if (e instanceof HttpError && e.status === 404) currentNotFound.value = true
      else currentError.value = errorMessage(e)
    } finally {
      currentLoading.value = false
    }
  }

  async function refreshProduct(productId: Id) {
    useProductStore().replace(await getProduct(productId))
  }

  async function purchase(input: NewMovement, user: User) {
    const open = lastDelivery.value
    const sameDelivery =
      open && open.supplierId === input.supplierId && open.invoiceNo === (input.invoiceNo?.trim() || null) && open.day === todayKey()
    if (sameDelivery) return movementsApi.addDeliveryLine(open.id, input, user)
    const { delivery, move } = await movementsApi.createDelivery(input, user)
    lastDelivery.value = { id: delivery.id, supplierId: delivery.supplierId, invoiceNo: delivery.invoiceNo, day: todayKey() }
    return move
  }

  // These throw on purpose: the form shows the message under the field
  async function create(input: NewMovement) {
    saving.value = true
    try {
      const user = currentUser()
      const move =
        input.reason === 'PURCHASE'
          ? await purchase(input, user)
          : isWriteOff(input.reason)
            ? await movementsApi.createWriteOff(input, user)
            : await movementsApi.recordMovement(input, user)
      forProduct.value = [move, ...forProduct.value]
      if (move.status === 'PENDING') pending.value = [...pending.value, move]
      await refreshProduct(input.productId)
      return move
    } finally {
      saving.value = false
    }
  }

  // Throws on purpose: the Adjust stock dialog shows the message under the field
  async function adjust(productId: Id, counted: number, note: string) {
    saving.value = true
    try {
      const move = await movementsApi.adjustStock(productId, counted, note, currentUser())
      forProduct.value = [move, ...forProduct.value]
      await refreshProduct(productId)
      return move
    } finally {
      saving.value = false
    }
  }

  // Approve or reject write-off request `id`: the Move page then shows the new state
  async function approve(id: Id) {
    const move = await movementsApi.approveWriteOff(id, currentUser())
    pending.value = pending.value.filter((m) => m.id !== id)
    if (currentKey.value === `w${id}`) current.value = move
    await refreshProduct(move.productId)
    return move
  }

  async function reject(id: Id, reason: string) {
    const move = await movementsApi.rejectWriteOff(id, reason, currentUser())
    pending.value = pending.value.filter((m) => m.id !== id)
    if (currentKey.value === move.key) current.value = move
    return move
  }

  return {
    forProduct,
    mine,
    recent,
    pending,
    loading,
    error,
    saving,
    lastDelivery,
    page,
    pageLoading,
    pageError,
    current,
    currentKey,
    currentLoading,
    currentError,
    currentNotFound,
    pendingCount,
    fetchByProduct,
    fetchMine,
    fetchRecent,
    fetchPending,
    fetchPage,
    fetchOne,
    create,
    adjust,
    approve,
    reject,
  }
})
