/**
 * 01 — Basic Quote: ETH → USDC on Arbitrum
 *
 * Gets a swap quote for bridging native ETH on Ethereum to USDC on Arbitrum.
 * This is the simplest Hypermid API interaction — no wallet or signing needed.
 *
 * Run: npx tsx src/01-basic-quote.ts
 */

import { Hypermid, ChainId } from "@hypermid/sdk";

// Token addresses
const NATIVE_ETH = "0x0000000000000000000000000000000000000000";
const USDC_ARBITRUM = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";

async function main() {
  // Step 1: Initialize the client
  // API key is optional — anonymous access gets 100 req/min, keyed gets 2000 req/min.
  const hm = new Hypermid({
    apiKey: process.env.HYPERMID_API_KEY,
  });

  // Step 2: Check API health
  const ping = await hm.ping();
  console.log(`API status: ${ping.status} (v${ping.version})`);

  // Step 3: Get a quote for swapping 0.1 ETH → USDC on Arbitrum
  // fromAmount is in the smallest unit (wei for ETH: 0.1 ETH = 100000000000000000 wei)
  const quote = await hm.getQuote({
    fromChain: ChainId.ETHEREUM,
    fromToken: NATIVE_ETH,
    fromAmount: "100000000000000000", // 0.1 ETH in wei
    toChain: ChainId.ARBITRUM,
    toToken: USDC_ARBITRUM,
    fromAddress: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", // Example address (vitalik.eth)
    slippage: 0.03, // 3% slippage tolerance
    order: "RECOMMENDED", // Can also be "FASTEST" or "CHEAPEST"
  });

  // Step 4: Display the quote
  console.log("\n--- Quote Result ---");
  console.log(`Provider: ${quote.provider}`);
  console.log(`Partner fee: ${quote.feeBps} bps`);
  console.log(`Dry quote (no execution data): ${quote.isDryQuote}`);
  console.log("\nFull quote details:");
  console.log(JSON.stringify(quote.quote, null, 2));
}

main().catch((err) => {
  console.error("Failed to get quote:", err.message);
  process.exit(1);
});
