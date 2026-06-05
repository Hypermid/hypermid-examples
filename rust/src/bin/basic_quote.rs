//! basic_quote — Simple quote: ETH → USDC on Arbitrum
//!
//! Demonstrates the simplest Hypermid API call: getting a swap quote.
//!
//! Run: cargo run --bin basic_quote

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::env;

const BASE_URL: &str = "https://api.hypermid.io";
const NATIVE_ETH: &str = "0x0000000000000000000000000000000000000000";
const USDC_ARBITRUM: &str = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";

/// Standard Hypermid API response envelope.
#[derive(Debug, Deserialize)]
struct ApiResponse<T> {
    data: Option<T>,
    error: Option<ApiError>,
    meta: ApiMeta,
}

#[derive(Debug, Deserialize)]
struct ApiError {
    code: String,
    message: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ApiMeta {
    request_id: String,
    timestamp: u64,
}

/// Quote response from GET /v1/quote.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct QuoteResponse {
    provider: String,
    fee_bps: u32,
    is_dry_quote: bool,
    quote: serde_json::Value,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let api_key = env::var("HYPERMID_API_KEY").ok();

    // Step 1: Build the HTTP client
    let client = Client::new();

    // Step 2: Build the quote request
    let mut req = client
        .get(format!("{}/v1/quote", BASE_URL))
        .query(&[
            ("fromChain", "1"),
            ("fromToken", NATIVE_ETH),
            ("fromAmount", "100000000000000000"), // 0.1 ETH in wei
            ("toChain", "42161"),
            ("toToken", USDC_ARBITRUM),
            (
                "fromAddress",
                "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
            ),
            ("slippage", "0.03"),
            ("order", "RECOMMENDED"),
        ])
        .timeout(std::time::Duration::from_secs(30));

    // Step 3: Add API key header if available
    if let Some(ref key) = api_key {
        req = req.header("X-API-Key", key);
    }

    // Step 4: Send the request
    let resp = req.send().await?;
    let status = resp.status();
    let body = resp.text().await?;

    // Step 5: Parse the response envelope
    let api_resp: ApiResponse<QuoteResponse> = serde_json::from_str(&body).map_err(|e| {
        format!(
            "Failed to parse response (HTTP {}): {}\nBody: {}",
            status, e, body
        )
    })?;

    // Step 6: Check for errors
    if let Some(err) = api_resp.error {
        eprintln!("API error [{}]: {}", err.code, err.message);
        std::process::exit(1);
    }

    // Step 7: Display the quote
    let quote = api_resp
        .data
        .expect("Expected quote data when no error returned");

    println!("--- Quote Result ---");
    println!("Request ID: {}", api_resp.meta.request_id);
    println!("Provider:   {}", quote.provider);
    println!("Fee:        {} bps", quote.fee_bps);
    println!("Dry quote:  {}", quote.is_dry_quote);
    println!(
        "\nQuote details:\n{}",
        serde_json::to_string_pretty(&quote.quote)?
    );

    Ok(())
}
