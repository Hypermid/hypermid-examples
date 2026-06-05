/**
 * 10 — Error Handling: Handling all error types gracefully
 *
 * The Hypermid SDK throws typed errors that you can catch and handle
 * individually:
 *
 *   - HypermidError: API returned an error response (bad params, no route, rate limited, etc.)
 *   - HypermidTimeoutError: Request timed out (configurable via timeout option)
 *   - HypermidNetworkError: Network failure (DNS, connection refused, etc.)
 *
 * HypermidError includes structured data:
 *   - code: machine-readable error code (e.g. "NO_ROUTE_FOUND", "RATE_LIMITED")
 *   - status: HTTP status code
 *   - meta: request ID, timestamp, rate limit info
 *   - details: provider-specific info (LI.FI error codes, tool errors)
 *
 * Run: npx tsx src/10-error-handling.ts
 */

import {
  Hypermid,
  HypermidError,
  HypermidTimeoutError,
  HypermidNetworkError,
  ChainId,
} from "@hypermid/sdk";

const NATIVE_ETH = "0x0000000000000000000000000000000000000000";

async function main() {
  const hm = new Hypermid({
    apiKey: process.env.HYPERMID_API_KEY,
    timeout: 15_000, // 15 second timeout
  });

  // ─── Example 1: Catching specific error types ─────────────────────────

  console.log("=== Example 1: Error Type Detection ===\n");

  try {
    // This will likely fail — using an invalid token address
    await hm.getQuote({
      fromChain: ChainId.ETHEREUM,
      fromToken: "0x0000000000000000000000000000000000000001", // Invalid token
      fromAmount: "1000000",
      toChain: ChainId.ARBITRUM,
      toToken: "0x0000000000000000000000000000000000000002", // Invalid token
      fromAddress: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
    });
  } catch (err) {
    if (err instanceof HypermidError) {
      // API error — the request reached the server but was rejected
      console.log("HypermidError (API error):");
      console.log(`  Code: ${err.code}`);
      console.log(`  Message: ${err.message}`);
      console.log(`  HTTP Status: ${err.status}`);
      console.log(`  Request ID: ${err.meta.requestId}`);

      // Check for rate limiting
      if (err.rateLimit) {
        console.log(`  Rate limit: ${err.rateLimit.remaining}/${err.rateLimit.limit} remaining`);
        console.log(`  Resets at: ${new Date(err.rateLimit.reset * 1000).toISOString()}`);
      }

      // Check for LI.FI-specific errors
      if (err.lifiCode) {
        console.log(`  LI.FI error code: ${err.lifiCode}`);
      }

      // Check for per-tool errors (e.g., individual bridge failures)
      if (err.toolErrors && err.toolErrors.length > 0) {
        console.log("  Tool errors:");
        for (const toolErr of err.toolErrors) {
          console.log(`    ${toolErr.tool}: ${toolErr.message} (${toolErr.code})`);
        }
      }
    } else if (err instanceof HypermidTimeoutError) {
      console.log("HypermidTimeoutError:");
      console.log(`  Message: ${err.message}`);
      console.log("  Consider increasing the timeout in HypermidConfig.");
    } else if (err instanceof HypermidNetworkError) {
      console.log("HypermidNetworkError:");
      console.log(`  Message: ${err.message}`);
      if (err.cause) {
        console.log(`  Cause: ${err.cause.message}`);
      }
      console.log("  Check your network connection and the API base URL.");
    } else {
      console.log(`Unexpected error: ${err}`);
    }
  }

  // ─── Example 2: Handling common error codes ───────────────────────────

  console.log("\n=== Example 2: Common Error Codes ===\n");

  const errorScenarios = [
    {
      name: "No route found (unsupported pair)",
      fn: () =>
        hm.getQuote({
          fromChain: 999999,
          fromToken: NATIVE_ETH,
          fromAmount: "1000000",
          toChain: 999998,
          toToken: NATIVE_ETH,
          fromAddress: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
        }),
    },
    {
      name: "Partner endpoint without API key",
      fn: () => {
        const anonClient = new Hypermid(); // No API key
        return anonClient.getPartnerInfo();
      },
    },
  ];

  for (const scenario of errorScenarios) {
    console.log(`Scenario: ${scenario.name}`);
    try {
      await scenario.fn();
      console.log("  (Succeeded unexpectedly)\n");
    } catch (err) {
      if (err instanceof HypermidError) {
        console.log(`  Error code: ${err.code}`);
        console.log(`  Message: ${err.message}`);
        console.log(`  HTTP ${err.status}\n`);
      } else {
        console.log(`  Error: ${(err as Error).message}\n`);
      }
    }
  }

  // ─── Example 3: Retry with backoff on rate limits ─────────────────────

  console.log("=== Example 3: Retry on Rate Limit ===\n");

  const result = await retryOnRateLimit(
    () =>
      hm.getQuote({
        fromChain: ChainId.ETHEREUM,
        fromToken: NATIVE_ETH,
        fromAmount: "100000000000000000", // 0.1 ETH
        toChain: ChainId.ARBITRUM,
        toToken: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
        fromAddress: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
      }),
    3, // max retries
  );

  if (result) {
    console.log(`Quote succeeded: provider=${result.provider}`);
  }

  // ─── Example 4: Graceful degradation ──────────────────────────────────

  console.log("\n=== Example 4: Graceful Degradation ===\n");

  // Try multiple approaches, fall back gracefully
  const quote = await getQuoteWithFallback(hm, {
    fromChain: ChainId.ETHEREUM,
    fromToken: NATIVE_ETH,
    fromAmount: "100000000000000000",
    toChain: ChainId.ARBITRUM,
    toToken: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
    fromAddress: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  });

  if (quote) {
    console.log(`Got quote via ${quote.provider}`);
  } else {
    console.log("All quote attempts failed — show user a fallback message.");
  }
}

/**
 * Retry a function on rate limit errors with exponential backoff.
 */
async function retryOnRateLimit<T>(
  fn: () => Promise<T>,
  maxRetries: number,
): Promise<T | null> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof HypermidError && err.code === "RATE_LIMITED") {
        if (attempt === maxRetries) {
          console.log("  Rate limited — max retries exhausted");
          return null;
        }
        // Use the reset time from the response, or default backoff
        const waitMs = err.rateLimit
          ? Math.max(0, err.rateLimit.reset * 1000 - Date.now()) + 100
          : (attempt + 1) * 2_000;
        console.log(`  Rate limited — retrying in ${(waitMs / 1000).toFixed(1)}s (attempt ${attempt + 1}/${maxRetries})`);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      } else {
        // Not a rate limit error — rethrow
        throw err;
      }
    }
  }
  return null;
}

/**
 * Try to get a quote with multiple ordering strategies as fallback.
 */
async function getQuoteWithFallback(
  hm: Hypermid,
  params: Parameters<Hypermid["getQuote"]>[0],
) {
  const orders = ["RECOMMENDED", "CHEAPEST", "FASTEST"] as const;

  for (const order of orders) {
    try {
      console.log(`  Trying order=${order}...`);
      const quote = await hm.getQuote({ ...params, order });
      console.log(`  Success with order=${order}`);
      return quote;
    } catch (err) {
      if (err instanceof HypermidError && err.code === "NO_ROUTE_FOUND") {
        console.log(`  No route for order=${order}, trying next...`);
        continue;
      }
      // For other errors, don't retry with different ordering
      throw err;
    }
  }
  return null;
}

main().catch((err) => {
  console.error("Unhandled error:", err);
  process.exit(1);
});
