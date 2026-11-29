<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  BuildingStorefrontIcon,
  ChartBarIcon,
  CheckCircleIcon,
  ClockIcon,
  FireIcon,
  UsersIcon,
} from '@heroicons/vue/24/outline'
import { getBranches } from '@/api/branches'
import { getKitchenReport } from '@/api/reports'
import { getStaff } from '@/api/staff'
import { orderError } from '@/components/orders/orderErrors'
import { useAuthStore } from '@/stores/auth'
import DashboardPaymentReport from '@/components/reports/DashboardPaymentReport.vue'
import DashboardPopularMenu from '@/components/reports/DashboardPopularMenu.vue'

const auth = useAuthStore()
const canViewSales = computed(() =>
  auth.user?.roles?.some((role) => ['admin', 'manager', 'cashier'].includes(role)),
)
const isAdmin = computed(() => auth.user?.roles?.includes('admin'))
const canViewKitchenTeam = computed(() =>
  auth.user?.roles?.some((role) => ['admin', 'manager'].includes(role)),
)
const isKitchenStaff = computed(() => auth.user?.roles?.includes('kitchen'))
const canViewReport = computed(() => canViewKitchenTeam.value || isKitchenStaff.value)
function dateInput(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const today = new Date()
const branchTimezone = isKitchenStaff.value ? auth.user?.branch?.timezone : null
const reportDate = branchTimezone
  ? today.toLocaleDateString('sv-SE', { timeZone: branchTimezone })
  : dateInput(today)
const from = ref(reportDate)
const to = ref(reportDate)
const branchId = ref('')
const appliedFrom = ref(from.value)
const appliedTo = ref(to.value)
const appliedBranchId = ref(branchId.value)
const branches = ref([])
const popularBranchName = computed(() =>
  isAdmin.value
    ? (branches.value.find((branch) => String(branch.id) === branchId.value)?.name ?? '')
    : (auth.user?.branch?.name ?? auth.user?.branch_name ?? 'Your branch'),
)
const branchError = ref('')
const branchCount = ref(null)
const userCount = ref(null)
const userCountError = ref('')
const report = ref(null)
const error = ref('')
const loading = ref(false)
let requestId = 0
let disposed = false

const dateError = computed(() => {
  if (!from.value || !to.value) return 'Choose both dates.'
  const days =
    (Date.parse(`${to.value}T00:00:00Z`) - Date.parse(`${from.value}T00:00:00Z`)) / 86400000
  if (days < 0) return 'The end date must be on or after the start date.'
  if (days > 89) return 'The report period may not exceed 90 days.'
  return ''
})

const activeStatuses = [
  { key: 'pending', label: 'Pending', detail: 'Waiting to start', tone: 'warning' },
  { key: 'preparing', label: 'Preparing', detail: 'In the kitchen', tone: 'info' },
  { key: 'ready', label: 'Ready', detail: 'Ready for service', tone: 'success' },
]

function formatDuration(seconds) {
  if (seconds == null) return '—'
  const minutes = Math.floor(seconds / 60)
  return minutes ? `${minutes}m ${seconds % 60}s` : `${seconds}s`
}

async function loadReport() {
  if (dateError.value) {
    requestId++
    loading.value = false
    error.value = ''
    return
  }
  appliedFrom.value = from.value
  appliedTo.value = to.value
  appliedBranchId.value = branchId.value
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const result = await getKitchenReport({
      from: from.value,
      to: to.value,
      branch_id: isAdmin.value && branchId.value ? Number(branchId.value) : undefined,
    })
    if (!disposed && id === requestId) report.value = result.data
  } catch (cause) {
    if (!disposed && id === requestId)
      error.value = orderError(cause, 'Could not load the kitchen report. Please try again.')
  } finally {
    if (!disposed && id === requestId) loading.value = false
  }
}

async function loadBranches() {
  branchError.value = ''
  try {
    const all = []
    let page = 1
    let lastPage = 1
    do {
      const result = await getBranches({ page })
      if (disposed) return
      if (page === 1) branchCount.value = result.meta.total
      all.push(...(result.data ?? []))
      lastPage = result.meta?.last_page ?? 1
      page++
    } while (page <= lastPage)
    branches.value = all
  } catch (cause) {
    if (!disposed) branchError.value = orderError(cause, 'Could not load branches.')
  }
}

async function loadUserCount() {
  userCountError.value = ''
  try {
    const result = await getStaff({ per_page: 1 })
    if (!disposed) userCount.value = result.meta.total
  } catch (cause) {
    if (!disposed) userCountError.value = orderError(cause, 'Could not load the user count.')
  }
}

