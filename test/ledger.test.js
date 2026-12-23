import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.js";
import { balanceCents, dueStatus, recordPayment } from "../src/ledger.js";

let db;
const DUE = 1; // a $40.00 due

beforeEach(() => {
  db = openDb(":memory:");
  db.exec(`INSERT INTO members (id, name, email) VALUES (1, 'Sam', 'sam@example.com');
           INSERT INTO dues (id, member_id, description, amount_cents) VALUES (1, 1, 'Fall dues', 4000);
           INSERT INTO dues (id, member_id, description, amount_cents) VALUES (2, 1, 'Hoodie', 2500);`);
});

const pay = (amountCents, eventId, dueId = DUE) => recordPayment(db, { dueId, amountCents, eventId });

test("a new due is unpaid and owes the full amount", () => {
  assert.equal(balanceCents(db, DUE), 4000);
  assert.equal(dueStatus(db, DUE), "unpaid");
});

test("a partial payment lowers the balance", () => {
  assert.equal(pay(1500, "evt_1"), true);
  assert.equal(balanceCents(db, DUE), 2500);
  assert.equal(dueStatus(db, DUE), "partial");
});

test("two payments can add up to paid", () => {
  pay(1500, "evt_1");
  pay(2500, "evt_2");
  assert.equal(balanceCents(db, DUE), 0);
  assert.equal(dueStatus(db, DUE), "paid");
});

test("the same event delivered twice counts once", () => {
  assert.equal(pay(1500, "evt_1"), true);
  assert.equal(pay(1500, "evt_1"), false);
  assert.equal(balanceCents(db, DUE), 2500);
});

test("overpaying never makes the balance negative", () => {
  pay(5000, "evt_1");
  assert.equal(balanceCents(db, DUE), 0);
  assert.equal(dueStatus(db, DUE), "paid");
});

test("paying one due does not affect another", () => {
  pay(4000, "evt_1");
  assert.equal(balanceCents(db, 2), 2500);
  assert.equal(dueStatus(db, 2), "unpaid");
});

test("paying a due that doesn't exist throws a database error", () => {
  assert.throws(() => pay(1000, "evt_1", 999), /FOREIGN KEY/);
});
