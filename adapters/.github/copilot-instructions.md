# GitHub Copilot Instructions: Zero-Breakage CVE Remediation

Follow the root `AGENTS.md` (and any stack-specific `AGENTS.md` in this repository) for all dependency upgrades, lockfile edits, and CVE fixes.

## Non-negotiable constraints

- **Verify every fixed version.** Never recall or invent a patched version from memory. Cite the scanner output or official advisory (OSV, GHSA, NVD, vendor bulletin) in the PR description. If no fixed version is verified, state `FIXED VERSION UNVERIFIED: DO NOT UPGRADE` and stop.
- **Stay within the current major version.** Never cross a major SemVer boundary (`javax.* -> jakarta.*`, Spring Boot `2 -> 3`, React `18 -> 19`, Pydantic `1 -> 2`, Go `/v2`) without explicit approval. Never run blind upgrade commands (`npm audit fix --force`, `go get -u ./...`, `mvn versions:use-latest-releases`, unpinned `pip install --upgrade`).
- **Keep TLS verification intact.** Never introduce `NODE_TLS_REJECT_UNAUTHORIZED=0`, `InsecureSkipVerify: true`, `verify=False`, `curl -k`, or `git config http.sslVerify false`.
- **Annotate every suppression.** Any `.trivyignore` or `osv-scanner.toml` addition must include a reachability reason, ticket ID, and `# EXPIRES: YYYY-MM-DD`.
- **Parameterize all SQL.** Never concatenate or interpolate untrusted input into SQL queries.

## Remediation & PR checklist

1. Check reachability before changing manifests; document non-reachability when the vulnerable symbol or feature is unused.
2. Prefer same-major pins and transitive overrides (`overrides`, `resolutions`, Maven `<dependencyManagement>`, Gradle `constraints`, `constraints.txt`, or targeted `go get`).
3. Re-run the ecosystem tree command (`npm ls`, `mvn dependency:tree`, `pip show` / `uv tree`, or `go list -m`), the scanner, and the test suite.
4. In the PR summary, list: CVE ID, package, verified fixed version source, real command output, and a one-line rollback (`git checkout -- <manifest> <lockfile>`).
