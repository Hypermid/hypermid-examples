//! onramp — Fiat on-ramp: USD → ETH
//!
//! Demonstrates: create checkout session, then poll order status.
//!
//! Run: cargo run --bin onramp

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

/// Request body for POST /v1/onramp/checkout.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CheckoutRequest {
    wallet_address: String,
    crypto_token: String,
    crypto_chain: String,
    fiat_currency: String,
    fiat_amount: u32,
    email: Option<String>,
    return_url: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CheckoutResponse {
    redirect_url: String,
    order_uid: String,
    external_order_uid: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct OnrampStatus {
    status: String,
    order_uid: String,
    dst_amount: Option<String>,
    tx_hash: Option<String>,
    message: Option<String>,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let api_key = env::var("HYPERMID_API_KEY").ok();
    let client = Client::new();
    let my_wallet = "0xYourWalletAddressHere";

    println!("=== Fiat On-Ramp: $100 USD -> ETH ===\n");

    // Step 1: Create checkout session
    let checkout_req = CheckoutRequest {
        wallet_address: my_wallet.to_string(),
        crypto_token: "ETH".to_string(),
        crypto_chain: "ethereum".to_string(),
        fiat_currency: "USD".to_string(),
        fiat_amount: 100,
        email: Some("user@example.com".to_string()),
        return_url: Some("https://myapp.com/onramp-complete".to_string()),
    };

    let mut req = client
        .post(format!("{}/v1/onramp/checkout", BASE_URL))
        .json(&checkout_req)
        .timeout(Duration::from_secs(30));

    if let Some(ref key) = api_key {
        req = req.header("X-API-Key", key);
    }

    let resp = req.send().await?;
    let body = resp.text().await?;
    let api_resp: ApiResponse<CheckoutResponse> = serde_json::from_str(&body)?;

    if let Some(err) = api_resp.error {
        eprintln!("Checkout failed [{}]: {}", err.code, err.message);
        std::process::exit(1);
    }

    let checkout = api_resp.data.expect("Expected checkout data");
    println!("Order UID:    {}", checkout.order_uid);
    println!("Redirect URL: {}", checkout.redirect_url);
    println!("\nRedirect the user to the URL above to complete payment.");

    // Step 2: Poll order status
    println!("\n--- Polling order status ---");

    for attempt in 0..60 {
        let mut status_req = client
            .get(format!("{}/v1/onramp/status", BASE_URL))
            .query(&[("orderUid", &checkout.order_uid)])
            .timeout(Duration::from_secs(15));

        if let Some(ref key) = api_key {
            status_req = status_req.header("X-API-Key", key);
        }

        let resp = status_req.send().await?;
        let body = resp.text().await?;
        let api_resp: ApiResponse<OnrampStatus> = serde_json::from_str(&body)?;

        if let Some(err) = api_resp.error {
            eprintln!("Status error [{}]: {}", err.code, err.message);
            break;
        }

        let status = api_resp.data.expect("Expected status data");
        println!("[Attempt {}] Status: {}", attempt + 1, status.status);

        match status.status.as_str() {
            "completed" => {
                println!("\nOn-ramp completed!");
                if let Some(amount) = status.dst_amount {
                    println!("  Received: {} ETH", amount);
                }
                if let Some(tx) = status.tx_hash {
                    println!("  Tx hash: {}", tx);
                }
                return Ok(());
            }
            "failed" | "expired" | "canceled" => {
                println!(
                    "\nOn-ramp {}: {}",
                    status.status,
                    status.message.unwrap_or_default()
                );
                return Ok(());
            }
            _ => {}
        }

        tokio::time::sleep(Duration::from_secs(10)).await;
    }

    println!("\nPolling timed out.");
    Ok(())
}
