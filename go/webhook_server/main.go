// webhook_server sets up an HTTP server that receives HyperMid webhooks
// and verifies their HMAC-SHA256 signatures.
//
// Run: go run ./webhook_server/
package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
)

var (
	// Store this securely — from hm.createWebhook() response.
	webhookSecret = getEnvOrDefault("HYPERMID_WEBHOOK_SECRET", "whsec_your_secret_here")
	port          = getEnvOrDefault("PORT", "3456")
)

func main() {
	mux := http.NewServeMux()

	// Webhook endpoint
	mux.HandleFunc("POST /webhooks/hypermid", handleWebhook)

	// Health check
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"status":"ok","service":"hypermid-webhook-receiver"}`))
	})

	fmt.Printf("Webhook server listening on port %s\n", port)
	fmt.Printf("Webhook URL: http://localhost:%s/webhooks/hypermid\n\n", port)

	if err := http.ListenAndServe(":"+port, mux); err != nil {
		fmt.Fprintf(os.Stderr, "Server error: %v\n", err)
		os.Exit(1)
	}
}

func handleWebhook(w http.ResponseWriter, r *http.Request) {
	// Step 1: Read the raw body (needed for signature verification)
	body, err := io.ReadAll(r.Body)
	if err != nil {
		http.Error(w, "Failed to read body", http.StatusBadRequest)
		return
	}
	defer r.Body.Close()

	// Step 2: Extract headers
	signature := r.Header.Get("X-Hypermid-Signature")
	eventType := r.Header.Get("X-Hypermid-Event")

	if signature == "" {
		http.Error(w, "Missing signature", http.StatusUnauthorized)
		return
	}

	// Step 3: Verify the HMAC-SHA256 signature
	if !verifySignature(body, signature, webhookSecret) {
		fmt.Println("WARNING: Webhook signature verification failed")
		http.Error(w, "Invalid signature", http.StatusUnauthorized)
		return
	}

	// Step 4: Parse the payload
	var payload map[string]interface{}
	if err := json.Unmarshal(body, &payload); err != nil {
		http.Error(w, "Invalid JSON", http.StatusBadRequest)
		return
	}

	fmt.Printf("\n--- Webhook Received ---\n")
	fmt.Printf("Event: %s\n", eventType)
	prettyPayload, _ := json.MarshalIndent(payload, "", "  ")
	fmt.Printf("Payload: %s\n", prettyPayload)

	// Step 5: Handle the event
	switch eventType {
	case "swap.completed":
		fmt.Printf("Swap completed: tx=%v, amount=$%v\n",
			payload["tx_hash"], payload["amount_usd"])
	case "onramp.completed":
		fmt.Printf("On-ramp completed: order=%v, amount=%v\n",
			payload["order_uid"], payload["dst_amount"])
	default:
		fmt.Printf("Unknown event type: %s\n", eventType)
	}

	// Step 6: Acknowledge receipt
	w.WriteHeader(http.StatusOK)
}

// verifySignature checks the HMAC-SHA256 signature of the webhook body.
func verifySignature(body []byte, signature, secret string) bool {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	expected := hex.EncodeToString(mac.Sum(nil))

	// Constant-time comparison to prevent timing attacks
	return hmac.Equal([]byte(expected), []byte(signature))
}

func getEnvOrDefault(key, defaultVal string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultVal
}
