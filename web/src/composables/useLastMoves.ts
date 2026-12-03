import { ref } from 'vue'

// The moves shown by the last moves list, in order, for the "3 / 10 ‹ ›" pager on a move page (their keys)
const ids = ref<string[]>([])

export function useLastMoves() {
  return { ids }
}
