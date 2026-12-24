import Stripe from "stripe";
import { createApp } from "./app.js";
import { openDb } from "./db.js";

const port = process.env.PORT ?? 3000;
const baseUrl = process.env.BASE_URL ?? `http://localhost:${port}`;

const key = process.env.STRIPE_SECRET_KEY;
// Safety check: this project must never move real money.
if (key && !key.startsWith("sk_test_")) throw new Error("Use a Stripe test key (sk_test_...)");
const stripe = key ? new Stripe(key) : null;

// Local only for now: there is no login yet, so other devices can't connect.
createApp(openDb(), { stripe, baseUrl, webhookSecret: process.env.STRIPE_WEBHOOK_SECRET }).listen(port, "127.0.0.1", (err) => {
  if (err) throw err;
  console.log(`Running at http://localhost:${port}`);
});