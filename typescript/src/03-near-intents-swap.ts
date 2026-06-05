/**
 * 03 — Near Intents Swap: NEAR → USDC with wallet deposit
 *
 * Near Intents routes handle non-EVM and cross-ecosystem swaps. The flow is:
 *   1. Call execute() — returns a deposit address
 *   2. Send tokens to the deposit address (wallet or manual)
 *   3. Submit the deposit tx hash for faster detection
 *   4. Poll deposit status until complete
 *
 * This example uses depositMode "wallet" (programmatic deposit).
 *
 * Run: npx tsx src/03-near-intents-swap.ts
 */

import {
  Hypermid,
  ChainId,
  executeSwap,
  isNearIntentsRoute,
  type NIExecuteResponse,
  type ExecutionUpdate,
} from "@hypermid/sdk";

// NEAR native token address (use the zero address convention)
const NEAR_NATIVE = "native";
const USDC_ETHEREUM = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";

// Replace with your actual addresses
const MY_NEAR_ADDRESS = "yourname.near";
const MY_ETH_ADDRESS = "0xYourEthAddressHere";

async function main() {
  const hm = new Hypermid({
    apiKey: process.env.HYPERMID_API_KEY,
  });

  console.log("Starting Near Intents swap: 10 NEAR → USDC (Ethereum)\n");

  // Step 1: Get a quote first to show the user what they'll receive
  const quote = await hm.getQuote({
    fromChain: ChainId.NEAR,
    fromToken: NEAR_NATIVE,
    fromAmount: "10000000000000000000000000", // 10 NEAR (24 decimals)
    toChain: ChainId.ETHEREUM,
    toToken: USDC_ETHEREUM,
    fromAddress: MY_NEAR_ADDRESS,
  });

  console.log(`Quote provider: ${quote.provider}`);
  console.log(`Partner fee: ${quote.feeBps} bps`);
  console.log("Quote details:", JSON.stringify(quote.quote, null, 2));

  // Step 2: Execute the swap with the full lifecycle helper
  const result = await executeSwap(
    hm,
    {
      fromChain: ChainId.NEAR,
      fromToken: NEAR_NATIVE,
      fromAmount: "10000000000000000000000000", // 10 NEAR
      toChain: ChainId.ETHEREUM,
      toToken: USDC_ETHEREUM,
      fromAddress: MY_NEAR_ADDRESS,
      toAddress: MY_ETH_ADDRESS,
    },
    {
      onStatusChange: (update: ExecutionUpdate) => {
        console.log(`\n[Status] ${update.status}`);
      },

      onExecute: (response) => {
        if (isNearIntentsRoute(response)) {
          console.log("\nNear Intents deposit details:");
          console.log(`  Deposit address: ${response.depositAddress}`);
          if (response.depositMemo) {
            console.log(`  Deposit memo: ${response.depositMemo}`);
          }
          console.log(`  Expected output: ${response.expectedOutput}`);
          console.log(`  Deposit mode: ${response.depositMode}`);
          console.log(`  Fee: ${response.feeBps} bps`);
          console.log("\nInstructions:");
          console.log(`  1. ${response.instructions.step1}`);
          console.log(`  2. ${response.instructions.step2}`);
          console.log(`  3. ${response.instructions.step3}`);
        }
      },

      // Called when we need to deposit tokens to the Near Intents address.
      // Send the tokens and return the transaction hash.
      onDepositRequired: async (response: NIExecuteResponse) => {
        console.log(`\n--- Deposit ${response.expectedOutput} to ${response.depositAddress} ---`);

        // In a real app, you would use the NEAR SDK:
        //
        //   import { connect, keyStores } from "near-api-js";
        //   const near = await connect({ ... });
        //   const account = await near.account(MY_NEAR_ADDRESS);
        //   const result = await account.sendMoney(response.depositAddress, amount);
        //   return result.transaction.hash;

        const fakeTxHash = "FakeNearTxHash123456789";
        console.log(`(Demo) Returning placeholder tx hash: ${fakeTxHash}`);
        return fakeTxHash;
      },

      onPoll: (status) => {
        console.log(`  [Poll] status=${JSON.stringify(status)}`);
      },
    },
    {
      pollIntervalMs: 5_000,
      maxWaitMs: 300_000, // 5 minutes
    },
  );

  // Step 3: Check the result
  console.log("\n--- Swap Result ---");
  console.log(`Final status: ${result.status}`);

  if (result.depositStatus?.swapDetails) {
    const details = result.depositStatus.swapDetails;
    console.log(`Output amount: ${details.amountOutFormatted}`);
    console.log(`Output USD: $${details.amountOutUsd}`);
    if (details.destinationChainTxHashes?.length) {
      console.log(`Destination tx: ${details.destinationChainTxHashes[0]}`);
    }
  }
}

main().catch((err) => {
  console.error("Swap failed:", err.message);
  process.exit(1);
});