onMounted(() => {
  if (!canViewReport.value) return
  if (isAdmin.value) {
    loadBranches()
    loadUserCount()
  }
  loadReport()
})
watch([from, to, branchId], () => {
  if (canViewReport.value) loadReport()
})
onUnmounted(() => {
  disposed = true
  requestId++
})
</script>

<template>
  <section class="mx-auto max-w-[1500px] space-y-6 pb-8">
    <header class="border-secondary-200 overflow-hidden rounded-2xl border bg-white shadow-sm">
      <div class="bg-secondary-900 relative overflow-hidden px-5 py-6 sm:px-7">
        <div
          aria-hidden="true"
          class="bg-primary-500/15 absolute -top-20 right-0 size-64 rounded-full blur-3xl"
        />
        <div class="relative flex flex-wrap items-start justify-between gap-5">
          <div>
            <p class="text-primary-300 text-xs font-semibold tracking-widest uppercase">
              Restaurant overview
            </p>
            <h1 class="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">Dashboard</h1>
            <p class="text-secondary-300 mt-1 text-sm">Welcome back, {{ auth.user?.name }}.</p>
          </div>
          <RouterLink
            v-if="isKitchenStaff"
            :to="{ name: 'kitchen' }"
            class="bg-primary-600 hover:bg-primary-700 inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <FireIcon class="size-5" aria-hidden="true" />
            Open Kitchen Display
          </RouterLink>
          <div
            v-else
            class="bg-secondary-800/80 border-secondary-700 flex items-center gap-3 rounded-xl border px-4 py-3"
          >
            <FireIcon class="text-primary-400 size-6 shrink-0" aria-hidden="true" />
            <div>
              <p class="text-secondary-400 text-xs">Workspace</p>
              <p class="text-sm font-semibold text-white">Restaurant operations</p>
            </div>
          </div>
        </div>
      </div>
      <div
        v-if="canViewReport"
        class="flex flex-col gap-5 p-5 sm:px-7 lg:flex-row lg:items-end lg:justify-between"
      >
        <div>
          <p class="text-secondary-900 text-sm font-semibold">Reporting period</p>
          <div class="mt-2 flex flex-wrap items-end gap-3">
            <label class="text-secondary-600 flex flex-col gap-1.5 text-xs font-medium"
              >From
              <input
                v-model="from"
                type="date"
                class="border-secondary-300 focus:border-primary-500 focus:ring-primary-100 text-secondary-900 min-h-11 rounded-lg border bg-white px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                required
              />
            </label>
            <label class="text-secondary-600 flex flex-col gap-1.5 text-xs font-medium"
              >To
              <input
                v-model="to"
                type="date"
                class="border-secondary-300 focus:border-primary-500 focus:ring-primary-100 text-secondary-900 min-h-11 rounded-lg border bg-white px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                required
              />
            </label>
          </div>
        </div>
        <div v-if="isAdmin" class="flex items-end gap-2 lg:min-w-56">
          <BuildingStorefrontIcon
            class="text-primary-600 mb-3 size-5 shrink-0"
            aria-hidden="true"
          />
          <label class="text-secondary-600 flex w-full flex-col gap-1.5 text-xs font-medium">
            Branch
            <select
              v-model="branchId"
              class="border-secondary-300 focus:border-primary-500 focus:ring-primary-100 text-secondary-900 min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-sm focus:ring-2 focus:outline-none"
            >
              <option value="">All branches</option>
              <option v-for="branch in branches" :key="branch.id" :value="String(branch.id)">
                {{ branch.name }}
              </option>
            </select>
          </label>
        </div>
      </div>
      <template v-if="canViewReport">
        <p v-if="dateError" role="alert" class="text-danger-700 px-5 pb-4 text-sm sm:px-7">
          {{ dateError }}
        </p>
        <p v-if="branchError" role="alert" class="text-danger-700 px-5 pb-4 text-sm sm:px-7">
          {{ branchError }}
          <button type="button" class="underline" @click="loadBranches">Retry</button>
        </p>
      </template>
    </header>

    <section v-if="isAdmin" aria-label="Administration totals">
      <dl class="grid gap-4 sm:grid-cols-2">
        <div
          v-for="{ label, count, error: countError, icon } in [
            {
              label: 'Total branches',
              count: branchCount,
              error: branchError,
              icon: BuildingStorefrontIcon,
            },
            { label: 'Total users', count: userCount, error: userCountError, icon: UsersIcon },
          ]"
          :key="label"
          class="border-secondary-200 rounded-2xl border bg-white p-5 shadow-sm"
        >
          <dt
            class="text-secondary-600 flex items-center justify-between gap-3 text-sm font-medium"
          >
            {{ label }}
            <component :is="icon" class="text-primary-600 size-5" aria-hidden="true" />
          </dt>
          <dd class="text-secondary-950 mt-2" aria-live="polite">
            <span v-if="count !== null" class="text-3xl font-bold tabular-nums">{{ count }}</span>
            <span v-else class="text-secondary-600 text-sm">
              {{ countError ? 'Unavailable' : 'Loading…' }}
            </span>
          </dd>
        </div>
      </dl>
      <p v-if="userCountError" role="alert" class="text-danger-700 mt-3 text-sm">
        {{ userCountError }}
        <button type="button" class="underline" @click="loadUserCount">Retry</button>
      </p>
    </section>

    <DashboardPopularMenu
      v-if="canViewSales"
      :branch-id="branchId"
      :branch-name="popularBranchName"
      :is-admin="isAdmin"
    />

    <DashboardPaymentReport
      v-if="canViewSales"
      :from="appliedFrom"
      :to="appliedTo"
      :branch-id="isAdmin ? appliedBranchId : ''"
      :is-admin="isAdmin"
    />

    <template v-if="canViewReport">
      <p
        v-if="error"
        role="alert"
        class="border-danger-200 bg-danger-50 text-danger-700 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm"
      >
        <span>{{ error }}</span>
        <button
          type="button"
          class="focus:ring-danger-200 rounded font-semibold underline focus:ring-2 focus:outline-none"
          @click="loadReport"
        >
          Retry
        </button>
      </p>
      <div
        v-if="loading && !report"
        role="status"
        class="space-y-4"
        aria-label="Loading kitchen report"
      >
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div
            v-for="card in 4"
            :key="card"
            class="bg-secondary-200 h-36 animate-pulse rounded-2xl"
          />
        </div>
        <div class="bg-secondary-200 h-64 animate-pulse rounded-2xl" />
        <span class="sr-only">Loading kitchen report…</span>
      </div>
      <template v-if="report">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-primary-700 text-xs font-bold tracking-wider uppercase">
              Kitchen performance
            </p>
            <h2 class="text-secondary-950 mt-1 text-xl font-bold">{{ report.branch.name }}</h2>
          </div>
          <p class="text-secondary-500 text-xs sm:text-sm">
            {{ report.period.from }} – {{ report.period.to }} · {{ report.branch.timezone }}
          </p>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div
            class="bg-secondary-900 relative overflow-hidden rounded-2xl p-5 text-white shadow-sm"
          >
            <div
              aria-hidden="true"
              class="bg-primary-600/20 absolute -right-8 -bottom-12 size-36 rounded-full"
            />
            <div class="relative flex items-start justify-between gap-3">
              <p class="text-secondary-300 text-sm font-medium">Orders received</p>
              <span class="bg-primary-500/20 text-primary-300 rounded-xl p-2"
                ><ChartBarIcon class="size-5" aria-hidden="true"
              /></span>
            </div>
            <p class="relative mt-6 text-3xl font-bold tracking-tight tabular-nums">
              {{ report.summary.orders_received }}
            </p>
            <p class="text-secondary-400 relative mt-1 text-xs">Within selected dates</p>
          </div>
          <div class="border-secondary-200 rounded-2xl border bg-white p-5 shadow-sm">
            <div class="flex items-start justify-between gap-3">
              <p class="text-secondary-600 text-sm font-medium">Orders readied</p>
              <span class="bg-success-50 text-success-700 rounded-xl p-2"
                ><CheckCircleIcon class="size-5" aria-hidden="true"
              /></span>
            </div>
            <p class="text-secondary-950 mt-6 text-3xl font-bold tracking-tight tabular-nums">
              {{ report.summary.orders_readied }}
            </p>
            <p class="text-secondary-500 mt-1 text-xs">Within selected dates</p>
          </div>
          <div class="border-secondary-200 rounded-2xl border bg-white p-5 shadow-sm">
            <div class="flex items-start justify-between gap-3">
              <p class="text-secondary-600 text-sm font-medium">Active orders</p>
              <span class="bg-warning-50 text-warning-700 rounded-xl p-2"
                ><FireIcon class="size-5" aria-hidden="true"
              /></span>
            </div>
            <p class="text-secondary-950 mt-6 text-3xl font-bold tracking-tight tabular-nums">
              {{ report.live_active_orders.total }}
            </p>
            <p class="text-secondary-500 mt-1 text-xs">At last refresh</p>
          </div>
          <div class="border-secondary-200 rounded-2xl border bg-white p-5 shadow-sm">
            <div class="flex items-start justify-between gap-3">
              <p class="text-secondary-600 text-sm font-medium">Avg kitchen time</p>
              <span class="bg-info-50 text-info-700 rounded-xl p-2"
                ><ClockIcon class="size-5" aria-hidden="true"
              /></span>
            </div>
            <p class="text-secondary-950 mt-6 text-3xl font-bold tracking-tight tabular-nums">
              {{ formatDuration(report.durations_seconds.total_kitchen.average) }}
            </p>
            <p class="text-secondary-500 mt-1 text-xs">
              {{ report.durations_seconds.total_kitchen.sample_size }} timed orders
            </p>
          </div>
        </div>

        <div class="grid gap-4 lg:grid-cols-2">
          <section class="border-secondary-200 rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
            <div class="flex items-start justify-between gap-3">
              <div>
                <h3 class="text-secondary-950 text-lg font-bold">Order flow snapshot</h3>
                <p class="text-secondary-500 mt-1 text-sm">
                  Order counts from the last successful refresh
                </p>
              </div>
              <button
                type="button"
                aria-label="Refresh kitchen report"
                :disabled="loading || !!dateError"
                class="border-secondary-300 text-secondary-900 hover:bg-secondary-50 focus-visible:outline-primary-600 min-h-11 rounded-lg border px-3 text-sm font-semibold disabled:opacity-50"
                @click="loadReport"
              >
                {{ loading ? 'Refreshing…' : 'Refresh' }}
              </button>
            </div>
            <div class="mt-5 grid gap-3 sm:grid-cols-3">
              <div
                v-for="status in activeStatuses"
                :key="status.key"
                class="rounded-xl border p-4"
                :class="{
                  'border-warning-200 bg-warning-50/70': status.tone === 'warning',
                  'border-info-200 bg-info-50/70': status.tone === 'info',
                  'border-success-200 bg-success-50/70': status.tone === 'success',
                }"
              >
                <p class="text-secondary-700 text-sm font-semibold">{{ status.label }}</p>
                <p class="text-secondary-950 mt-3 text-2xl font-bold tabular-nums">
                  {{ report.live_active_orders[status.key] }}
                </p>
                <p class="text-secondary-500 mt-1 text-xs">{{ status.detail }}</p>
              </div>
            </div>
            <p class="text-secondary-500 mt-4 text-xs">
              This snapshot includes active orders across all dates.
            </p>
          </section>
          <section class="border-secondary-200 rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
            <div>
              <h3 class="text-secondary-950 text-lg font-bold">Preparation times</h3>
              <p class="text-secondary-500 mt-1 text-sm">Average and longest time by stage</p>
            </div>
            <div class="divide-secondary-100 mt-4 divide-y">
              <div
                v-for="[key, label] in [
                  ['queue', 'Queue'],
                  ['active_preparation', 'Active preparation'],
                  ['total_kitchen', 'Total kitchen'],
                ]"
                :key="key"
                class="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <span class="text-secondary-700 font-medium">{{ label }}</span>
                <span class="text-secondary-950 font-semibold tabular-nums"
                  >{{ formatDuration(report.durations_seconds[key].average) }}
                  <span class="text-secondary-400 mx-1 font-normal">avg</span>
                  <span class="text-secondary-500 font-normal"
                    >{{ formatDuration(report.durations_seconds[key].longest) }} longest</span
                  ></span
                >
              </div>
            </div>
            <p class="text-secondary-500 mt-2 text-xs">
              {{ report.durations_seconds.total_kitchen.sample_size }} timed orders ·
              {{ report.durations_seconds.excluded_orders }} excluded
            </p>
          </section>
        </div>

        <section class="border-secondary-200 overflow-hidden rounded-2xl border bg-white shadow-sm">
          <div class="flex flex-wrap items-center justify-between gap-2 px-5 py-5 sm:px-6">
            <div>
              <h3 class="text-secondary-950 text-lg font-bold">Daily activity</h3>
              <p class="text-secondary-500 mt-1 text-sm">
                Kitchen volume and pace across the period
              </p>
            </div>
            <ChartBarIcon class="text-primary-500 size-6" aria-hidden="true" />
          </div>
          <div
            v-if="!report.daily.length"
            class="border-secondary-100 border-t px-5 py-12 text-center"
          >
            <ChartBarIcon class="text-secondary-300 mx-auto size-8" aria-hidden="true" />
            <p class="text-secondary-600 mt-2 text-sm">No daily activity in this period.</p>
          </div>
          <div v-else class="max-h-96 overflow-auto">
            <table class="w-full min-w-[650px] text-left text-sm">
              <thead class="bg-secondary-50 text-secondary-600 sticky top-0 text-xs uppercase">
                <tr>
                  <th scope="col" class="px-5 py-3 font-semibold">Date</th>
                  <th scope="col" class="px-5 py-3 font-semibold">Received</th>
                  <th scope="col" class="px-5 py-3 font-semibold">Readied</th>
                  <th scope="col" class="px-5 py-3 font-semibold">Avg queue</th>
                  <th scope="col" class="px-5 py-3 font-semibold">Avg preparation</th>
                  <th scope="col" class="px-5 py-3 font-semibold">Avg total</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="day in report.daily"
                  :key="day.date"
                  class="border-secondary-100 hover:bg-secondary-50 border-t"
                >
                  <th
                    scope="row"
                    class="text-secondary-900 px-5 py-3 font-semibold whitespace-nowrap"
                  >
                    {{ day.date }}
                  </th>
                  <td class="px-5 py-3 tabular-nums">{{ day.orders_received }}</td>
                  <td class="px-5 py-3 tabular-nums">{{ day.orders_readied }}</td>
                  <td class="px-5 py-3">{{ formatDuration(day.average_queue_seconds) }}</td>
                  <td class="px-5 py-3">
                    {{ formatDuration(day.average_active_preparation_seconds) }}
                  </td>
                  <td class="px-5 py-3">{{ formatDuration(day.average_total_kitchen_seconds) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <div class="grid gap-4" :class="{ 'lg:grid-cols-2': canViewKitchenTeam }">
          <section class="border-secondary-200 rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
            <div class="flex items-center justify-between gap-3">
              <div>
                <h3 class="text-secondary-950 text-lg font-bold">Prepared items</h3>
                <p class="text-secondary-500 mt-1 text-sm">Most prepared during this period</p>
              </div>
              <FireIcon class="text-primary-500 size-6" aria-hidden="true" />
            </div>
            <p v-if="!report.prepared_items.length" class="text-secondary-500 mt-4 text-sm">
              No prepared items in this period.
            </p>
            <ol v-else class="divide-secondary-100 mt-4 divide-y text-sm">
              <li
                v-for="(item, index) in report.prepared_items"
                :key="`${item.item_name}-${item.variant_name}`"
                class="flex items-center justify-between gap-3 py-3"
              >
                <span class="flex min-w-0 items-center gap-3">
                  <span
                    class="bg-primary-50 text-primary-700 flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold"
                    >{{ index + 1 }}</span
                  >
                  <span class="text-secondary-900 min-w-0 font-medium"
                    >{{ item.item_name }}
                    <span v-if="item.variant_name" class="text-secondary-500 font-normal"
                      >({{ item.variant_name }})</span
                    >
                  </span>
                </span>
                <strong class="text-secondary-900 shrink-0 tabular-nums">{{
                  item.quantity
                }}</strong>
              </li>
            </ol>
          </section>
          <section
            v-if="canViewKitchenTeam && report.employees"
            class="border-secondary-200 rounded-2xl border bg-white p-5 shadow-sm sm:p-6"
          >
            <div class="flex items-center justify-between gap-3">
              <div>
                <h3 class="text-secondary-950 text-lg font-bold">Kitchen team</h3>
                <p class="text-secondary-500 mt-1 text-sm">Orders handled by staff</p>
              </div>
              <UsersIcon class="text-primary-500 size-6" aria-hidden="true" />
            </div>
            <p v-if="!report.employees.length" class="text-secondary-500 mt-4 text-sm">
              No kitchen activity in this period.
            </p>
            <div v-else class="mt-4 overflow-auto">
              <table class="w-full min-w-[420px] text-left text-sm">
                <thead class="text-secondary-500 text-xs uppercase">
                  <tr>
                    <th scope="col" class="pb-2 font-semibold">Name</th>
                    <th scope="col" class="pb-2 font-semibold">Started</th>
                    <th scope="col" class="pb-2 font-semibold">Readied</th>
                    <th scope="col" class="pb-2 font-semibold">Avg preparation</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="employee in report.employees"
                    :key="employee.user.id"
                    class="border-secondary-100 border-t"
                  >
                    <th scope="row" class="text-secondary-900 py-3 text-left font-semibold">
                      {{ employee.user.name }}
                    </th>
                    <td class="tabular-nums">{{ employee.orders_started }}</td>
                    <td class="tabular-nums">{{ employee.orders_readied }}</td>
                    <td class="tabular-nums">
                      {{ formatDuration(employee.average_active_preparation_seconds) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </template>
    </template>
  </section>
</template>
