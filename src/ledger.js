/**
 * Saves a payment, but only once per Stripe event.
 * Stripe can send the same event twice, so duplicates are ignored.
 * Returns true if it was saved, false if it was a duplicate.
 */

export function recordPayment(db, { dueId, amountCents, eventId }) {
  const result = db
    .prepare(
      "INSERT INTO payments (due_id, amount_cents, event_id) VALUES (?, ?, ?) ON CONFLICT(event_id) DO NOTHING"
    )
    .run(dueId, amountCents, eventId);

  return result.changes === 1;
}



export function balanceCents(db, dueId) {
  const due = db
    .prepare("SELECT amount_cents FROM dues WHERE id = ?")
    .get(dueId);

  const paid = db
    .prepare(
      "SELECT COALESCE(SUM(amount_cents), 0) AS total FROM payments WHERE due_id = ?"
    )
    .get(dueId);

  return Math.max(0, due.amount_cents - paid.total);
}


/**
 * Returns "unpaid", "partial" or "paid" for one due.
 */

export function dueStatus(db, dueId) {
  const due = db
    .prepare("SELECT amount_cents FROM dues WHERE id = ?")
    .get(dueId);

  const paid = db
    .prepare(
      "SELECT COALESCE(SUM(amount_cents), 0) AS total FROM payments WHERE due_id = ?"
    )
    .get(dueId);

  if (paid.total === 0) return "unpaid";
  if (paid.total < due.amount_cents) return "partial";
  return "paid";
}
