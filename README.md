# agents-md-appsec-starter

A small, MIT-licensed starting point for keeping AI coding agents from "fixing" dependency CVEs in ways that break production.

It contains two files you can drop into any repo:

- **`AGENTS.md`**: guardrails that tell Claude Code, Cursor, Codex, and Copilot never to guess a fixed version, never to cross a major version without approval, and to prefer same-major pins and reachability checks.
- **`.github/workflows/osv-scanner.yml`**: a minimal [OSV-Scanner](https://google.github.io/osv-scanner/) workflow that fails pull requests introducing new known vulnerabilities and runs a weekly full scan.

## Quick start

```bash
# From the root of your repository
curl -fsSLO https://raw.githubusercontent.com/cve-fix-playbook/agents-md-appsec-starter/main/AGENTS.md
mkdir -p .github/workflows
curl -fsSL -o .github/workflows/osv-scanner.yml \
  https://raw.githubusercontent.com/cve-fix-playbook/agents-md-appsec-starter/main/.github/workflows/osv-scanner.yml
```

Commit both files. If you already have an `AGENTS.md`, append the guardrails section instead of overwriting it. Claude Code reads `CLAUDE.md`; add `Follow AGENTS.md for all dependency and security changes.` there, or symlink it.

## What the workflow does

| Trigger | Job | Behavior |
| --- | --- | --- |
| Pull request to `main` | `scan-pr` | Compares the PR against the base branch and fails if the PR adds a new known vulnerability |
| Push to `main`, weekly schedule | `scan-full` | Scans all dependencies and uploads results to Security > Code scanning |

The workflow uses Google's official reusable workflows pinned to `v2.8.0`, with read-only `contents` permission plus the `security-events: write` permission needed for SARIF upload. If SARIF upload to code scanning fails on a private repository (GitHub requires Code Security there for some uploads), set `upload-sarif: false`; the scan results still appear in the workflow run and as an artifact.

## Why instructions alone aren't enough

`AGENTS.md` is read by the model as context. Nothing forces the model to follow it. An agent under pressure to "make the alert go away" can still:

- suggest a fixed version that doesn't exist, or one from the wrong release line;
- run `npm audit fix --force` or jump a major version to clear a finding;
- add the CVE to an ignore file without justification.

Treat the file as the policy and CI as the check. The OSV-Scanner PR job catches newly introduced known vulnerabilities regardless of who or what wrote the change. Review every dependency diff before merging.

## Triage what the scanner finds

A scan tells you which packages are vulnerable, not which ones are being exploited. To rank a Trivy JSON report, CycloneDX SBOM, or manifest by CISA KEV, then EPSS, then CVSS, and export an OpenVEX draft, use the free browser-based triage tool:

**https://cve-fix-playbook.cve-fix-playbook.workers.dev/**

It runs in your browser, queries OSV.dev and FIRST EPSS directly, and doesn't store your manifests.

## Free Starter vs Full Kit

| | Free Starter (this repo) | [Full Kit](https://cve-fix-playbook.cve-fix-playbook.workers.dev/kit/) |
| --- | --- | --- |
| License | MIT | Commercial: Personal $49 (1 engineer) or Team $149 (up to 10 developers), one-time |
| Updates | MIT | Perpetual license + all v1.x updates included |
| Agent policy | Slim `AGENTS.md` (core red lines and remediation order) | Full `AGENTS.md` plus `CLAUDE.md`, `.cursorrules`, and GitHub Copilot instructions |
| Claude Code commands | Not included | `/cve-triage`, `/safe-override`, `/vex-draft` |
| Enforcement before the agent acts | None (instructions only) | Claude Code `PreToolUse` hook that blocks TLS bypasses, blind major upgrades, `curl \| sh`, and force-pushes to protected branches |
| Enforcement before commit | None | Git pre-commit gate: secrets, TLS bypasses, raw SQL concatenation, unannotated `.trivyignore` entries, unapproved major bumps in `package.json` |
| CI scanning | OSV-Scanner: new vulnerabilities on PRs, weekly full scan | Trivy scan plus a KEV/EPSS SLA gate for GitHub Actions and GitLab CI: blocks merges only on CISA KEV or EPSS >= 0.10, routes the rest to 14-day / 60-day SLA reports, honors OpenVEX suppressions, posts a PR comment |
| VEX output | Use the free homepage tool for an OpenVEX draft | `vex-emit.mjs`: OpenVEX v0.2.0 and CycloneDX 1.6 VEX from one decision file, plus a SHA-256 hash-chained `audit-trail.jsonl` with `--verify-audit` |
| Audit templates | None | EU CRA 24h/72h/14d checklist and auditor false-positive memo |
| When you can't upgrade | Guidance to use a compensating control | Cloudflare WAF Terraform rules, Nginx snippets, Java/Spring hardening flags, non-root distroless Dockerfile |
| Local triage | Free homepage tool (browser) | Offline `triage.mjs`: Trivy JSON, CycloneDX SBOM, `package.json`, `pom.xml` to summary, remediation prompts, and VEX draft |
| Runtime | GitHub Actions | Node.js 22+, no `npm install`, with 12 smoke tests |

The Full Kit is delivered through Polar, with an invoice at checkout. The purchaser gets read-only access to the private GitHub repo plus an offline ZIP. On a Team license, the other members (up to 10 people) use the included offline ZIP or an internal mirror.

## License

[MIT](./LICENSE)
