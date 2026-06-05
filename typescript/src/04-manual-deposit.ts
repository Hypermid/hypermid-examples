/**
 * 04 — Manual Deposit Flow: XRP → ETH with QR code
 *
 * Some chains (XRP, Dogecoin, Litecoin, etc.) don't have wallet connectors.
 * For these, Hypermid uses "manual" deposit mode:
 *   1. Call execute() with depositMode: "manual"
 *   2. Display the deposit address (and memo if required) to the user
 *   3. The user sends tokens manually (e.g., from their XRP wallet app)
 *   4. The system auto-detects the deposit — no need to call submitDeposit()
 *   5. Poll deposit status until the swap completes
 *
 * Run: npx tsx src/04-manual-deposit.ts
 */

import {
  Hypermid,
  ChainId,
  isNearIntentsRoute,
  waitForDepositCompletion,
  type NIExecuteResponse,
} from "@hypermid/sdk";

const NATIVE_ETH = "0x0000000000000000000000000000000000000000";
const XRP_NATIVE = "native";

// Replace with your actual addresses
const MY_XRP_ADDRESS = "rYourXRPAddressHere";
const MY_ETH_ADDRESS = "0xYourEthAddressHere";

async function main() {
  const hm = new Hypermid({
    apiKey: process.env.HYPERMID_API_KEY,
  });

  console.log("Starting manual deposit swap: 50 XRP → ETH (Ethereum)\n");

  // Step 1: Execute with manual deposit mode
  // XRP (chain ID 900000004) is a Near Intents-only chain, so it always returns
  // a deposit address. Setting depositMode: "manual" ensures auto-detection.
  const response = await hm.execute({
    fromChain: ChainId.XRP,
    fromToken: XRP_NATIVE,
    fromAmount: "50000000", // 50 XRP (6 decimals)
    toChain: ChainId.ETHEREUM,
    toToken: NATIVE_ETH,
    fromAddress: MY_XRP_ADDRESS,
    toAddress: MY_ETH_ADDRESS,
    depositMode: "manual", // Force manual mode — no wallet signing
  });

  // Step 2: Display deposit information to the user
  if (!isNearIntentsRoute(response)) {
    console.error("Expected a Near Intents route for XRP");
    process.exit(1);
  }

  const niResponse = response as NIExecuteResponse;

  console.log("=== DEPOSIT INSTRUCTIONS ===\n");
  console.log(`Send exactly: 50 XRP`);
  console.log(`To address:   ${niResponse.depositAddress}`);

  // XRP requires a destination tag (memo) — this is critical!
  if (niResponse.depositMemo) {
    console.log(`Memo/Tag:     ${niResponse.depositMemo}`);
    console.log("\n⚠ WARNING: You MUST include the memo/tag or the deposit will be lost!");
  }

  console.log(`\nExpected output: ${niResponse.expectedOutput}`);
  if (niResponse.timeEstimate) {
    console.log(`Estimated time: ${niResponse.timeEstimate} seconds`);
  }

  console.log("\nInstructions:");
  console.log(`  1. ${niResponse.instructions.step1}`);
  console.log(`  2. ${niResponse.instructions.step2}`);
  console.log(`  3. ${niResponse.instructions.step3}`);

  // In a real app, you'd generate a QR code here:
  //
  //   import QRCode from "qrcode";
  //   const qrData = `xrpl:${niResponse.depositAddress}?dt=${niResponse.depositMemo}&amount=50`;
  //   const qrImage = await QRCode.toDataURL(qrData);
  //   // Display qrImage to user

  console.log("\n--- Waiting for deposit (polling every 10s) ---\n");

  // Step 3: Poll until the deposit is detected and swap completes
  // For manual deposits, the system auto-detects incoming tokens.
  const finalStatus = await waitForDepositCompletion(
    hm,
    {
      depositAddress: niResponse.depositAddress,
      depositMemo: niResponse.depositMemo,
    },
    {
      pollIntervalMs: 10_000, // Poll every 10 seconds
      maxWaitMs: 1_800_000, // Wait up to 30 minutes (manual deposits take longer)
      onPoll: (status) => {
        const timestamp = new Date().toLocaleTimeString();
        console.log(`[${timestamp}] Status: ${status.status}`);

        if (status.swapDetails?.amountOut) {
          console.log(`  Output: ${status.swapDetails.amountOutFormatted}`);
        }
      },
    },
  );

  // Step 4: Show final result
  console.log("\n--- Final Result ---");
  console.log(`Status: ${finalStatus.status}`);

  if (finalStatus.status === "SUCCESS" && finalStatus.swapDetails) {
    console.log(`Received: ${finalStatus.swapDetails.amountOutFormatted}`);
    console.log(`USD value: $${finalStatus.swapDetails.amountOutUsd}`);
    if (finalStatus.swapDetails.destinationChainTxHashes?.[0]) {
      console.log(`Ethereum tx: ${finalStatus.swapDetails.destinationChainTxHashes[0]}`);
    }
  } else if (finalStatus.status === "REFUNDED") {
    console.log(`Refunded: ${finalStatus.swapDetails?.refundedAmount}`);
    console.log(`Reason: ${finalStatus.swapDetails?.refundReason}`);
  } else if (finalStatus.status === "FAILED") {
    console.log("Swap failed. Check the deposit address and memo.");
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
