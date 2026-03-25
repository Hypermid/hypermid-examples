/**
 * 07 — Partner Analytics: Stats, transactions, and webhook setup
 *
 * Partner endpoints require an API key. They provide:
 *   - Partner profile and tier information
 *   - Volume, fee, and performance statistics
 *   - Paginated transaction history
 *   - Webhook registration and management
 *
 * Run: HYPERMID_API_KEY=your_key npx tsx src/07-partner-analytics.ts
 */

import { HyperMid, HyperMidError } from "@hypermid/sdk";

async function main() {
  const apiKey = process.env.HYPERMID_API_KEY;
  if (!apiKey) {
    console.error("Error: HYPERMID_API_KEY environment variable is required for partner endpoints.");
    console.error("Usage: HYPERMID_API_KEY=your_key npx tsx src/07-partner-analytics.ts");
    process.exit(1);
  }

  const hm = new HyperMid({ apiKey });

  // Step 1: Get partner info
  console.log("--- Partner Info ---");
  const info = await hm.getPartnerInfo();
  console.log(`  Name: ${info.name}`);
  console.log(`  Email: ${info.email}`);
  console.log(`  Status: ${info.status}`);
  console.log(`  Tier: ${info.tier}`);
  console.log(`  Fee tier: ${info.fee_bps} bps`);
  console.log(`  Total volume: $${info.volume_total.toLocaleString()}`);
  console.log(`  Transaction count: ${info.tx_count}`);
  console.log(`  Member since: ${info.created_at}`);

  // Step 2: Get stats for the last 30 days
  console.log("\n--- Stats (Last 30 Days) ---");
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split("T")[0];
  const today = new Date().toISOString().split("T")[0];

  const stats = await hm.getPartnerStats({
    from: thirtyDaysAgo,
    to: today,
  });
  console.log(`  Transactions: ${stats.tx_count}`);
  console.log(`  Completed: ${stats.completed_count}`);
  console.log(`  Failed: ${stats.failed_count}`);
  console.log(`  Volume: $${stats.volume_usd.toLocaleString()}`);
  console.log(`  Fees earned: $${stats.fees_earned_usd.toLocaleString()}`);
  console.log(`  Avg duration: ${stats.avg_duration_seconds}s`);

  if (stats.by_chain.length > 0) {
    console.log("\n  By chain:");
    for (const chain of stats.by_chain) {
      console.log(`    ${chain.chain}: ${chain.count} txs, $${chain.volume.toLocaleString()}`);
    }
  }

  if (stats.by_provider.length > 0) {
    console.log("\n  By provider:");
    for (const provider of stats.by_provider) {
      console.log(`    ${provider.provider}: ${provider.count} txs`);
    }
  }

  // Step 3: Get recent transactions (page 1, 5 per page)
  console.log("\n--- Recent Transactions ---");
  const txPage = await hm.getPartnerTransactions({ page: 1, limit: 5 });
  console.log(`  Total: ${txPage.total} | Page ${txPage.page}/${txPage.totalPages}`);

  for (const tx of txPage.items) {
    console.log(`\n  [${tx.id}] ${tx.status}`);
    console.log(`    ${tx.from_chain}/${tx.from_token} → ${tx.to_chain}/${tx.to_token}`);
    console.log(`    Amount: $${tx.amount_usd} | Fee: $${tx.fee_usd}`);
    console.log(`    Provider: ${tx.provider} | Duration: ${tx.duration_seconds}s`);
    console.log(`    Tx: ${tx.tx_hash}`);
    console.log(`    Date: ${tx.created_at}`);
  }

  // Step 4: List existing webhooks
  console.log("\n--- Webhooks ---");
  const { webhooks } = await hm.listWebhooks();
  if (webhooks.length === 0) {
    console.log("  No webhooks registered.");
  } else {
    for (const wh of webhooks) {
      console.log(`  [${wh.id}] ${wh.url}`);
      console.log(`    Events: ${wh.events.join(", ")}`);
      console.log(`    Status: ${wh.status}`);
    }
  }

  // Step 5: Create a new webhook (uncomment to run)
  // console.log("\n--- Creating Webhook ---");
  // const newWebhook = await hm.createWebhook({
  //   url: "https://myapp.com/webhooks/hypermid",
  //   events: ["swap.completed", "onramp.completed"],
  // });
  // console.log(`  Webhook ID: ${newWebhook.id}`);
  // console.log(`  URL: ${newWebhook.url}`);
  // console.log(`  Events: ${newWebhook.events.join(", ")}`);
  // console.log(`  Secret: ${newWebhook.secret}`);
  // console.log("  ⚠ Store the secret securely — it's only shown once!");
}

main().catch((err) => {
  if (err instanceof HyperMidError && err.status === 401) {
    console.error("Authentication failed. Check your HYPERMID_API_KEY.");
  } else {
    console.error("Error:", err.message);
  }
  process.exit(1);
});
