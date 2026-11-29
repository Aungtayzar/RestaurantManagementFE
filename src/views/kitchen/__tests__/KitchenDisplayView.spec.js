import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/api/orders', () => ({ getOrders: vi.fn(), updateOrderStatus: vi.fn() }))
vi.mock('@/api/branches', () => ({ getBranches: vi.fn() }))
vi.mock('vue3-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { getOrders, updateOrderStatus } from '@/api/orders'
import { getBranches } from '@/api/branches'
import { useAuthStore } from '@/stores/auth'
import KitchenDisplayView from '../KitchenDisplayView.vue'

const pendingOrder = {
  id: 4,
  order_number: 'B001-4',
  type: 'takeaway',
  status: 'pending',
  table: null,
  items: [
    {
      id: 2,
      item_name: 'Chocolate Lava Cake',
      variant_name: 'Single Serving',
      quantity: 2,
      notes: 'No onions',
    },
  ],
  created_at: '2026-09-17T16:15:19+00:00',
}

const preparingOrder = {
  ...pendingOrder,
  id: 7,
  order_number: 'B001-7',
  type: 'dine_in',
  status: 'preparing',
  table: { id: 6, name: 'Dining 02' },
}

function mockOrderLists(pending = [pendingOrder], preparing = [preparingOrder]) {
  getOrders.mockImplementation(({ status }) =>
    Promise.resolve({ data: status === 'pending' ? pending : preparing }),
  )
}

describe('KitchenDisplayView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
    const auth = useAuthStore()
    auth.user = { id: 2, roles: ['kitchen'], branch: { id: 1, name: 'HQ Branch' } }
    mockOrderLists()
  })

  afterEach(() => vi.useRealTimers())

  it('loads pending and preparing tickets for the assigned branch', async () => {
    const wrapper = mount(KitchenDisplayView)
    await flushPromises()

    expect(getOrders).toHaveBeenCalledWith({ branch_id: undefined, status: 'pending', page: 1 })
    expect(getOrders).toHaveBeenCalledWith({ branch_id: undefined, status: 'preparing', page: 1 })
    expect(wrapper.text()).toContain('B001-4')
    expect(wrapper.text()).toContain('No onions')
    expect(wrapper.text()).toContain('Dining 02')
    wrapper.unmount()
  })

  it('removes remotely cancelled tickets on the next refresh and stops polling on unmount', async () => {
    vi.useFakeTimers()
    const wrapper = mount(KitchenDisplayView)
    await flushPromises()

    expect(getOrders).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('B001-4')
    mockOrderLists([])
    vi.advanceTimersByTime(10000)
    await flushPromises()
    expect(getOrders).toHaveBeenCalledTimes(4)
    expect(wrapper.text()).not.toContain('B001-4')

    wrapper.unmount()
    vi.advanceTimersByTime(20000)
    expect(getOrders).toHaveBeenCalledTimes(4)
  })

  it('pauses background refresh when hidden and refreshes on return', async () => {
    vi.useFakeTimers()
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    const wrapper = mount(KitchenDisplayView)
    await flushPromises()
    vi.advanceTimersByTime(20000)
    expect(getOrders).toHaveBeenCalledTimes(2)
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(getOrders).toHaveBeenCalledTimes(4)
    wrapper.unmount()
    hidden.mockRestore()
  })

  it('moves a pending ticket into preparing after a successful update', async () => {
    updateOrderStatus.mockResolvedValue({
      data: { ...pendingOrder, status: 'preparing', updated_at: '2026-09-21T21:14:03+06:30' },
    })
    const wrapper = mount(KitchenDisplayView)
    await flushPromises()
    mockOrderLists([], [preparingOrder, { ...pendingOrder, status: 'preparing' }])

    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Start preparing')
      .trigger('click')
    await flushPromises()

    expect(updateOrderStatus).toHaveBeenCalledWith(4, 'preparing')
    expect(wrapper.text()).not.toContain('Start preparing')
    expect(
      wrapper.findAll('button').filter((button) => button.text() === 'Mark as ready'),
    ).toHaveLength(2)
    wrapper.unmount()
  })

  it('removes a prepared ticket after marking it ready', async () => {
    updateOrderStatus.mockResolvedValue({ data: { ...preparingOrder, status: 'ready' } })
    const wrapper = mount(KitchenDisplayView)
    await flushPromises()
    mockOrderLists([pendingOrder], [])

    const readyButton = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Mark as ready')
    await readyButton.trigger('click')
    await flushPromises()

    expect(updateOrderStatus).toHaveBeenCalledWith(7, 'ready')
    expect(wrapper.text()).not.toContain('B001-7')
    wrapper.unmount()
  })

  it('reconciles immediately when a stale kitchen action conflicts', async () => {
    const wrapper = mount(KitchenDisplayView)
    await flushPromises()
    mockOrderLists([])
    updateOrderStatus.mockRejectedValue({ response: { status: 409 } })
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Start preparing')
      .trigger('click')
    await flushPromises()
    expect(wrapper.text()).not.toContain('B001-4')
    expect(wrapper.text()).toContain('B001-7')
    wrapper.unmount()
  })

  it('ignores an in-flight refresh and kitchen action after switching branches', async () => {
    useAuthStore().user = { roles: ['admin'] }
    getBranches.mockResolvedValue({
      data: [
        { id: 1, name: 'HQ' },
        { id: 2, name: 'North' },
      ],
    })
    const wrapper = mount(KitchenDisplayView)
    await flushPromises()
    const select = wrapper.get('select')
    await select.setValue('1')
    await flushPromises()
    let finishRefresh
    let finishAction
    getOrders.mockReturnValue(new Promise((resolve) => (finishRefresh = resolve)))
    updateOrderStatus.mockReturnValue(new Promise((resolve) => (finishAction = resolve)))
    await wrapper.get('button[aria-label="Refresh kitchen orders"]').trigger('click')
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Start preparing')
      .trigger('click')

    mockOrderLists([{ ...pendingOrder, id: 5, order_number: 'B002-5' }], [])
    await select.setValue('2')
    await flushPromises()
    finishRefresh({ data: [pendingOrder] })
    finishAction({ data: { ...pendingOrder, status: 'preparing' } })
    await flushPromises()
    expect(wrapper.text()).toContain('B002-5')
    expect(wrapper.text()).not.toContain('B001-4')
    expect(getOrders).toHaveBeenLastCalledWith({ branch_id: 2, status: 'preparing', page: 1 })
    wrapper.unmount()
  })
})
