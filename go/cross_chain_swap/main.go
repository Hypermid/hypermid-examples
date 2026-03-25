// cross_chain_swap demonstrates the full LI.FI swap lifecycle:
//   1. Call /execute to get a transaction request
//   2. Sign and broadcast the transaction
//   3. Poll /status until the swap completes
//
// Run: go run ./cross_chain_swap/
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

// ExecuteRequest is the body for POST /v1/execute.
type ExecuteRequest struct {
	FromChain   string  `json:"fromChain"`
	FromToken   string  `json:"fromToken"`
	FromAmount  string  `json:"fromAmount"`
	ToChain     string  `json:"toChain"`
	ToToken     string  `json:"toToken"`
	FromAddress string  `json:"fromAddress"`
	ToAddress   string  `json:"toAddress"`
	Slippage    float64 `json:"slippage,omitempty"`
}

// TransactionRequest from LI.FI execute response.
type TransactionRequest struct {
	To       string `json:"to"`
	Data     string `json:"data"`
	Value    string `json:"value"`
	From     string `json:"from"`
	ChainID  int    `json:"chainId"`
	GasLimit string `json:"gasLimit,omitempty"`
}

// ExecuteResponse from POST /v1/execute.
type ExecuteResponse struct {
	Provider           string             `json:"provider"`
	DepositMode        string             `json:"depositMode"`
	TransactionRequest TransactionRequest `json:"transactionRequest"`
	FeeBps             int                `json:"feeBps"`
}

// StatusResponse from GET /v1/status.
type StatusResponse struct {
	Provider string `json:"provider"`
	Status   string `json:"status"`
}

// APIResponse is the standard envelope.
type APIResponse struct {
	Data  json.RawMessage `json:"data"`
	Error *struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
	Meta struct {
		RequestID string `json:"requestId"`
	} `json:"meta"`
}

func main() {
	apiKey := os.Getenv("HYPERMID_API_KEY")

	myWallet := "0xYourWalletAddressHere"

	fmt.Println("Starting cross-chain swap: 100 USDC (Ethereum) → USDC (Arbitrum)")

	// Step 1: Call /execute to get the transaction data
	executeReq := ExecuteRequest{
		FromChain:   "1",
		FromToken:   "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", // USDC on Ethereum
		FromAmount:  "100000000",                                    // 100 USDC (6 decimals)
		ToChain:     "42161",
		ToToken:     "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", // USDC on Arbitrum
		FromAddress: myWallet,
		ToAddress:   myWallet,
		Slippage:    0.03,
	}

	execResp, err := postJSON[ExecuteResponse]("/v1/execute", executeReq, apiKey)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Execute failed: %v\n", err)
		os.Exit(1)
	}

	fmt.Printf("\nProvider: %s\n", execResp.Provider)
	fmt.Printf("Deposit mode: %s\n", execResp.DepositMode)
	fmt.Printf("Fee: %d bps\n", execResp.FeeBps)

	if execResp.Provider == "lifi" {
		tx := execResp.TransactionRequest
		fmt.Printf("\nTransaction to sign:\n")
		fmt.Printf("  To: %s\n", tx.To)
		fmt.Printf("  Value: %s\n", tx.Value)
		fmt.Printf("  Chain ID: %d\n", tx.ChainID)
		fmt.Printf("  Gas Limit: %s\n", tx.GasLimit)
	}

	// Step 2: Sign and broadcast the transaction
	// In a real app, you would use go-ethereum to sign:
	//
	//   client, _ := ethclient.Dial("https://mainnet.infura.io/v3/...")
	//   nonce, _ := client.PendingNonceAt(ctx, fromAddr)
	//   signedTx, _ := types.SignTx(tx, types.LatestSignerForChainID(chainID), privateKey)
	//   client.SendTransaction(ctx, signedTx)
	//   txHash := signedTx.Hash().Hex()

	fakeTxHash := "0x" + "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890"
	fmt.Printf("\n(Demo) Using placeholder tx hash: %s\n", fakeTxHash)

	// Step 3: Poll status until completion
	fmt.Println("\n--- Polling swap status ---")

	for attempt := 0; attempt < 60; attempt++ {
		status, err := getStatus(fakeTxHash, "1", "42161", apiKey)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Status poll failed: %v\n", err)
			break
		}

		timestamp := time.Now().Format("15:04:05")
		fmt.Printf("[%s] Status: %s\n", timestamp, status.Status)

		// Terminal states
		if status.Status == "DONE" {
			fmt.Println("\nSwap completed successfully!")
			break
		}
		if status.Status == "FAILED" {
			fmt.Println("\nSwap failed.")
			break
		}

		// Wait before next poll
		time.Sleep(10 * time.Second)
	}
}

// postJSON sends a POST request and parses the response.
func postJSON[T any](path string, body interface{}, apiKey string) (*T, error) {
	jsonBody, err := json.Marshal(body)
	if err != nil {
		return nil, fmt.Errorf("marshal body: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+path, bytes.NewReader(jsonBody))
	if err != nil {
		return nil, fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Content-Type", "application/json")
	if apiKey != "" {
		req.Header.Set("X-API-Key", apiKey)
	}

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request: %w", err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("read body: %w", err)
	}

	var apiResp APIResponse
	if err := json.Unmarshal(respBody, &apiResp); err != nil {
		return nil, fmt.Errorf("parse response: %w", err)
	}

	if apiResp.Error != nil {
		return nil, fmt.Errorf("API error [%s]: %s", apiResp.Error.Code, apiResp.Error.Message)
	}

	var result T
	if err := json.Unmarshal(apiResp.Data, &result); err != nil {
		return nil, fmt.Errorf("parse data: %w", err)
	}

	return &result, nil
}

// getStatus polls GET /v1/status.
func getStatus(txHash, fromChain, toChain, apiKey string) (*StatusResponse, error) {
	params := url.Values{}
	params.Set("txHash", txHash)
	params.Set("fromChain", fromChain)
	params.Set("toChain", toChain)

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	reqURL := fmt.Sprintf("%s/v1/status?%s", baseURL, params.Encode())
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

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var apiResp APIResponse
	if err := json.Unmarshal(body, &apiResp); err != nil {
		return nil, err
	}

	if apiResp.Error != nil {
		return nil, fmt.Errorf("[%s] %s", apiResp.Error.Code, apiResp.Error.Message)
	}

	var status StatusResponse
	if err := json.Unmarshal(apiResp.Data, &status); err != nil {
		return nil, err
	}

	return &status, nil
}
