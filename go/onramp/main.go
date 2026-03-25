// onramp demonstrates the fiat on-ramp flow:
//   1. Get a price quote for USD → ETH
//   2. Create a checkout session
//   3. Poll order status
//
// Run: go run ./onramp/
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"time"
)

const baseURL = "https://api.hypermid.io"

type APIResponse struct {
	Data  json.RawMessage `json:"data"`
	Error *struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

// OnrampCheckoutRequest is the body for POST /v1/onramp/checkout.
type OnrampCheckoutRequest struct {
	WalletAddress string `json:"walletAddress"`
	CryptoToken   string `json:"cryptoToken"`
	CryptoChain   string `json:"cryptoChain"`
	FiatCurrency  string `json:"fiatCurrency"`
	FiatAmount    int    `json:"fiatAmount"`
	Email         string `json:"email,omitempty"`
	ReturnURL     string `json:"returnUrl,omitempty"`
}

type OnrampCheckoutResponse struct {
	RedirectURL      string `json:"redirectUrl"`
	OrderUID         string `json:"orderUid"`
	ExternalOrderUID string `json:"externalOrderUid"`
}

type OnrampStatusResponse struct {
	Status    string `json:"status"`
	OrderUID  string `json:"orderUid"`
	DstAmount string `json:"dstAmount,omitempty"`
	TxHash    string `json:"txHash,omitempty"`
	Message   string `json:"message,omitempty"`
}

func main() {
	apiKey := os.Getenv("HYPERMID_API_KEY")
	myWallet := "0xYourWalletAddressHere"

	fmt.Println("=== Fiat On-Ramp: $100 USD → ETH ===\n")

	// Step 1: Create a checkout session
	checkoutReq := OnrampCheckoutRequest{
		WalletAddress: myWallet,
		CryptoToken:   "ETH",
		CryptoChain:   "ethereum",
		FiatCurrency:  "USD",
		FiatAmount:    100,
		Email:         "user@example.com",
		ReturnURL:     "https://myapp.com/onramp-complete",
	}

	checkout, err := postOnrampCheckout(checkoutReq, apiKey)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Checkout failed: %v\n", err)
		os.Exit(1)
	}

	fmt.Printf("Order UID:    %s\n", checkout.OrderUID)
	fmt.Printf("Redirect URL: %s\n", checkout.RedirectURL)
	fmt.Println("\nRedirect the user to the URL above to complete payment.")

	// Step 2: Poll order status
	fmt.Println("\n--- Polling order status ---")

	for attempt := 0; attempt < 60; attempt++ {
		status, err := getOnrampStatus(checkout.OrderUID, apiKey)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Status poll error: %v\n", err)
			break
		}

		timestamp := time.Now().Format("15:04:05")
		fmt.Printf("[%s] Status: %s\n", timestamp, status.Status)

		switch status.Status {
		case "completed":
			fmt.Printf("\nOn-ramp completed!\n")
			fmt.Printf("  Received: %s ETH\n", status.DstAmount)
			fmt.Printf("  Tx hash: %s\n", status.TxHash)
			return
		case "failed", "expired", "canceled":
			fmt.Printf("\nOn-ramp %s: %s\n", status.Status, status.Message)
			return
		}

		time.Sleep(10 * time.Second)
	}

	fmt.Println("\nPolling timed out.")
}

func postOnrampCheckout(req OnrampCheckoutRequest, apiKey string) (*OnrampCheckoutResponse, error) {
	jsonBody, _ := json.Marshal(req)

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+"/v1/onramp/checkout", bytes.NewReader(jsonBody))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	if apiKey != "" {
		httpReq.Header.Set("X-API-Key", apiKey)
	}

	resp, err := http.DefaultClient.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)

	var apiResp APIResponse
	if err := json.Unmarshal(body, &apiResp); err != nil {
		return nil, fmt.Errorf("parse response: %w", err)
	}
	if apiResp.Error != nil {
		return nil, fmt.Errorf("[%s] %s", apiResp.Error.Code, apiResp.Error.Message)
	}

	var result OnrampCheckoutResponse
	if err := json.Unmarshal(apiResp.Data, &result); err != nil {
		return nil, err
	}
	return &result, nil
}

func getOnrampStatus(orderUID, apiKey string) (*OnrampStatusResponse, error) {
	params := url.Values{}
	params.Set("orderUid", orderUID)

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	reqURL := fmt.Sprintf("%s/v1/onramp/status?%s", baseURL, params.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, reqURL, nil)
	if err != nil {
		return nil, err
	}
	if apiKey != "" {
		req.Header.Set("X-API-Key", apiKey)
	}

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)

	var apiResp APIResponse
	if err := json.Unmarshal(body, &apiResp); err != nil {
		return nil, err
	}
	if apiResp.Error != nil {
		return nil, fmt.Errorf("[%s] %s", apiResp.Error.Code, apiResp.Error.Message)
	}

	var result OnrampStatusResponse
	if err := json.Unmarshal(apiResp.Data, &result); err != nil {
		return nil, err
	}
	return &result, nil
}
