import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/api/branches', () => ({ getBranches: vi.fn() }))
vi.mock('@/api/pos', () => ({ getMenu: vi.fn() }))
vi.mock('@/api/staff', () => ({ getStaff: vi.fn() }))
vi.mock('@/api/reports', () => ({
  getKitchenReport: vi.fn(),
  getPaymentReport: vi.fn(),
  getPaymentReceipt: vi.fn(),
  downloadPaymentReport: vi.fn(),
}))

import { getBranches } from '@/api/branches'
import { getMenu } from '@/api/pos'
import { getKitchenReport, getPaymentReport } from '@/api/reports'
import { getStaff } from '@/api/staff'
import { useAuthStore } from '@/stores/auth'
import DashboardIndexView from '../DashboardIndexView.vue'

const report = {
  branch: { name: 'HQ Branch', timezone: 'Asia/Yangon' },
  period: { from: '2026-09-01', to: '2026-09-23' },
  summary: { orders_received: 2, orders_readied: 1 },
  live_active_orders: { pending: 1, preparing: 0, ready: 0, total: 1 },
  durations_seconds: {
    queue: { average: null, longest: null, sample_size: 0 },
    active_preparation: { average: null, longest: null, sample_size: 0 },
    total_kitchen: { average: null, longest: null, sample_size: 0 },
    excluded_orders: 1,
  },
  daily: [],
  prepared_items: [],
  employees: [],
}

