import test from "node:test";
import assert from "node:assert/strict";
import { settlement, paymentPreview } from "./settlement.js";

const order = { status: "completed", total: 119.95, amountPaid: 20 };
test("partial and final payments preserve previous payments", () => {
  assert.equal(settlement(order).label, "Partial");
  assert.deepEqual(paymentPreview(order, "49.90"), { paid: 69.9, remaining: 50.05 });
  assert.deepEqual(paymentPreview(order, "99.95"), { paid: 119.95, remaining: 0 });
  assert.equal(paymentPreview({ total: 0.1 + 0.2, amountPaid: 0.1 }, "0.20").remaining, 0);
});
test("reject invalid amounts and overpayments", () => {
  for (const value of ["", "-1", "0", "0.0001", "1e1", "99.96", "NaN", "100"]) {
    assert.equal(paymentPreview(order, value), null);
  }
});
test("closed, cancelled, zero and refunded balances cannot receive payments", () => {
  for (const overrides of [{ status:"cancelled" }, { paymentStatus:"refunded" }, { total:20 }, { total:0, amountPaid:0 }]) {
    assert.equal(paymentPreview({ ...order, ...overrides }, "1"), null);
  }
});
