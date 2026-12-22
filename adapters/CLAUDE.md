# CLAUDE.md: AppSec & CVE Remediation Adapter

Follow `AGENTS.md` (and any stack-specific `AGENTS.md` in this repository) for all dependency updates, lockfile changes, and vulnerability triage.

## Hard stop rules

- **No guessed versions**: Only use a fixed version shown in current session scanner output (OSV-Scanner, Trivy, Grype) or an official advisory (OSV, GHSA, NVD, vendor bulletin). Otherwise print `FIXED VERSION UNVERIFIED: DO NOT UPGRADE` and stop.
- **No unapproved major bumps**: Never cross a SemVer major boundary (`1.x -> 2.x`, Spring Boot `2 -> 3`, React `18 -> 19`, Pydantic `1 -> 2`) without explicit approval in this session.
- **No blind upgrade commands**: Never run `npm audit fix --force`, `pnpm up --latest`, `yarn upgrade --latest`, `mvn versions:use-latest-releases`, `go get -u ./...`, or unpinned `pip install --upgrade`.
- **No TLS bypasses**: Never set `NODE_TLS_REJECT_UNAUTHORIZED=0`, `rejectUnauthorized: false`, `InsecureSkipVerify: true`, `verify=False`, `curl -k`, or `git config http.sslVerify false`.
- **No silent suppressions**: Every `.trivyignore` or `osv-scanner.toml` entry requires a justification, ticket ID, and `# EXPIRES: YYYY-MM-DD`.

## Required workflow before finishing a CVE fix

1. Check reachability first; if unreachable, document evidence instead of churning dependencies.
2. Prefer a same-major override (`overrides`, `resolutions`, `<dependencyManagement>`, Gradle `constraints`, `constraints.txt`, or targeted `go get`).
3. Verify the resolved dependency tree (`mvn dependency:tree`, `npm ls`, `uv tree` / `pip show`, or `go list -m`) and run the build and test suite.
4. Report the exact CVE ID, verified fixed version source, files changed, real verification command output, and a one-line rollback command.
