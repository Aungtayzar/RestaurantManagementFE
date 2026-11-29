import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/api/client', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

import client from '@/api/client'
import { cancelOrder, getOrder, getOrders, payOrder, updateOrderStatus } from '../orders'

describe('orders api', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists orders with filters', async () => {
    client.get.mockResolvedValue({ data: { data: [], summary: {} } })
    expect(await getOrders({ branch_id: 2, status: 'ready', page: 1 })).toEqual({
      data: [],
      summary: {},
    })
    expect(client.get).toHaveBeenCalledWith('/orders', {
      params: { branch_id: 2, status: 'ready', page: 1 },
    })
  })

  it('loads one order', async () => {
    client.get.mockResolvedValue({ data: { data: { id: 4 } } })
    expect(await getOrder(4)).toEqual({ data: { id: 4 } })
    expect(client.get).toHaveBeenCalledWith('/orders/4')
  })

  it('passes an optional order-list timeout to the API client', async () => {
    client.get.mockResolvedValue({ data: { data: [] } })
    await getOrders({ status: 'pending' }, { timeout: 8000 })
    expect(client.get).toHaveBeenCalledWith('/orders', {
      params: { branch_id: undefined, status: 'pending', page: undefined },
      timeout: 8000,
    })
  })

  it('pays an order', async () => {
    const payload = { payment_method: 'cash', amount_received: '50.00' }
    client.post.mockResolvedValue({ data: { data: { id: 6 } } })
    expect(await payOrder(6, payload)).toEqual({ data: { id: 6 } })
    expect(client.post).toHaveBeenCalledWith('/orders/6/payment', payload)
  })

  it('cancels an order with its reason', async () => {
    const result = { data: { id: 6, status: 'cancelled' } }
    client.post.mockResolvedValue({ data: result })
    expect(await cancelOrder(6, 'Customer left')).toEqual(result)
    expect(client.post).toHaveBeenCalledWith('/orders/6/cancel', { reason: 'Customer left' })
  })

  it('updates an order status', async () => {
    client.patch.mockResolvedValue({ data: { data: { id: 6, status: 'ready' } } })
    expect(await updateOrderStatus(6, 'ready')).toEqual({ data: { id: 6, status: 'ready' } })
    expect(client.patch).toHaveBeenCalledWith('/orders/6/status', { status: 'ready' })
  })
})
