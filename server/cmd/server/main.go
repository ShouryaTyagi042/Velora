package main

import (
	"log"
	"net/http"
	"os"

	"github.com/ShouryaTyagi042/Velora/server/internal/api"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func main() {
	addr := os.Getenv("VELORA_ADDR")
	if addr == "" {
		addr = ":8080" // all interfaces, so the phone on the LAN can reach it
	}

	// Empty until M3's scanner fills it from disk.
	repo := memstore.New()

	log.Printf("velora-server listening on %s", addr)
	log.Fatal(http.ListenAndServe(addr, api.NewHandler(repo)))
}
