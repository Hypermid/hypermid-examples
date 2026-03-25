/**
 * 05 — Fiat On-Ramp: USD → ETH via RampNow
 *
 * HyperMid integrates with RampNow to let users buy crypto with fiat currency.
 * The flow is:
 *   1. (Optional) Get a price quote
 *   2. Create a checkout session — returns a redirect URL
 *   3. Redirect the user to the payment page
 *   4. Poll order status until complete
 *
 * Run: npx tsx src/05-onramp-checkout.ts
 */

import { HyperMid } from "@hypermid/sdk";

const MY_WALLET = "0xYourWalletAddressHere";

async function main() {
  const hm = new HyperMid({
    apiKey: process.env.HYPERMID_API_KEY,
  });

  // Step 1: Check which chains and tokens are available for on-ramp
  const config = await hm.getOnrampConfig();
  console.log("Supported on-ramp chains:");
  for (const [chain, tokens] of Object.entries(config.chains)) {
    console.log(`  ${chain}: ${tokens.join(", ")}`);
  }

  // Step 2: Get a price quote for $100 USD → ETH on Ethereum
  const quote = await hm.getOnrampQuote({
    fiatAmount: 100,
    fiatCurrency: "USD",
    cryptoToken: "ETH",
    cryptoChain: "ethereum",
    walletAddress: MY_WALLET,
    userCountry: "US",
  });

  console.log("\n--- On-Ramp Quote ---");
  console.log(JSON.stringify(quote, null, 2));

  // Step 3: Create a checkout session
  // This returns a URL where the user completes payment (card, bank transfer, etc.)
  const checkout = await hm.createOnrampCheckout({
    walletAddress: MY_WALLET,
    cryptoToken: "ETH",
    cryptoChain: "ethereum",
    fiatCurrency: "USD",
    fiatAmount: 100,
    email: "user@example.com", // Optional: pre-fill email on payment page
    returnUrl: "https://myapp.com/onramp-complete", // Where to redirect after payment
  });

  console.log("\n--- Checkout Session ---");
  console.log(`Order UID: ${checkout.orderUid}`);
  console.log(`External Order UID: ${checkout.externalOrderUid}`);
  console.log(`\nRedirect user to: ${checkout.redirectUrl}`);

  // Step 4: Poll order status until complete
  // In a real app, you'd start polling after the user is redirected back.
  console.log("\n--- Polling order status ---");

  let attempts = 0;
  const maxAttempts = 60; // Poll for up to 10 minutes (every 10s)

  while (attempts < maxAttempts) {
    const status = await hm.getOnrampStatus(checkout.orderUid);

    const timestamp = new Date().toLocaleTimeString();
    console.log(`[${timestamp}] Status: ${status.status}`);

    if (status.status === "completed") {
      console.log("\nOn-ramp completed!");
      console.log(`  Amount received: ${status.dstAmount} ETH`);
      console.log(`  Transaction hash: ${status.txHash}`);
      break;
    }

    if (status.status === "failed" || status.status === "expired" || status.status === "canceled") {
      console.log(`\nOn-ramp ${status.status}: ${status.message}`);
      break;
    }

    // Wait 10 seconds before polling again
    await new Promise((resolve) => setTimeout(resolve, 10_000));
    attempts++;
  }

  if (attempts >= maxAttempts) {
    console.log("\nPolling timed out. Check status manually with getOnrampStatus().");
  }
}

main().catch((err) => {
  console.error("On-ramp error:", err.message);
  process.exit(1);
});
