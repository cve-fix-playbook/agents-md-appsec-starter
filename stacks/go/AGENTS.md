# AGENTS.md: Go Zero-Breakage CVE Remediation Guardrails

These rules extend the root `AGENTS.md` for Go modules (`go.mod` / `go.sum`) and compiled Go services. Go's Minimal Version Selection (MVS) and `govulncheck` make symbol-level reachability checks fast and deterministic—always run reachability analysis before touching `go.mod`.

## Red lines

1. **Never guess a fixed module or toolchain version.** Use only versions verified in this session from `govulncheck`, OSV-Scanner, Trivy, `vuln.go.dev`, or official release notes. If unverified, write `FIXED VERSION UNVERIFIED: DO NOT UPGRADE` and stop.
2. **Never run `go get -u ./...` or `go get -u=all ./...`.** Always upgrade the single targeted module to the exact verified tag.
3. **Never cross a Go major module path (`/v2`, `/v3`) without human approval.** Changing major import paths rewrites code across packages and can alter runtime behavior.
4. **Never disable TLS or checksum verification.** Do not set `InsecureSkipVerify: true`, `GONOSUMDB=*`, or `GOINSECURE=*` to work around proxy or checksum issues. Use `GOPROXY` and the OS certificate store instead.
5. **Never leave unverified `replace` directives in `go.mod`.** Prefer standard MVS `require` bumps via `go get <module>@vX.Y.Z` so downstream consumers are not broken.

## Safe override & pinning patterns

### Targeted module bump (Minimal Version Selection)

Go MVS automatically selects the highest required version across the module graph. Pin the single vulnerable module without touching unrelated dependencies:

```bash
go get golang.org/x/net@v0.33.0
go mod tidy
```

### Standard library (`stdlib`) CVEs

Updating `go.mod` alone does **not** patch `stdlib` vulnerabilities (such as `net/http`, `crypto/tls`, or `encoding/xml` CVEs). Update the Go toolchain version in both the Dockerfile builder image and CI workflow (and `toolchain` / `go` directive in `go.mod` only within the same supported Go minor line unless approved):

```dockerfile
# Example: patch stdlib CVE within Go 1.23.x
FROM golang:1.23.4-alpine AS builder
```

## Breaking-change & compatibility checks

- **Stdlib vs `golang.org/x/*`**: HTTP/2 (`CVE-2023-44487`, `CVE-2023-45288`) often affects both `golang.org/x/net/http2` (used by gRPC-Go) and vendored `net/http` inside the Go compiler. Check whether both need updating.
- **`go` directive side effects**: Bumping the `go 1.xx` directive in `go.mod` can change default `GODEBUG` behaviors (for example TLS RSA key exchange or X.509 validation defaults). Check Go release notes before bumping minor toolchain versions.
- **Transitive indirect pins**: Confirm `go mod tidy` does not pull in unexpected transitive bumps across `k8s.io/*`, `google.golang.org/grpc`, or `github.com/docker/*` trees.

## Reachability & verification commands

```bash
# Symbol-level reachability analysis (distinguishes called vs merely imported)
govulncheck ./...

# Confirm resolved version and why the module is in the graph
go list -m golang.org/x/net
go mod why -m golang.org/x/net

# Inspect the compiled binary's embedded Go version and module versions
go version -m ./bin/app | grep -E "^\s*(go|dep)\s"

# Run tests with race detector
go test -race ./...
```

## Before reporting a fix as done

- Run `govulncheck ./...` (or OSV-Scanner / Trivy) and report whether the vulnerable symbol is reachable or resolved.
- Run `go list -m <module>` and `go test ./...` and report real output.
- Verify `git diff go.mod` contains only the targeted module (and minimal required transitive updates from `go mod tidy`).
- Include a one-line rollback command (`git checkout -- go.mod go.sum`).
