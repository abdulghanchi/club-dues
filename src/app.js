import path from "node:path";
import express from "express";
import { balanceCents, dueStatus, recordPayment } from "./ledger.js";

export function createApp(db, { stripe, baseUrl, webhookSecret } = {}) {
  const app = express();
  // Stripe calls this when something happens, like a finished payment.
  // It must come before express.json(), because the signature check needs the raw text.
  app.post("/webhook", express.raw({ type: "application/json" }), (req, res) => {
    if (!stripe || !webhookSecret) return res.status(503).send("Webhook isn't set up");

    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"], webhookSecret);
    } catch {
      return res.status(400).send("Invalid signature");
    }

    const paymentEvents = ["checkout.session.completed", "checkout.session.async_payment_succeeded"];
    if (paymentEvents.includes(event.type)) {
      const session = event.data.object;
      if (session.payment_status === "paid" && session.metadata?.due_id) {
        const saved = recordPayment(db, {
          dueId: Number(session.metadata.due_id),
          amountCents: session.amount_total,
          eventId: event.id,
        });
        console.log(saved ? "Payment saved" : "Duplicate ignored", event.id);
      }
    }

    res.json({ received: true });
  });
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

  // Opens a Stripe payment page for whatever is still owed on one due.
  app.post("/dues/:id/checkout", async (req, res) => {
    if (!stripe) return res.status(503).json({ error: "Stripe isn't set up" });

    const due = db.prepare("SELECT id, description FROM dues WHERE id = ?").get(req.params.id);
    if (!due) return res.status(404).json({ error: "due not found" });

    const owed = balanceCents(db, due.id);
    if (owed === 0) return res.status(409).json({ error: "already paid" });

    try {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "cad",
              unit_amount: owed,
              product_data: { name: due.description },
            },
          },
        ],
        metadata: { due_id: String(due.id) },
        success_url: `${baseUrl}/?checkout=done`,
        cancel_url: `${baseUrl}/`,
      });
      res.json({ url: session.url });
    } catch (err) {
      console.error("Stripe checkout failed:", err.message);
      res.status(502).json({ error: "Couldn't open the payment page" });
    }
  });

  return app;
}