/**
 * 06 — Multi-Chain Quote: Compare quotes across multiple routes
 *
 * Demonstrates how to use getRoutes() to fetch multiple route options
 * for the same swap, and compare them by price, speed, and provider.
 *
 * Run: npx tsx src/06-multi-chain-quote.ts
 */

import { Hypermid, ChainId } from "@hypermid/sdk";

// Token addresses
const USDC_ETHEREUM = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const USDC_ARBITRUM = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";
const USDT_POLYGON = "0xc2132D05D31c914a87C6611C10748AEb04B58e8F";
const NATIVE_ETH = "0x0000000000000000000000000000000000000000";

const MY_WALLET = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";

interface RouteComparison {
  destination: string;
  chain: string;
  provider: string;
  outputAmount: string;
  feeBps: number;
}

async function main() {
  const hm = new Hypermid({
    apiKey: process.env.HYPERMID_API_KEY,
  });

  console.log("Comparing routes for 1000 USDC from Ethereum to multiple destinations\n");

  // Define the swap pairs we want to compare
  const pairs = [
    {
      label: "USDC on Arbitrum",
      toChain: ChainId.ARBITRUM,
      toToken: USDC_ARBITRUM,
    },
    {
      label: "USDT on Polygon",
      toChain: ChainId.POLYGON,
      toToken: USDT_POLYGON,
    },
    {
      label: "ETH on Arbitrum",
      toChain: ChainId.ARBITRUM,
      toToken: NATIVE_ETH,
    },
  ];

  // Step 1: Fetch quotes for all pairs concurrently
  const quotePromises = pairs.map(async (pair) => {
    try {
      const quote = await hm.getQuote({
        fromChain: ChainId.ETHEREUM,
        fromToken: USDC_ETHEREUM,
        fromAmount: "1000000000", // 1000 USDC (6 decimals)
        toChain: pair.toChain,
        toToken: pair.toToken,
        fromAddress: MY_WALLET,
        order: "RECOMMENDED",
      });
      return { pair, quote, error: null };
    } catch (err) {
      return { pair, quote: null, error: err as Error };
    }
  });

  const results = await Promise.all(quotePromises);

  // Step 2: Display comparison table
  console.log("--- Quote Comparison ---\n");
  console.log(
    `${"Destination".padEnd(25)} | ${"Provider".padEnd(15)} | ${"Fee (bps)".padEnd(10)} | Status`,
  );
  console.log("-".repeat(75));

  for (const { pair, quote, error } of results) {
    if (error) {
      console.log(`${pair.label.padEnd(25)} | ${"—".padEnd(15)} | ${"—".padEnd(10)} | Error: ${error.message}`);
    } else if (quote) {
      console.log(
        `${pair.label.padEnd(25)} | ${quote.provider.padEnd(15)} | ${String(quote.feeBps).padEnd(10)} | OK`,
      );
    }
  }

  // Step 3: Use getRoutes() for a deeper multi-route comparison on a single pair
  console.log("\n\n--- Detailed Routes: USDC (Ethereum) → USDC (Arbitrum) ---\n");

  const routes = (await hm.getRoutes({
    fromChain: ChainId.ETHEREUM,
    fromToken: USDC_ETHEREUM,
    fromAmount: "1000000000", // 1000 USDC
    toChain: ChainId.ARBITRUM,
    toToken: USDC_ARBITRUM,
    fromAddress: MY_WALLET,
  })) as Record<string, unknown>;

  console.log("Available routes:");
  console.log(JSON.stringify(routes, null, 2));

  // Step 4: Fetch supported chains for reference
  const { chains } = await hm.getChains();
  console.log(`\n\nTotal supported chains: ${chains.length}`);
  console.log("Some supported chains:");
  for (const chain of chains.slice(0, 10)) {
    console.log(`  ${chain.name} (ID: ${chain.id}, type: ${chain.chainType})`);
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