describe('dashboard kitchen report', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-29T12:00:00Z'))
    setActivePinia(createPinia())
    getBranches.mockResolvedValue({
      data: [{ id: 1, name: 'HQ Branch' }],
      meta: { total: 1, last_page: 1 },
    })
    getStaff.mockResolvedValue({ data: [{ id: 1 }], meta: { total: 52 } })
    getMenu.mockResolvedValue({
      data: [
        { id: 1, items: [{ id: 2, name: 'Tea', is_popular: true, quantity_sold: 15 }] },
        {
          id: 2,
          items: [
            { id: 3, name: 'Curry', is_popular: true, quantity_sold: 22 },
            { id: 4, name: 'Soup', is_popular: false, quantity_sold: 0 },
          ],
        },
      ],
    })
    getKitchenReport.mockResolvedValue({ data: report })
    getPaymentReport.mockResolvedValue({
      data: {
        period: { today: true },
        summary: {
          total_collected: '230.00',
          dine_in_total: '115.00',
          takeaway_total: '115.00',
          paid_order_count: 2,
          subtotal: '200.00',
          tax_amount: '10.00',
          service_charge_amount: '20.00',
        },
        branches: [{ id: 1, name: 'HQ', from: '2026-10-02', to: '2026-10-02' }],
        cashiers: [],
      },
    })
  })

  afterEach(() => vi.useRealTimers())

  it('shows all branch and user totals even when a branch report is selected', async () => {
    useAuthStore().user = { roles: ['admin'] }
    getBranches
      .mockResolvedValueOnce({
        data: [{ id: 1, name: 'HQ Branch' }],
        meta: { total: 2, last_page: 2 },
      })
      .mockResolvedValueOnce({
        data: [{ id: 2, name: 'Central' }],
        meta: { total: 2, last_page: 2 },
      })
    const wrapper = mount(DashboardIndexView)
    const summary = '[aria-label="Administration totals"]'
    expect(wrapper.get(summary).text()).toContain('Loading')
    await flushPromises()

    await wrapper.get('header select').setValue('2')
    await flushPromises()
    const cards = wrapper.get(summary).findAll('dl > div')
    expect(cards.map((card) => [card.get('dt').text(), card.get('dd').text()])).toEqual([
      ['Total branches', '2'],
      ['Total users', '52'],
    ])
    expect(getStaff).toHaveBeenCalledExactlyOnceWith({ per_page: 1 })
    wrapper.unmount()
  })

  it('keeps the branch total visible when the user total fails and can be retried', async () => {
    useAuthStore().user = { roles: ['admin'] }
    getStaff.mockRejectedValueOnce(new Error('Network error'))
    const wrapper = mount(DashboardIndexView)
    await flushPromises()

    const summary = wrapper.get('[aria-label="Administration totals"]')
    expect(summary.findAll('dd').map((total) => total.text())).toEqual(['1', 'Unavailable'])
    expect(summary.get('[role="alert"]').text()).toContain('Could not load the user count.')
    getStaff.mockResolvedValueOnce({ data: [], meta: { total: 0 } })
    await summary.get('button').trigger('click')
    await flushPromises()

    expect(summary.findAll('dd').map((total) => total.text())).toEqual(['1', '0'])
    expect(summary.find('[role="alert"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it.each(['manager', 'cashier'])('shows branch best sellers to a %s', async (role) => {
    useAuthStore().user = { roles: [role], branch: { id: 9, name: 'Central' } }
    const wrapper = mount(DashboardIndexView)
    await flushPromises()
    expect(wrapper.find('[aria-label="Administration totals"]').exists()).toBe(false)
    expect(getStaff).not.toHaveBeenCalled()
    expect(getMenu).toHaveBeenCalledWith({ branch_id: undefined })
    const report = wrapper.get('[aria-labelledby="dashboard-popular-heading"]')
    expect(report.text()).toContain('Central')
    expect(report.text()).toContain('Last 30 days')
    const rows = report.findAll('li')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('Curry')
    expect(rows[0].text()).toContain('22 sold')
    expect(rows[1].text()).toContain('Tea')
    wrapper.unmount()
  })

  it('uses the admin dashboard branch selection for best sellers', async () => {
    useAuthStore().user = { roles: ['admin'] }
    const wrapper = mount(DashboardIndexView)
    await flushPromises()
    const heading = '[aria-labelledby="dashboard-popular-heading"]'
    expect(wrapper.get(heading).text()).toContain('Choose a branch')
    expect(getMenu).not.toHaveBeenCalled()
    await wrapper.get('header select').setValue('1')
    await flushPromises()
    expect(getMenu).toHaveBeenCalledExactlyOnceWith({ branch_id: 1 })
    expect(wrapper.get(heading).text()).toContain('Curry')
    await wrapper.get('header select').setValue('')
    await flushPromises()
    expect(wrapper.get(heading).text()).not.toContain('Curry')
    wrapper.unmount()
  })

  it('allows a failed best-seller request to be retried and shows an empty result', async () => {
    useAuthStore().user = { roles: ['cashier'] }
    getMenu.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ data: [] })
    const wrapper = mount(DashboardIndexView)
    await flushPromises()
    const report = wrapper.get('[aria-labelledby="dashboard-popular-heading"]')
    expect(report.get('[role="alert"]').text()).toContain('Could not load best-selling menu items')
    await report.get('button').trigger('click')
    await flushPromises()
    expect(report.text()).toContain('No available items sold at least 15 units in the last 30 days.')
    wrapper.unmount()
  })

  it('lets kitchen staff retry and review their branch report without sales or staff statistics', async () => {
    useAuthStore().user = {
      name: 'Cook',
      roles: ['kitchen'],
      branch: { timezone: 'Pacific/Kiritimati' },
    }
    getKitchenReport.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce({
      data: { ...report, prepared_items: [{ item_name: 'Curry', quantity: 12 }] },
    })
    const wrapper = mount(DashboardIndexView, {
      global: { stubs: { RouterLink: RouterLinkStub } },
    })
    await flushPromises()

    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('Could not load the kitchen report.')
    await alert.get('button').trigger('click')
    await flushPromises()

    expect(getKitchenReport).toHaveBeenLastCalledWith({
      from: '2026-11-30',
      to: '2026-11-30',
      branch_id: undefined,
    })
    const displayLink = wrapper.getComponent(RouterLinkStub)
    expect(displayLink.text()).toBe('Open Kitchen Display')
    expect(displayLink.props('to')).toEqual({ name: 'kitchen' })
    expect(wrapper.text()).toContain('Orders readied')
    expect(wrapper.text()).toContain('Preparation times')
    expect(wrapper.text()).toContain('Curry')
    expect(wrapper.text()).not.toContain('Kitchen team')
    expect(wrapper.find('header select').exists()).toBe(false)
    expect(getPaymentReport).not.toHaveBeenCalled()
    expect(getMenu).not.toHaveBeenCalled()
    getKitchenReport.mockResolvedValueOnce({
      data: { ...report, prepared_items: [{ item_name: 'Soup', quantity: 5 }] },
    })
    await wrapper.get('button[aria-label="Refresh kitchen report"]').trigger('click')
    await flushPromises()
    expect(getKitchenReport).toHaveBeenCalledTimes(3)
    expect(wrapper.text()).toContain('Soup')
    wrapper.unmount()
  })

  it('loads the assigned branch report for managers', async () => {
    useAuthStore().user = { name: 'Manager', roles: ['manager'] }
    const wrapper = mount(DashboardIndexView)
    await flushPromises()
    expect(getKitchenReport).toHaveBeenCalledWith(expect.objectContaining({ branch_id: undefined }))
    expect(wrapper.text()).toContain('Orders received')
    expect(wrapper.text()).toContain('Order flow snapshot')
    expect(wrapper.text()).toContain('No daily activity in this period.')
    expect(wrapper.text()).toContain('No prepared items in this period.')
    wrapper.unmount()
  })

  it('refreshes when filters change and keeps the kitchen report visible while a request is pending', async () => {
    useAuthStore().user = { name: 'Admin', roles: ['admin'] }
    const wrapper = mount(DashboardIndexView)
    await flushPromises()
    expect(wrapper.find('header select').exists()).toBe(true)
    expect(wrapper.find('header input[type="date"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Apply')
    expect(wrapper.text()).toContain('Orders received')

    let resolveReport
    getKitchenReport.mockImplementationOnce(() => new Promise((resolve) => { resolveReport = resolve }))
    await wrapper.find('select').setValue('1')
    await flushPromises()
    expect(getKitchenReport).toHaveBeenLastCalledWith(expect.objectContaining({ branch_id: 1 }))
    expect(wrapper.text()).toContain('Orders received')
    resolveReport({ data: { ...report, branch: { ...report.branch, name: 'Selected Branch' } } })
    await flushPromises()
    expect(wrapper.text()).toContain('Selected Branch')

    const callCount = getKitchenReport.mock.calls.length
    await wrapper.find('input[type="date"]').setValue('2026-01-01')
    expect(wrapper.text()).toContain('The report period may not exceed 90 days.')
    expect(getKitchenReport).toHaveBeenCalledTimes(callCount)
    expect(wrapper.text()).toContain('Selected Branch')
    await wrapper.find('input[type="date"]').setValue('2026-09-01')
    await flushPromises()
    expect(getKitchenReport).toHaveBeenLastCalledWith(expect.objectContaining({ branch_id: 1, from: '2026-09-01' }))
    wrapper.unmount()
  })

  it('shows today’s personal payment totals for cashiers without kitchen reports', async () => {
    useAuthStore().user = { name: 'Cashier', roles: ['cashier'] }
    const wrapper = mount(DashboardIndexView)
    await flushPromises()
    expect(getKitchenReport).not.toHaveBeenCalled()
    expect(wrapper.text()).not.toContain('Kitchen operations')
    expect(getPaymentReport).toHaveBeenCalledWith({
      from: expect.any(String),
      to: expect.any(String),
      per_page: 1,
    })
    expect(wrapper.text()).toContain('Dine-in collected')
    expect(wrapper.text()).toContain('Takeaway collected')
    expect(wrapper.text()).toContain('230.00')
    wrapper.unmount()
  })

  it('shows payment summary skeleton cards while payment data loads', async () => {
    useAuthStore().user = { name: 'Cashier', roles: ['cashier'] }
    let resolvePayment
    getPaymentReport.mockImplementationOnce(() => new Promise((resolve) => { resolvePayment = resolve }))
    const wrapper = mount(DashboardIndexView)

    const status = wrapper.find('[aria-label="Loading payment overview"]')
    expect(status.exists()).toBe(true)
    expect(status.findAll('[aria-hidden="true"] > div')).toHaveLength(7)
    expect(wrapper.text()).not.toContain('Dine-in collected')

    resolvePayment({
      data: {
        summary: {
          total_collected: '230.00',
          dine_in_total: '115.00',
          takeaway_total: '115.00',
          paid_order_count: 2,
          subtotal: '200.00',
          tax_amount: '10.00',
          service_charge_amount: '20.00',
        },
      },
    })
    await flushPromises()
    expect(wrapper.find('[aria-label="Loading payment overview"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Total collected')
    wrapper.unmount()
  })
})
