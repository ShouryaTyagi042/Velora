.PHONY: run build test test-int fmt vet migrate

# Loads .env if present, so `make run` works without exporting anything.
ifneq (,$(wildcard .env))
include .env
export
endif

run:      ; go run ./cmd/server
build:    ; go build -o bin/velora-server ./cmd/server
migrate:  ; go run ./cmd/server migrate
test:     ; go test -race ./...
test-int: ; VELORA_TEST_DSN=$${VELORA_TEST_DSN:-postgres:///velora_test?sslmode=disable} go test -race ./...
fmt:      ; gofmt -l -w .
vet:      ; go vet ./...
