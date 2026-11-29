import apiClient from './client'

export async function getOrders({ branch_id, status, page } = {}, { timeout } = {}) {
  const response = await apiClient.get('/orders', { params: { branch_id, status, page }, timeout })
  return response.data
}

export async function getOrder(id) {
  const response = await apiClient.get(`/orders/${id}`)
  return response.data
}

export async function payOrder(id, payload) {
  const response = await apiClient.post(`/orders/${id}/payment`, payload)
  return response.data
}

export async function cancelOrder(id, reason) {
  const response = await apiClient.post(`/orders/${id}/cancel`, { reason })
  return response.data
}

export async function updateOrderStatus(id, status) {
  const response = await apiClient.patch(`/orders/${id}/status`, { status })
  return response.data
}
