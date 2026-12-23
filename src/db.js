import { DatabaseSync } from "node:sqlite";

// All money is stored as whole cents. Decimals like 0.1 + 0.2 cause rounding errors.
export function openDb(path = "dues.db") {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS members (
      id    INTEGER PRIMARY KEY,
      name  TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS dues (
      id           INTEGER PRIMARY KEY,
      member_id    INTEGER NOT NULL REFERENCES members(id),
      description  TEXT NOT NULL,
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0)
    );

    -- event_id is the ID of the Stripe event that reported the payment.
    -- UNIQUE means the database refuses to store the same event twice.
    CREATE TABLE IF NOT EXISTS payments (
      id           INTEGER PRIMARY KEY,
      due_id       INTEGER NOT NULL REFERENCES dues(id),
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      event_id     TEXT NOT NULL UNIQUE
    );
  `);
  return db;
}
