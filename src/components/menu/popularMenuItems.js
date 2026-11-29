export function rankPopularItems(items) {
  return items
    .filter((item) => item.is_popular)
    .sort((a, b) => b.quantity_sold - a.quantity_sold || a.id - b.id)
}
