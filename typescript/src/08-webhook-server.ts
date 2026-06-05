/**
 * 08 — Webhook Server: Express receiver with signature verification
 *
 * When you register a webhook, Hypermid sends POST requests to your URL
 * whenever events occur (swap completed, on-ramp completed, etc.).
 *
 * Each request includes:
 *   - X-Hypermid-Signature: HMAC-SHA256 hex digest of the raw body
 *   - X-Hypermid-Event: event type (e.g. "swap.completed")
 *
 * This example sets up an Express server that:
 *   1. Verifies the webhook signature using the SDK's verifyWebhookSignature()
 *   2. Parses and handles the event payload
 *   3. Responds with 200 OK to acknowledge receipt
 *
 * Run: npx tsx src/08-webhook-server.ts
 */

import express from "express";
import { verifyWebhookSignature } from "@hypermid/sdk";

// Your webhook secret from hm.createWebhook() — store in env var in production!
const WEBHOOK_SECRET = process.env.HYPERMID_WEBHOOK_SECRET || "whsec_your_secret_here";
const PORT = Number(process.env.PORT) || 3456;

const app = express();

// IMPORTANT: Use express.raw() to get the raw body for signature verification.
// express.json() parses the body, which changes whitespace and breaks the signature.
app.post(
  "/webhooks/hypermid",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    // Step 1: Extract signature and event type from headers
    const signature = req.headers["x-hypermid-signature"] as string | undefined;
    const eventType = req.headers["x-hypermid-event"] as string | undefined;

    if (!signature) {
      console.warn("Webhook received without signature header");
      res.status(401).json({ error: "Missing signature" });
      return;
    }

    // Step 2: Verify the signature
    const isValid = await verifyWebhookSignature(req.body, signature, WEBHOOK_SECRET);

    if (!isValid) {
      console.warn("Webhook signature verification failed");
      res.status(401).json({ error: "Invalid signature" });
      return;
    }

    // Step 3: Parse the event payload
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(req.body.toString());
    } catch {
      console.error("Failed to parse webhook body");
      res.status(400).json({ error: "Invalid JSON" });
      return;
    }

    console.log(`\n--- Webhook Received ---`);
    console.log(`Event: ${eventType}`);
    console.log(`Payload: ${JSON.stringify(payload, null, 2)}`);

    // Step 4: Handle the event based on type
    switch (eventType) {
      case "swap.completed":
        handleSwapCompleted(payload);
        break;
      case "onramp.completed":
        handleOnrampCompleted(payload);
        break;
      default:
        console.log(`Unknown event type: ${eventType}`);
    }

    // Step 5: Respond with 200 OK to acknowledge receipt
    // Hypermid will retry if it doesn't receive a 2xx response.
    res.sendStatus(200);
  },
);

function handleSwapCompleted(payload: Record<string, unknown>) {
  console.log("\nProcessing swap.completed event:");
  console.log(`  Transaction hash: ${payload.tx_hash}`);
  console.log(`  From: ${payload.from_chain}/${payload.from_token}`);
  console.log(`  To: ${payload.to_chain}/${payload.to_token}`);
  console.log(`  Amount USD: $${payload.amount_usd}`);
  console.log(`  Fee USD: $${payload.fee_usd}`);

  // In a real app, you might:
  //   - Update your database
  //   - Notify the user
  //   - Credit their account
  //   - Send a confirmation email
}

function handleOnrampCompleted(payload: Record<string, unknown>) {
  console.log("\nProcessing onramp.completed event:");
  console.log(`  Order UID: ${payload.order_uid}`);
  console.log(`  Wallet: ${payload.wallet_address}`);
  console.log(`  Amount: ${payload.dst_amount}`);
  console.log(`  Transaction: ${payload.tx_hash}`);
}

// Health check endpoint
app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "hypermid-webhook-receiver" });
});

app.listen(PORT, () => {
  console.log(`Webhook server listening on port ${PORT}`);
  console.log(`Webhook URL: http://localhost:${PORT}/webhooks/hypermid`);
  console.log(`\nTo test locally, use ngrok or similar to expose this port.`);
  console.log(`Then register the webhook:`);
  console.log(`  const wh = await hm.createWebhook({ url: "https://your-ngrok-url/webhooks/hypermid" });`);
});
