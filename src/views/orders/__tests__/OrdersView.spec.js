import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/api/orders', () => ({
  getOrders: vi.fn(),
  getOrder: vi.fn(),
  payOrder: vi.fn(),
  cancelOrder: vi.fn(),
}))
vi.mock('@/api/branches', () => ({ getBranches: vi.fn() }))
vi.mock('vue3-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { cancelOrder, getOrder, getOrders } from '@/api/orders'
import { useAuthStore } from '@/stores/auth'
import OrdersView from '../OrdersView.vue'

const readyOrder = {
  id: 6,
  order_number: 'B001-6',
  type: 'dine_in',
  status: 'ready',
  table: { id: 1, name: 'Dining 01' },
  items: [{ id: 1, item_name: 'Burger', variant_name: null, quantity: 2, notes: null }],
  total: '20.00',
  branch: { timezone: 'Asia/Yangon' },
  created_at: '2026-09-20T14:02:11+00:00',
}
const pendingOrder = { ...readyOrder, id: 7, order_number: 'B001-7', status: 'pending' }
const cancelledOrder = {
  ...readyOrder,
  status: 'cancelled',
  cancellation: {
    reason: 'Customer left',
    cancelled_by: { id: 2, name: 'Branch Manager' },
    cancelled_at: '2026-09-20T20:35:00+06:30',
  },
}

function dialogButton(label) {
  return [...document.querySelectorAll('[role="dialog"] button')].find(
    (button) => button.textContent.trim() === label,
  )
}

describe('OrdersView', () => {
  let mountedOrders

  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
    useAuthStore().user = { id: 1, roles: ['cashier'] }
  })

  afterEach(() => mountedOrders?.unmount())

  async function openOrder(order = readyOrder) {
    getOrders.mockResolvedValue({ data: [order] })
    getOrder.mockResolvedValue({ data: order })
    mountedOrders = mount(OrdersView, { attachTo: document.body })
    await flushPromises()
    await mountedOrders.find('tbody button').trigger('click')
    await flushPromises()
    return mountedOrders
  }

  async function enterReason() {
    dialogButton('Cancel order').click()
    await flushPromises()
    const field = document.querySelector('textarea')
    expect(document.activeElement).toBe(field)
    field.value = 'Customer left'
    field.dispatchEvent(new Event('input'))
    await flushPromises()
    return field
  }

  function allowCancellation() {
    useAuthStore().user = { roles: ['manager'], permissions: ['orders.cancel'], is_active: true }
  }

  it.each([
    [{ roles: ['cashier'], permissions: [], is_active: true }, 'ready'],
    [{ roles: ['cashier'], permissions: ['orders.cancel'], is_active: false }, 'ready'],
    [{ roles: ['manager'], permissions: [], is_active: true }, 'ready'],
    [{ roles: ['manager'], permissions: ['orders.cancel'], is_active: false }, 'ready'],
    [{ roles: ['manager'], permissions: ['orders.cancel'], is_active: true }, 'completed'],
    [{ roles: ['manager'], permissions: ['orders.cancel'], is_active: true }, 'cancelled'],
  ])('hides cancellation for %j on %s orders', async (user, status) => {
    useAuthStore().user = user
    await openOrder({ ...readyOrder, status })
    expect(document.querySelector('[role="dialog"]').textContent).toContain('B001-6')
    expect(dialogButton('Cancel order')).toBeUndefined()
  })

  it.each(['pending', 'preparing', 'ready'])('lets cashiers cancel %s orders', async (status) => {
    useAuthStore().user = { roles: ['cashier'], permissions: ['orders.cancel'], is_active: true }
    await openOrder({ ...readyOrder, status })
    await enterReason()
    cancelOrder.mockResolvedValue({ data: cancelledOrder })

    dialogButton('Confirm cancellation').click()
    await flushPromises()

    expect(cancelOrder).toHaveBeenCalledExactlyOnceWith(6, 'Customer left')
    expect(dialogButton('Cancel order')).toBeUndefined()
  })

  it('cancels once, refreshes the active list and shows audit details in history', async () => {
    allowCancellation()
    const wrapper = await openOrder()
    const field = await enterReason()
    expect(field.required).toBe(true)
    let finish
    cancelOrder.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    getOrders.mockResolvedValue({ data: [], summary: { ready: 0, cancelled: 1 } })

    const submit = dialogButton('Confirm cancellation')
    submit.click()
    submit.click()
    await flushPromises()
    expect(submit.disabled).toBe(true)
    expect(cancelOrder).toHaveBeenCalledExactlyOnceWith(6, 'Customer left')
    finish({ data: cancelledOrder })
    await flushPromises()

    expect(document.querySelector('[role="dialog"]').textContent).toContain('Branch Manager')
    expect(wrapper.text()).toContain('No ready orders')
    dialogButton('Close').click()
    getOrders.mockResolvedValue({ data: [cancelledOrder], summary: { cancelled: 1 } })
    getOrder.mockResolvedValue({ data: cancelledOrder })
    const tab = wrapper.findAll('[role="tab"]').find((item) => item.text().includes('Cancelled'))
    expect(tab.text()).toContain('1')
    await tab.trigger('click')
    await flushPromises()
    expect(getOrders).toHaveBeenLastCalledWith({
      branch_id: undefined,
      status: 'cancelled',
      page: 1,
    })
    await wrapper.find('tbody button').trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]').textContent).toContain('Customer left')
    expect(document.querySelector('time').dateTime).toBe(cancelledOrder.cancellation.cancelled_at)
  })

  it('keeps the reason when the server rejects it', async () => {
    allowCancellation()
    await openOrder(pendingOrder)
    const field = await enterReason()
    cancelOrder.mockRejectedValue({
      response: { status: 422, data: { errors: { reason: ['Enter a more specific reason.'] } } },
    })
    dialogButton('Confirm cancellation').click()
    await flushPromises()
    expect(field.value).toBe('Customer left')
    expect(document.querySelector('[role="alert"]').textContent).toContain(
      'Enter a more specific reason.',
    )
    expect(getOrder).toHaveBeenCalledTimes(1)
  })

  it('returns focus to the cancellation action when staff press Escape', async () => {
    allowCancellation()
    await openOrder()
    const field = await enterReason()
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(document.activeElement).toBe(dialogButton('Cancel order'))
    expect(dialogButton('Confirm cancellation')).toBeUndefined()
    expect(cancelOrder).not.toHaveBeenCalled()
  })

  it('refreshes detail and list when payment wins the conflict', async () => {
    allowCancellation()
    const wrapper = await openOrder()
    await enterReason()
    cancelOrder.mockRejectedValue({ response: { status: 409 } })
    getOrder.mockResolvedValue({ data: { ...readyOrder, status: 'completed' } })
    getOrders.mockResolvedValue({ data: [] })
    dialogButton('Confirm cancellation').click()
    await flushPromises()
    expect(document.querySelector('[role="dialog"]').textContent).toContain('completed')
    expect(dialogButton('Confirm cancellation')).toBeUndefined()
    expect(wrapper.text()).toContain('No ready orders')
  })

  it('preserves the reason and requires a successful refresh after an uncertain response', async () => {
    allowCancellation()
    await openOrder()
    const field = await enterReason()
    cancelOrder.mockRejectedValue(new Error('Network error'))
    getOrder.mockRejectedValueOnce(new Error('Network error'))
    dialogButton('Confirm cancellation').click()
    await flushPromises()
    expect(field.value).toBe('Customer left')
    expect(dialogButton('Confirm cancellation').disabled).toBe(true)

    dialogButton('Refresh order').click()
    await flushPromises()
    expect(field.value).toBe('Customer left')
    expect(dialogButton('Confirm cancellation').disabled).toBe(false)
    expect(cancelOrder).toHaveBeenCalledTimes(1)
  })

  it('loads the ready tab by default for non-admins without branch_id', async () => {
    getOrders.mockResolvedValue({
      data: [readyOrder],
      meta: { current_page: 1, last_page: 1 },
      summary: { ready: 1, pending: 0, preparing: 0, completed: 0 },
    })
    const wrapper = mount(OrdersView)
    await flushPromises()
    expect(getOrders).toHaveBeenCalledWith({ branch_id: undefined, status: 'ready', page: 1 })
    expect(wrapper.text()).toContain('B001-6')
    expect(wrapper.text()).toContain('2× Burger')
  })

  it('only offers Pay on ready orders', async () => {
    getOrders.mockResolvedValue({
      data: [readyOrder, pendingOrder],
      meta: { current_page: 1, last_page: 1 },
      summary: null,
    })
    const wrapper = mount(OrdersView)
    await flushPromises()
    const rows = wrapper.findAll('tbody tr')
    expect(rows[0].text()).toContain('Pay')
    expect(rows[1].text()).not.toContain('Pay')
  })

  it('reloads with the selected status tab', async () => {
    getOrders.mockResolvedValue({ data: [], meta: null, summary: null })
    const wrapper = mount(OrdersView)
    await flushPromises()
    await wrapper
      .findAll('[role="tab"]')
      .find((t) => t.text().includes('Pending'))
      .trigger('click')
    await flushPromises()
    expect(getOrders).toHaveBeenLastCalledWith({ branch_id: undefined, status: 'pending', page: 1 })
  })
})
