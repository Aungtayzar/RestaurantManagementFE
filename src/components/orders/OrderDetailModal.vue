<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/vue'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import BaseButton from '@/components/common/BaseButton.vue'
import { cancelOrder, getOrder } from '@/api/orders'
import { getPaymentReceipt } from '@/api/reports'
import OrderStatusBadge from './OrderStatusBadge.vue'
import { formatMoney, orderError } from './orderErrors'

const props = defineProps({
  orderId: { type: Number, default: null },
  paymentId: { type: Number, default: null },
  canCancel: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'pay', 'cancelled', 'stale'])

const order = ref(null)
const loading = ref(true)
const error = ref('')
const confirming = ref(false)
const reason = ref('')
const reasonInput = ref(null)
const closeButton = ref(null)
const cancelButton = ref(null)
const saving = ref(false)
const refreshRequired = ref(false)
const cancellationError = ref('')
let disposed = false

const eligible = computed(
  () =>
    props.canCancel &&
    !props.paymentId &&
    !order.value?.payment &&
    ['pending', 'preparing', 'ready'].includes(order.value?.status),
)
const reasonLength = computed(() => [...reason.value.trim()].length)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = props.paymentId
      ? await getPaymentReceipt(props.paymentId)
      : await getOrder(props.orderId)
    if (!disposed) order.value = result.data
  } catch (cause) {
    if (!disposed) error.value = orderError(cause, 'Could not load the order. Please try again.')
  } finally {
    if (!disposed) loading.value = false
  }
}

async function startCancellation() {
  confirming.value = true
  await nextTick()
  reasonInput.value?.focus()
}

async function endConfirmation() {
  confirming.value = false
  if (!refreshRequired.value) reason.value = ''
  await nextTick()
  const target = eligible.value ? cancelButton.value?.$el : closeButton.value
  target?.focus()
}

function close() {
  if (saving.value) return
  if (confirming.value) {
    if (!refreshRequired.value) cancellationError.value = ''
    endConfirmation()
  } else {
    emit('close')
  }
}

async function reconcileCancellation() {
  try {
    const result = await getOrder(props.orderId)
    if (disposed) return
    order.value = result.data
    refreshRequired.value = false
    if (eligible.value) cancellationError.value = 'The order is still active. You can try again.'
    else if (order.value.status === 'cancelled') cancellationError.value = ''
    else cancellationError.value = 'The order can no longer be cancelled.'
    if (!eligible.value) endConfirmation()
  } catch {
    if (!disposed) cancellationError.value = 'Refresh the order to confirm its current status.'
  } finally {
    if (!disposed) emit('stale')
  }
}

async function refreshCancellation() {
  if (saving.value) return
  saving.value = true
  await reconcileCancellation()
  saving.value = false
}

async function submitCancellation() {
  if (
    saving.value ||
    refreshRequired.value ||
    !eligible.value ||
    !reasonLength.value ||
    reasonLength.value > 255
  )
    return
  saving.value = true
  cancellationError.value = ''
  try {
    const result = await cancelOrder(order.value.id, reason.value.trim())
    if (disposed) return
    order.value = result.data
    emit('cancelled')
    endConfirmation()
  } catch (cause) {
    if (disposed) return
    cancellationError.value = orderError(
      cause,
      'Could not confirm whether the order was cancelled.',
    )
    const status = cause.response?.status
    if (!status || status === 408 || status === 409 || status >= 500) {
      refreshRequired.value = true
      await reconcileCancellation()
    }
  } finally {
    saving.value = false
  }
}

onMounted(load)
onUnmounted(() => (disposed = true))
</script>

