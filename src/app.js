import { randomUUID } from "node:crypto";
import path from "node:path";
import express from "express";
import { balanceCents, dueStatus, recordPayment } from "./ledger.js";

export function createApp(db) {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(import.meta.dirname, "..", "public")));

  app.get("/health", (req, res) => res.json({ ok: true }));

  app.get("/members", (req, res) => {
    res.json(db.prepare("SELECT id, name, email FROM members ORDER BY name").all());
  });

  app.post("/members", (req, res) => {
    const { name, email } = req.body ?? {};
    if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !email.includes("@")) {
      return res.status(400).json({ error: "name and a valid email are required" });
    }
    const existing = db.prepare("SELECT id FROM members WHERE email = ?").get(email);
    if (existing) return res.status(409).json({ error: "email already registered" });

    const result = db.prepare("INSERT INTO members (name, email) VALUES (?, ?)").run(name, email);
    res.status(201).json({ id: Number(result.lastInsertRowid), name, email });
  });

  app.post("/dues", (req, res) => {
    const { memberId, description, amountCents } = req.body ?? {};
    if (typeof description !== "string" || !description.trim() || !Number.isSafeInteger(amountCents) || amountCents <= 0) {
      return res.status(400).json({ error: "description and a positive whole amountCents are required" });
    }
    const member = Number.isSafeInteger(memberId) && db.prepare("SELECT id FROM members WHERE id = ?").get(memberId);
    if (!member) return res.status(404).json({ error: "member not found" });

    const result = db
      .prepare("INSERT INTO dues (member_id, description, amount_cents) VALUES (?, ?, ?)")
      .run(memberId, description, amountCents);
    res.status(201).json({ id: Number(result.lastInsertRowid), memberId, description, amountCents });
  });

  app.get("/dues", (req, res) => {
    const dues = db
      .prepare(`SELECT dues.id, members.id AS memberId, members.name, dues.description, dues.amount_cents AS amountCents
                FROM dues JOIN members ON members.id = dues.member_id ORDER BY dues.id`)
      .all();
    res.json(dues.map((d) => ({ ...d, balanceCents: balanceCents(db, d.id), status: dueStatus(db, d.id) })));
  });

  // TEMPORARY: pretends to be Stripe so we can try the ledger.
  // Delete this route once the real Stripe webhook works.
  app.post("/dues/:id/test-payment", (req, res) => {
    const { amountCents, eventId = `test_${randomUUID()}` } = req.body ?? {};
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
      return res.status(400).json({ error: "a positive whole amountCents is required" });
    }
    const due = db.prepare("SELECT id FROM dues WHERE id = ?").get(req.params.id);
    if (!due) return res.status(404).json({ error: "due not found" });

    const saved = recordPayment(db, { dueId: due.id, amountCents, eventId });
    res.json({ saved, eventId });
  });

  return app;
}