<script setup>
import { onUnmounted, ref, watch } from 'vue'
import { getMenu } from '@/api/pos'
import { rankPopularItems } from '@/components/menu/popularMenuItems'
import { orderError } from '@/components/orders/orderErrors'

const props = defineProps({
  branchId: { type: String, default: '' },
  branchName: { type: String, required: true },
  isAdmin: { type: Boolean, default: false },
})

const items = ref([])
const loading = ref(false)
const error = ref('')
let requestId = 0

async function load() {
  const id = ++requestId
  items.value = []
  error.value = ''
  loading.value = !props.isAdmin || Boolean(props.branchId)
  if (!loading.value) return

  try {
    const result = await getMenu({ branch_id: props.isAdmin ? Number(props.branchId) : undefined })
    if (id !== requestId) return
    items.value = rankPopularItems(result.data.flatMap((category) => category.items))
  } catch (cause) {
    if (id === requestId) error.value = orderError(cause, 'Could not load best-selling menu items.')
  } finally {
    if (id === requestId) loading.value = false
  }
}

watch(() => [props.isAdmin, props.branchId], load, { immediate: true })
onUnmounted(() => requestId++)
</script>

<template>
  <section
    aria-labelledby="dashboard-popular-heading"
    class="border-secondary-200 rounded-2xl border bg-white p-5 shadow-sm"
  >
    <h2 id="dashboard-popular-heading" class="text-secondary-950 text-xl font-bold">
      Best-selling menu items
    </h2>
    <p class="text-secondary-500 mt-1 text-sm">
      Last 30 days · Top 10 available items · Minimum 15 paid units sold
      <template v-if="branchName"> · {{ branchName }}</template>
    </p>
    <p v-if="isAdmin && !branchId" class="text-secondary-600 mt-4 text-sm">
      Choose a branch in the dashboard filters to see its best sellers.
    </p>
    <p v-else-if="loading" role="status" class="text-secondary-600 mt-4 text-sm">
      Loading best-selling menu items…
    </p>
    <p v-else-if="error" role="alert" class="text-danger-700 mt-4 text-sm">
      {{ error }}
      <button type="button" class="ml-2 font-semibold underline" @click="load">Retry</button>
    </p>
    <p v-else-if="!items.length" class="text-secondary-600 mt-4 text-sm">
      No available items sold at least 15 units in the last 30 days.
    </p>
    <ol v-else class="divide-secondary-100 mt-3 ml-6 list-decimal">
      <li v-for="item in items" :key="item.id" class="text-secondary-900 py-2 pl-1 text-sm">
        <div class="flex items-baseline justify-between gap-3">
          <span class="font-medium">{{ item.name }}</span>
          <span class="text-secondary-600 shrink-0 tabular-nums"
            >{{ item.quantity_sold }} sold</span
          >
        </div>
      </li>
    </ol>
  </section>
</template>
