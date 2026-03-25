/**
 * 09 — Status Polling: Poll swap status with custom intervals
 *
 * Demonstrates the different ways to check swap status:
 *   1. LI.FI status polling (by tx hash)
 *   2. Near Intents deposit status polling (by deposit address)
 *   3. Using the high-level waitForLiFiCompletion / waitForDepositCompletion helpers
 *   4. Manual polling with custom logic
 *
 * Run: npx tsx src/09-polling-status.ts
 */

import {
  HyperMid,
  ChainId,
  waitForLiFiCompletion,
  waitForDepositCompletion,
  isLiFiStatusTerminal,
  isNIStatusTerminal,
} from "@hypermid/sdk";

async function main() {
  const hm = new HyperMid({
    apiKey: process.env.HYPERMID_API_KEY,
  });

  // ─── Example 1: LI.FI Status Polling ──────────────────────────────────

  console.log("=== Example 1: LI.FI Status Polling ===\n");

  // Replace with an actual transaction hash from a LI.FI swap
  const lifiTxHash = "0xYourTransactionHashHere";

  // Option A: Manual polling with getStatus()
  console.log("Manual polling with getStatus():");
  try {
    const status = await hm.getStatus({
      txHash: lifiTxHash,
      fromChain: ChainId.ETHEREUM,
      toChain: ChainId.ARBITRUM,
    });
    console.log(`  Status: ${status.status}`);
    console.log(`  Provider: ${status.provider}`);
    console.log(`  Full response: ${JSON.stringify(status, null, 2)}`);
  } catch (err) {
    console.log(`  (Expected error with placeholder hash: ${(err as Error).message})`);
  }

  // Option B: Automatic polling with waitForLiFiCompletion()
  console.log("\nAutomatic polling with waitForLiFiCompletion():");
  console.log("  (Skipping — requires a real tx hash)\n");

  // In a real app:
  //
  // const finalStatus = await waitForLiFiCompletion(hm, {
  //   txHash: realTxHash,
  //   fromChain: ChainId.ETHEREUM,
  //   toChain: ChainId.ARBITRUM,
  // }, {
  //   pollIntervalMs: 10_000,  // Every 10 seconds
  //   maxWaitMs: 600_000,      // Up to 10 minutes
  //   maxPolls: 60,            // Or max 60 attempts
  //   onPoll: (status) => {
  //     console.log(`  [${new Date().toISOString()}] ${status.status}`);
  //   },
  // });
  // console.log(`Final: ${finalStatus.status}`);

  // ─── Example 2: Near Intents Deposit Polling ──────────────────────────

  console.log("=== Example 2: Near Intents Deposit Polling ===\n");

  // Replace with an actual deposit address from execute()
  const depositAddress = "0xYourDepositAddressHere";

  // Option A: Manual polling with getDepositStatus()
  console.log("Manual polling with getDepositStatus():");
  try {
    const status = await hm.getDepositStatus({
      depositAddress,
    });
    console.log(`  Status: ${status.status}`);
    console.log(`  Provider: ${status.provider}`);
    if (status.swapDetails) {
      console.log(`  Output: ${status.swapDetails.amountOutFormatted}`);
    }
  } catch (err) {
    console.log(`  (Expected error with placeholder address: ${(err as Error).message})`);
  }

  // Option B: Automatic polling with waitForDepositCompletion()
  console.log("\nAutomatic polling with waitForDepositCompletion():");
  console.log("  (Skipping — requires a real deposit address)\n");

  // In a real app:
  //
  // const finalStatus = await waitForDepositCompletion(hm, {
  //   depositAddress: realDepositAddress,
  //   depositMemo: optionalMemo,  // Required for XRP, Stellar, etc.
  // }, {
  //   pollIntervalMs: 5_000,
  //   maxWaitMs: 1_800_000,  // 30 minutes for manual deposits
  //   onPoll: (status) => {
  //     console.log(`  [${new Date().toISOString()}] ${status.status}`);
  //   },
  // });

  // ─── Example 3: Near Intents Correlation ID Status ────────────────────

  console.log("=== Example 3: Near Intents Status by Correlation ID ===\n");

  // You can also check Near Intents status by correlation ID
  try {
    const status = await hm.getStatus({
      provider: "near-intents",
      correlationId: "your-correlation-id-here",
    });
    console.log(`  Status: ${status.status}`);
  } catch (err) {
    console.log(`  (Expected error with placeholder ID: ${(err as Error).message})`);
  }

  // ─── Example 4: Custom Polling Logic ──────────────────────────────────

  console.log("\n=== Example 4: Custom Polling with Backoff ===\n");
  console.log("Demonstrating custom polling pattern (with simulated statuses):\n");

  // Custom polling with exponential backoff
  await pollWithBackoff(async (attempt) => {
    // In a real app, you'd call hm.getStatus() or hm.getDepositStatus() here
    const simulatedStatuses = ["PENDING", "PENDING", "PROCESSING", "PROCESSING", "DONE"];
    const status = simulatedStatuses[Math.min(attempt, simulatedStatuses.length - 1)];
    console.log(`  Attempt ${attempt + 1}: status=${status}`);
    return status;
  });
}

/**
 * Custom polling with exponential backoff.
 * Starts at 3s, doubles each time, caps at 30s.
 */
async function pollWithBackoff(
  checkFn: (attempt: number) => Promise<string>,
  maxAttempts = 20,
) {
  let interval = 3_000; // Start at 3 seconds
  const maxInterval = 30_000; // Cap at 30 seconds

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const status = await checkFn(attempt);

    // Check for terminal status
    if (isLiFiStatusTerminal(status) || isNIStatusTerminal(status)) {
      console.log(`\n  Reached terminal status: ${status}`);
      return status;
    }

    // Exponential backoff
    const jitter = Math.random() * 1_000; // Add 0-1s jitter
    const waitTime = Math.min(interval + jitter, maxInterval);
    console.log(`  Waiting ${(waitTime / 1000).toFixed(1)}s before next poll...`);
    await new Promise((resolve) => setTimeout(resolve, waitTime));

    interval = Math.min(interval * 2, maxInterval);
  }

  console.log("\n  Max attempts reached");
  return "TIMEOUT";
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
