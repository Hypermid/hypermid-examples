/**
 * 02 — Cross-Chain Swap: Full LI.FI swap lifecycle with executeSwap()
 *
 * Demonstrates the complete swap flow using the high-level executeSwap() helper:
 *   1. Call execute() to get a transaction request
 *   2. Sign and broadcast the transaction (via your wallet)
 *   3. Poll status until the swap completes on the destination chain
 *
 * Run: npx tsx src/02-cross-chain-swap.ts
 */

import {
  HyperMid,
  ChainId,
  executeSwap,
  isLiFiRoute,
  type LiFiExecuteResponse,
  type ExecutionUpdate,
} from "@hypermid/sdk";

// Token addresses
const USDC_ETHEREUM = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const USDC_ARBITRUM = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";

// Replace with your actual wallet address
const MY_WALLET = "0xYourWalletAddressHere";

async function main() {
  const hm = new HyperMid({
    apiKey: process.env.HYPERMID_API_KEY,
  });

  console.log("Starting cross-chain swap: 100 USDC (Ethereum) → USDC (Arbitrum)\n");

  // executeSwap() manages the entire lifecycle: execute → sign → poll → complete
  const result = await executeSwap(
    hm,
    {
      fromChain: ChainId.ETHEREUM,
      fromToken: USDC_ETHEREUM,
      fromAmount: "100000000", // 100 USDC (6 decimals)
      toChain: ChainId.ARBITRUM,
      toToken: USDC_ARBITRUM,
      fromAddress: MY_WALLET,
      toAddress: MY_WALLET, // Same wallet on destination chain
      slippage: 0.03,
    },
    {
      // Called whenever the execution status changes
      onStatusChange: (update: ExecutionUpdate) => {
        console.log(`[Status] ${update.status} (provider: ${update.provider})`);
      },

      // Called when the execute response is received
      onExecute: (response) => {
        if (isLiFiRoute(response)) {
          console.log("\nTransaction request received:");
          console.log(`  To: ${response.transactionRequest.to}`);
          console.log(`  Value: ${response.transactionRequest.value}`);
          console.log(`  Chain ID: ${response.transactionRequest.chainId}`);
          console.log(`  Estimated output: ${response.quote.toAmount}`);
          console.log(`  Estimated time: ${response.quote.estimatedTime}s`);
        }
      },

      // Called when LI.FI provides a transaction to sign.
      // You MUST sign and broadcast it, then return the tx hash.
      onTransactionRequest: async (response: LiFiExecuteResponse) => {
        console.log("\n--- Sign this transaction with your wallet ---");
        console.log(JSON.stringify(response.transactionRequest, null, 2));

        // In a real app, you would sign with ethers.js, viem, etc.:
        //
        //   const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
        //   const tx = await wallet.sendTransaction({
        //     to: response.transactionRequest.to,
        //     data: response.transactionRequest.data,
        //     value: response.transactionRequest.value,
        //     gasLimit: response.transactionRequest.gasLimit,
        //   });
        //   return tx.hash;

        // For this example, we return a placeholder hash.
        // Remove this line and implement real signing for production use.
        const fakeTxHash = "0x" + "a".repeat(64);
        console.log(`\n(Demo) Returning placeholder tx hash: ${fakeTxHash}`);
        return fakeTxHash;
      },

      // Called on each status poll
      onPoll: (status) => {
        console.log(`  [Poll] ${JSON.stringify(status)}`);
      },
    },
    {
      pollIntervalMs: 10_000, // Poll every 10 seconds
      maxWaitMs: 600_000, // Wait up to 10 minutes
    },
  );

  // Final result
  console.log("\n--- Swap Result ---");
  console.log(`Final status: ${result.status}`);
  console.log(`Provider: ${result.provider}`);

  if (result.status === "SUCCESS") {
    console.log("Swap completed successfully!");
  } else if (result.status === "FAILED") {
    console.log(`Swap failed: ${result.error}`);
  }
}

main().catch((err) => {
  console.error("Swap failed:", err.message);
  process.exit(1);
});
