//! cross_chain_swap — Full LI.FI swap lifecycle
//!
//! Demonstrates: execute → sign → poll status until completion.
//!
//! Run: cargo run --bin cross_chain_swap

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::env;
use std::time::Duration;

const BASE_URL: &str = "https://api.hypermid.io";

#[derive(Debug, Deserialize)]
struct ApiResponse<T> {
    data: Option<T>,
    error: Option<ApiError>,
}

#[derive(Debug, Deserialize)]
struct ApiError {
    code: String,
    message: String,
}

/// Request body for POST /v1/execute.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ExecuteRequest {
    from_chain: String,
    from_token: String,
    from_amount: String,
    to_chain: String,
    to_token: String,
    from_address: String,
    to_address: String,
    slippage: f64,
}

/// Response from POST /v1/execute (LI.FI route).
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExecuteResponse {
    provider: String,
    deposit_mode: String,
    transaction_request: Option<TransactionRequest>,
    fee_bps: u32,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TransactionRequest {
    to: String,
    data: String,
    value: String,
    from: String,
    chain_id: u64,
    gas_limit: Option<String>,
}

/// Response from GET /v1/status.
#[derive(Debug, Deserialize)]
struct StatusResponse {
    provider: String,
    status: Option<String>,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let api_key = env::var("HYPERMID_API_KEY").ok();
    let client = Client::new();
    let my_wallet = "0xYourWalletAddressHere";

    println!("Starting cross-chain swap: 100 USDC (Ethereum) -> USDC (Arbitrum)\n");

    // Step 1: Call /execute
    let execute_req = ExecuteRequest {
        from_chain: "1".to_string(),
        from_token: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48".to_string(),
        from_amount: "100000000".to_string(), // 100 USDC
        to_chain: "42161".to_string(),
        to_token: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831".to_string(),
        from_address: my_wallet.to_string(),
        to_address: my_wallet.to_string(),
        slippage: 0.03,
    };

    let mut req = client
        .post(format!("{}/v1/execute", BASE_URL))
        .json(&execute_req)
        .timeout(Duration::from_secs(30));

    if let Some(ref key) = api_key {
        req = req.header("X-API-Key", key);
    }

    let resp = req.send().await?;
    let body = resp.text().await?;
    let api_resp: ApiResponse<ExecuteResponse> = serde_json::from_str(&body)?;

    if let Some(err) = api_resp.error {
        eprintln!("Execute failed [{}]: {}", err.code, err.message);
        std::process::exit(1);
    }

    let exec = api_resp.data.expect("Expected execute data");
    println!("Provider: {}", exec.provider);
    println!("Deposit mode: {}", exec.deposit_mode);
    println!("Fee: {} bps", exec.fee_bps);

    if let Some(ref tx) = exec.transaction_request {
        println!("\nTransaction to sign:");
        println!("  To: {}", tx.to);
        println!("  Value: {}", tx.value);
        println!("  Chain ID: {}", tx.chain_id);
        if let Some(ref gas) = tx.gas_limit {
            println!("  Gas limit: {}", gas);
        }
    }

    // Step 2: Sign the transaction (placeholder for demo)
    let fake_tx_hash = format!("0x{}", "ab".repeat(32));
    println!("\n(Demo) Using placeholder tx hash: {}", fake_tx_hash);

    // Step 3: Poll status
    println!("\n--- Polling swap status ---");

    for attempt in 0..60 {
        let status = get_status(&client, &fake_tx_hash, "1", "42161", api_key.as_deref()).await;

        match status {
            Ok(s) => {
                let status_str = s.status.as_deref().unwrap_or("UNKNOWN");
                println!(
                    "[Attempt {}] Status: {}",
                    attempt + 1,
                    status_str
                );

                match status_str {
                    "DONE" => {
                        println!("\nSwap completed successfully!");
                        return Ok(());
                    }
                    "FAILED" => {
                        println!("\nSwap failed.");
                        std::process::exit(1);
                    }
                    _ => {}
                }
            }
            Err(e) => {
                eprintln!("Status poll error: {}", e);
            }
        }

        tokio::time::sleep(Duration::from_secs(10)).await;
    }

    println!("\nPolling timed out.");
    Ok(())
}

async fn get_status(
    client: &Client,
    tx_hash: &str,
    from_chain: &str,
    to_chain: &str,
    api_key: Option<&str>,
) -> Result<StatusResponse, Box<dyn std::error::Error>> {
    let mut req = client
        .get(format!("{}/v1/status", BASE_URL))
        .query(&[
            ("txHash", tx_hash),
            ("fromChain", from_chain),
            ("toChain", to_chain),
        ])
        .timeout(Duration::from_secs(15));

    if let Some(key) = api_key {
        req = req.header("X-API-Key", key);
    }

    let resp = req.send().await?;
    let body = resp.text().await?;
    let api_resp: ApiResponse<StatusResponse> = serde_json::from_str(&body)?;

    if let Some(err) = api_resp.error {
        return Err(format!("[{}] {}", err.code, err.message).into());
    }

    Ok(api_resp.data.expect("Expected status data"))
}
