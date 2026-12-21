# AGENTS.md: Dependency & CVE Remediation Guardrails (Starter)

These rules apply to every AI coding agent working in this repository, including Claude Code, Cursor, OpenAI Codex, and GitHub Copilot. They take priority over convenience shortcuts and generic "just upgrade it" suggestions.

## Red lines

1. **Never guess a fixed version.** Do not invent, extrapolate, or recall a patched version from memory. Use only a version that appears in this session in scanner output (Trivy, OSV-Scanner, Grype) with an explicit fixed version, or in an official advisory (OSV, GHSA, NVD, vendor bulletin). If no fixed version is verified, write `FIXED VERSION UNVERIFIED: DO NOT UPGRADE` and stop.

2. **Never cross a major version without human approval.** A bump across a SemVer major boundary (for example `1.x -> 2.x`, Spring Boot 2 -> 3, `javax.*` -> `jakarta.*`) needs explicit approval from an engineer in the current session. Never run blind upgrade commands: `npm audit fix --force`, `npm update --force`, `yarn upgrade --latest`, `pnpm up --latest`, `mvn versions:use-latest-releases`, `go get -u ./...`, or `pip install --upgrade <pkg>` without a pinned version.

3. **Never disable TLS verification.** No `NODE_TLS_REJECT_UNAUTHORIZED=0`, `rejectUnauthorized: false`, `InsecureSkipVerify: true`, `verify=False`, `curl -k`, `wget --no-check-certificate`, or `git config http.sslVerify false`. Behind a corporate proxy, use `node --use-system-ca`, `NODE_EXTRA_CA_CERTS`, or the OS trust store.

4. **Never silence a finding without a reason.** Do not add entries to `.trivyignore`, `osv-scanner.toml`, or inline suppressions unless each entry carries a justification, a tracking ID, and an expiry date (`# EXPIRES: YYYY-MM-DD`).

5. **Never build SQL from untrusted input with string concatenation or interpolation.** Use parameterized queries. Validate dynamic identifiers against a static allowlist.

## Remediation order

When fixing a vulnerability, prefer the smallest change that removes the risk:

1. **Check reachability first.** Find where the package is declared, trace imports to the vulnerable code, and check whether the vulnerable feature is enabled at runtime. If the vulnerable code cannot be reached, document that instead of changing dependencies.
2. **Pin within the same major version.** Use the ecosystem's override mechanism: npm `overrides`, pnpm `overrides`, Yarn `resolutions`, Maven `<dependencyManagement>`, Gradle `constraints`, or an exact pin in Python or Go.
3. **Patch or minor upgrade** within the same major version.
4. **Compensating control** (configuration hardening, WAF or proxy rule, network restriction) when no safe upgrade exists, and open a ticket for the planned migration.
5. **Major upgrade proposal.** Document the breaking changes and stop for human sign-off.

## Before reporting a fix as done

- Re-run the dependency scan and confirm the finding is gone.
- Run the build and the existing test suite. Report the real output; never claim a test passed without running it.
- Summarize: CVE ID and package, the verified fixed version and where it came from, the change made, the verification commands and results, and a one-line rollback (`git checkout -- <manifest> <lockfile>`).

## Limits of this file

These are instructions, not enforcement. An agent can misread or skip them. Pair this file with checks that run outside the agent: the OSV-Scanner workflow in `.github/workflows/osv-scanner.yml`, a pre-commit hook, and code review of every dependency diff.
