export function cents(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100);
}

export function settlement(order) {
  const total = cents(order.total);
  const paid = cents(order.amountPaid);
  const due = Math.max(0, total - paid);
  const label = order.paymentStatus === "refunded" ? "Refunded"
    : order.status === "cancelled" ? "Cancelled"
    : total === 0 ? "No charge"
    : due === 0 ? "Paid" : paid > 0 ? "Partial" : "Unpaid";
  return { total, paid, due, label, collectible: label === "Partial" || label === "Unpaid" };
}

export function paymentPreview(order, input) {
  const { paid, due, collectible } = settlement(order);
  const amount = cents(input);
  if (!collectible || !/^\d+(\.\d{1,2})?$/.test(input) || amount <= 0 || amount > due) return null;
  return { paid: (paid + amount) / 100, remaining: (due - amount) / 100 };
}
