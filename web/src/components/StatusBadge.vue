<script setup lang="ts">
import { statusLabel } from '@/utils/format'
import type { MoveStatus } from '@/types'

defineProps<{ status: MoveStatus }>()

const KIND: Record<MoveStatus, string> = { APPLIED: 'ok', PENDING: 'warn', REJECTED: 'danger' }
</script>

<template>
  <span class="badge" :class="KIND[status]">{{ statusLabel(status) }}</span>
</template>