<template>
  <Dialog open class="relative z-50" @close="close">
    <div class="fixed inset-0 bg-black/40" aria-hidden="true" />
    <div class="fixed inset-0 flex items-center justify-center p-4">
      <DialogPanel
        class="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
      >
        <div class="flex items-start justify-between gap-3">
          <DialogTitle class="text-secondary-900 text-lg font-semibold">{{
            confirming ? 'Cancel order' : paymentId ? 'Payment receipt' : 'Order details'
          }}</DialogTitle>
          <button
            ref="closeButton"
            type="button"
            class="text-secondary-400 hover:text-secondary-700"
            aria-label="Close"
            :aria-disabled="saving"
            @click="close"
          >
            <XMarkIcon class="size-5" />
          </button>
        </div>
        <p
          v-if="cancellationError"
          id="cancellation-error"
          role="alert"
          class="bg-danger-50 text-danger-700 mt-5 rounded-lg p-4 text-sm"
        >
          {{ cancellationError }}
        </p>

        <p v-if="loading" role="status" class="text-secondary-500 mt-6 text-sm">Loading order…</p>
        <div
          v-else-if="error"
          role="alert"
          class="bg-danger-50 text-danger-700 mt-5 rounded-lg p-4 text-sm"
        >
          {{ error }}
          <button type="button" class="ml-2 font-semibold underline" @click="load">Retry</button>
        </div>
        <form v-else-if="confirming" class="mt-4 space-y-4" @submit.prevent="submitCancellation">
          <p class="text-secondary-700 text-sm">
            Cancel <strong>{{ order.order_number }}</strong
            >? This will remove the order from active work and release its table if assigned.
          </p>
          <div>
            <label
              for="cancellation-reason"
              class="text-secondary-700 mb-1 block text-sm font-medium"
            >
              Reason
            </label>
            <textarea
              id="cancellation-reason"
              ref="reasonInput"
              v-model="reason"
              rows="3"
              required
              :readonly="saving"
              :aria-invalid="reasonLength > 255"
              :aria-describedby="
                cancellationError ? 'cancellation-limit cancellation-error' : 'cancellation-limit'
              "
              class="border-secondary-300 focus:border-primary-500 focus:ring-primary-100 w-full rounded-lg border px-3 py-2.5 text-sm focus:ring-2 focus:outline-none"
            />
            <p
              id="cancellation-limit"
              class="mt-1 text-sm"
              :class="reasonLength > 255 ? 'text-danger-700' : 'text-secondary-500'"
            >
              {{ reasonLength }} of 255 characters
            </p>
          </div>
          <div class="flex flex-wrap justify-end gap-3">
            <BaseButton variant="outline" :disabled="saving" @click="close">Back</BaseButton>
            <BaseButton
              v-if="refreshRequired"
              variant="outline"
              :loading="saving"
              @click="refreshCancellation"
            >
              Refresh order
            </BaseButton>
            <BaseButton
              type="submit"
              variant="danger"
              :loading="saving && !refreshRequired"
              :disabled="refreshRequired || !reasonLength || reasonLength > 255"
            >
              Confirm cancellation
            </BaseButton>
          </div>
        </form>
        <template v-else-if="order">
          <div class="mt-4 flex flex-wrap items-center gap-3">
            <span class="text-secondary-900 font-medium">{{ order.order_number }}</span>
            <OrderStatusBadge :status="order.status" />
          </div>
          <p class="text-secondary-500 mt-1 text-sm">
            {{ order.type === 'dine_in' ? `Dine-in · ${order.table?.name ?? ''}` : 'Takeaway' }}
            · {{ new Date(order.created_at).toLocaleString() }}
          </p>

          <ul class="divide-secondary-100 mt-5 divide-y">
            <li v-for="item in order.items" :key="item.id" class="flex justify-between gap-4 py-3">
              <div class="min-w-0">
                <p class="text-secondary-900 text-sm font-medium">
                  {{ item.quantity }}× {{ item.item_name }}
                </p>
                <p class="text-secondary-500 text-xs">
                  {{ item.variant_name ? `${item.variant_name} · ` : ''
                  }}{{ formatMoney(item.unit_price) }} each
                </p>
                <p v-if="item.notes" class="text-secondary-500 text-xs italic">
                  Note: {{ item.notes }}
                </p>
              </div>
              <span class="text-secondary-900 text-sm tabular-nums">{{
                formatMoney(item.line_total)
              }}</span>
            </li>
          </ul>

          <dl class="border-secondary-200 mt-2 space-y-1.5 border-t pt-4 text-sm">
            <div class="text-secondary-600 flex justify-between">
              <dt>Subtotal</dt>
              <dd class="tabular-nums">{{ formatMoney(order.subtotal) }}</dd>
            </div>
            <div class="text-secondary-600 flex justify-between">
              <dt>Tax ({{ formatMoney(order.tax_rate) }}%)</dt>
              <dd class="tabular-nums">{{ formatMoney(order.tax_amount) }}</dd>
            </div>
            <div class="text-secondary-600 flex justify-between">
              <dt>Service charge ({{ formatMoney(order.service_charge_rate) }}%)</dt>
              <dd class="tabular-nums">{{ formatMoney(order.service_charge_amount) }}</dd>
            </div>
            <div class="text-secondary-900 flex justify-between text-base font-semibold">
              <dt>Total</dt>
              <dd class="tabular-nums">{{ formatMoney(order.total) }}</dd>
            </div>
          </dl>

          <dl
            v-if="order.payment"
            class="border-secondary-200 mt-4 space-y-2 border-t pt-4 text-sm"
          >
            <div class="flex justify-between gap-4">
              <dt>Payment method</dt>
              <dd>{{ order.payment.payment_method }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt>Cash received</dt>
              <dd>{{ formatMoney(order.payment.amount_received) }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt>Change</dt>
              <dd>{{ formatMoney(order.payment.change_amount) }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt>Accepted by</dt>
              <dd>{{ order.payment.paid_by?.name }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt>Paid at</dt>
              <dd>
                {{
                  new Date(order.payment.paid_at).toLocaleString(undefined, {
                    timeZone: order.branch.timezone,
                  })
                }}<span class="text-secondary-500 block text-xs">{{ order.branch.timezone }}</span>
              </dd>
            </div>
          </dl>

          <dl
            v-if="order.cancellation"
            class="border-secondary-200 mt-4 space-y-2 border-t pt-4 text-sm"
          >
            <div>
              <dt class="font-medium">Cancellation reason</dt>
              <dd class="mt-1 wrap-break-word whitespace-pre-wrap">
                {{ order.cancellation.reason }}
              </dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt>Cancelled by</dt>
              <dd>{{ order.cancellation.cancelled_by.name }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt>Cancelled at</dt>
              <dd class="text-right">
                <time :datetime="order.cancellation.cancelled_at">
                  {{
                    new Date(order.cancellation.cancelled_at).toLocaleString(undefined, {
                      timeZone: order.branch.timezone,
                    })
                  }}
                </time>
                <span class="text-secondary-500 block text-xs">{{ order.branch.timezone }}</span>
              </dd>
            </div>
          </dl>

          <div class="mt-6 flex flex-wrap justify-end gap-3">
            <BaseButton
              v-if="eligible"
              ref="cancelButton"
              variant="danger-outline"
              @click="startCancellation"
            >
              Cancel order
            </BaseButton>
            <BaseButton variant="outline" @click="close">Close</BaseButton>
            <BaseButton v-if="order.status === 'ready'" @click="emit('pay', order)"
              >Take payment</BaseButton
            >
          </div>
        </template>
      </DialogPanel>
    </div>
  </Dialog>
</template>
