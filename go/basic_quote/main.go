// basic_quote demonstrates the simplest HyperMid interaction:
// getting a swap quote for ETH → USDC on Arbitrum.
//
// Run: go run ./basic_quote/
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"time"
)

const (
	baseURL      = "https://api.hypermid.io"
	nativeETH    = "0x0000000000000000000000000000000000000000"
	usdcArbitrum = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831"
)

// APIResponse is the standard HyperMid envelope.
type APIResponse struct {
	Data  json.RawMessage `json:"data"`
	Error *APIError       `json:"error"`
	Meta  APIMeta         `json:"meta"`
}

type APIError struct {
	Code    string                 `json:"code"`
	Message string                 `json:"message"`
	Details map[string]interface{} `json:"details,omitempty"`
}

type APIMeta struct {
	RequestID string `json:"requestId"`
	Timestamp int64  `json:"timestamp"`
}

// QuoteResponse represents the quote data.
type QuoteResponse struct {
	Provider   string          `json:"provider"`
	FeeBps     int             `json:"feeBps"`
	IsDryQuote bool            `json:"isDryQuote"`
	Quote      json.RawMessage `json:"quote"`
}

func main() {
	apiKey := os.Getenv("HYPERMID_API_KEY")

	// Step 1: Build the quote request
	params := url.Values{}
	params.Set("fromChain", "1")         // Ethereum
	params.Set("fromToken", nativeETH)
	params.Set("fromAmount", "100000000000000000") // 0.1 ETH in wei
	params.Set("toChain", "42161")                 // Arbitrum
	params.Set("toToken", usdcArbitrum)
	params.Set("fromAddress", "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045")
	params.Set("slippage", "0.03")
	params.Set("order", "RECOMMENDED")

	reqURL := fmt.Sprintf("%s/v1/quote?%s", baseURL, params.Encode())

	// Step 2: Create the HTTP request with timeout
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, reqURL, nil)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Failed to create request: %v\n", err)
		os.Exit(1)
	}

	// Set the API key header (optional — anonymous access gets 100 req/min)
	if apiKey != "" {
		req.Header.Set("X-API-Key", apiKey)
	}

	// Step 3: Send the request
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Request failed: %v\n", err)
		os.Exit(1)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Failed to read response: %v\n", err)
		os.Exit(1)
	}

	// Step 4: Parse the API envelope
	var apiResp APIResponse
	if err := json.Unmarshal(body, &apiResp); err != nil {
		fmt.Fprintf(os.Stderr, "Failed to parse response: %v\n", err)
		os.Exit(1)
	}

	// Step 5: Check for errors
	if apiResp.Error != nil {
		fmt.Fprintf(os.Stderr, "API error [%s]: %s\n", apiResp.Error.Code, apiResp.Error.Message)
		os.Exit(1)
	}

	// Step 6: Parse the quote data
	var quote QuoteResponse
	if err := json.Unmarshal(apiResp.Data, &quote); err != nil {
		fmt.Fprintf(os.Stderr, "Failed to parse quote: %v\n", err)
		os.Exit(1)
	}

	// Step 7: Display results
	fmt.Println("--- Quote Result ---")
	fmt.Printf("Request ID: %s\n", apiResp.Meta.RequestID)
	fmt.Printf("Provider:   %s\n", quote.Provider)
	fmt.Printf("Fee:        %d bps\n", quote.FeeBps)
	fmt.Printf("Dry quote:  %v\n", quote.IsDryQuote)

	// Pretty-print the full quote details
	prettyQuote, _ := json.MarshalIndent(json.RawMessage(quote.Quote), "", "  ")
	fmt.Printf("\nQuote details:\n%s\n", prettyQuote)
}
