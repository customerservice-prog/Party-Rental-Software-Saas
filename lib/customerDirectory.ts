// Customer directory and owner CSV share the same tenant-scoped search.
export function customerDirectorySearch(q: string, organizationId: string) {
  const words = q.trim().slice(0, 200).split(/\s+/).filter(Boolean).slice(0, 8);
  return words.length ? { AND: words.map(word => ({
    OR: [
      { firstName: { contains: word, mode: "insensitive" as const } },
      { lastName: { contains: word, mode: "insensitive" as const } },
      { email: { contains: word, mode: "insensitive" as const } },
      { phone: { contains: word, mode: "insensitive" as const } },
      { orders: { some: { organizationId, orderNumber: { contains: word, mode: "insensitive" as const } } } },
    ],
  })) } : {};
}

// Match the customer detail's booked statuses. Unpaid carts are estimates,
// not money owed, even when they remain visible in the order count.
export function customerDirectoryAmounts(orders: readonly { status: string; totalAmount: number; amountPaid: number }[]) {
  let paid = 0, balance = 0, openCart = 0;
  for (const order of orders) {
    const status = order.status.toLowerCase();
    if (status === "canceled" || status === "cancelled") continue;
    paid += Math.max(0, order.amountPaid);
    if (["active", "confirmed", "completed"].includes(status)) balance += Math.max(0, order.totalAmount - order.amountPaid);
    else if (["quote", "incomplete", "pending", "draft", "abandoned"].includes(status) && order.amountPaid <= 0) openCart += Math.max(0, order.totalAmount);
  }
  return { totalPaid: paid, balance, openCart };
}
