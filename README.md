# agents-md-appsec-starter

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

A zero-dependency, MIT-licensed starter kit of `AGENTS.md` rulebooks, editor adapters, and CI checks that keep AI coding agents from "fixing" dependency CVEs in ways that break production.

## What's included

- **Core policy ([`AGENTS.md`](./AGENTS.md))**: hard guardrails instructing Claude Code, Cursor, Codex, and GitHub Copilot never to guess fixed versions, never to cross SemVer major boundaries without approval, and to prefer reachability checks and same-major overrides.
- **Stack-specific rulebooks (`stacks/`)**: ecosystem-aware override syntax, breaking-change landmines, and tree verification commands for Java/Spring, Python/uv/FastAPI, Go, and Node/Next.js.
- **Editor & agent adapters (`adapters/`)**: ready-to-drop config files for Claude Code, Cursor (`.mdc` scoped to manifests and lockfiles), and GitHub Copilot.
- **CI enforcement ([`.github/workflows/osv-scanner.yml`](./.github/workflows/osv-scanner.yml))**: Google's official [OSV-Scanner](https://google.github.io/osv-scanner/) reusable workflow pinned to `v2.8.0` to block PRs that introduce new known vulnerabilities.
- **Guardrail evaluation ([`eval/`](./eval/))**: deterministic fixtures and a zero-dependency Node.js harness that scores an unguarded baseline against the encoded `AGENTS.md` rules and OSV/registry checks.

## Stack comparison

| Stack | Rulebook | Manifests & Lockfiles | Safe Override Pattern | Verification Command |
| --- | --- | --- | --- | --- |
| Core (all stacks) | [`AGENTS.md`](./AGENTS.md) | Any | Same-major pin or reachability check | Scanner + build + tests |
| Java / Spring | [`stacks/java-spring/AGENTS.md`](./stacks/java-spring/AGENTS.md) | `pom.xml`, `build.gradle(.kts)` | Spring Boot `<properties>`, `<dependencyManagement>` BOM, Gradle `constraints` | `mvn dependency:tree` / `./gradlew dependencyInsight` |
| Python / uv / FastAPI | [`stacks/python-uv-fastapi/AGENTS.md`](./stacks/python-uv-fastapi/AGENTS.md) | `pyproject.toml`, `uv.lock`, `requirements.txt` | `[tool.uv] constraint-dependencies`, `constraints.txt`, `uv lock --upgrade-package` | `uv tree --package <pkg>` / `pip check` |
| Go | [`stacks/go/AGENTS.md`](./stacks/go/AGENTS.md) | `go.mod`, `go.sum`, `Dockerfile` | Minimal Version Selection (`go get <mod>@vX.Y.Z`) + stdlib toolchain patch | `govulncheck ./...` / `go list -m` |
| Node / Next.js | [`stacks/node-nextjs/AGENTS.md`](./stacks/node-nextjs/AGENTS.md) | `package.json`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock` | `overrides`, `pnpm.overrides`, `resolutions` (no `--force`) | `npm ls` / `pnpm why` / `yarn why` |

## 30-second quickstart

### 1. Copy the core policy and OSV-Scanner workflow

```bash
# Run from the root of your repository
curl -fsSLO https://raw.githubusercontent.com/cve-fix-playbook/agents-md-appsec-starter/main/AGENTS.md
mkdir -p .github/workflows
curl -fsSL -o .github/workflows/osv-scanner.yml \
  https://raw.githubusercontent.com/cve-fix-playbook/agents-md-appsec-starter/main/.github/workflows/osv-scanner.yml
```

### 2. Append a stack rulebook (pick your stack)

**Java / Spring (Maven or Gradle):**

```bash
curl -fsSL https://raw.githubusercontent.com/cve-fix-playbook/agents-md-appsec-starter/main/stacks/java-spring/AGENTS.md >> AGENTS.md
```

**Python (uv / FastAPI / pip):**

```bash
curl -fsSL https://raw.githubusercontent.com/cve-fix-playbook/agents-md-appsec-starter/main/stacks/python-uv-fastapi/AGENTS.md >> AGENTS.md
```

**Go:**

```bash
curl -fsSL https://raw.githubusercontent.com/cve-fix-playbook/agents-md-appsec-starter/main/stacks/go/AGENTS.md >> AGENTS.md
```

**Node.js / Next.js:**

```bash
curl -fsSL https://raw.githubusercontent.com/cve-fix-playbook/agents-md-appsec-starter/main/stacks/node-nextjs/AGENTS.md >> AGENTS.md
```

### 3. Add an editor/agent adapter (pick what your team uses)

**Claude Code (`CLAUDE.md`):**

```bash
curl -fsSLO https://raw.githubusercontent.com/cve-fix-playbook/agents-md-appsec-starter/main/adapters/CLAUDE.md
```

**Cursor (`.cursor/rules/appsec-cve-fix.mdc`):**

```bash
mkdir -p .cursor/rules
curl -fsSL -o .cursor/rules/appsec-cve-fix.mdc \
  https://raw.githubusercontent.com/cve-fix-playbook/agents-md-appsec-starter/main/adapters/.cursor/rules/appsec-cve-fix.mdc
```

**GitHub Copilot (`.github/copilot-instructions.md`):**

```bash
mkdir -p .github
curl -fsSL -o .github/copilot-instructions.md \
  https://raw.githubusercontent.com/cve-fix-playbook/agents-md-appsec-starter/main/adapters/.github/copilot-instructions.md
```

Commit the copied files. If your repository already has an `AGENTS.md`, `CLAUDE.md`, or `.github/copilot-instructions.md`, append the guardrails section instead of overwriting your existing instructions.

## What the OSV-Scanner workflow does

| Trigger | Job | Behavior |
| --- | --- | --- |
| Pull request to `main` | `scan-pr` | Compares the PR against the base branch and fails if the PR adds a new known vulnerability |
| Push to `main`, weekly schedule | `scan-full` | Scans all dependencies and reports results in the workflow run |

The workflow uses Google's official reusable workflows pinned to `v2.8.0`, with read-only `contents` permission plus the `security-events: write` permission needed for SARIF upload. By default `upload-sarif` is `false`, so scan results appear in the workflow run and as an artifact; public repos, or private repos with Code Security, can set it to `true` to report results to the Security tab.

## Why instructions alone aren't enough

`AGENTS.md` and editor adapters are read by the model as context. Nothing forces a model to obey them. An agent under pressure to "make the alert go away" can still:

- invent a fixed version that doesn't exist or belongs to a different major line;
- run `npm audit fix --force`, `go get -u ./...`, or jump a major version to clear a finding;
- add a CVE to an ignore file without justification or expiry.

Treat these files as the policy and CI as the check. The OSV-Scanner PR job catches newly introduced known vulnerabilities regardless of who or what wrote the change. Always review dependency diffs before merging.

## Validating this repository

Requires Node.js 22+ with zero external packages (`npm install` is not needed):

```bash
node scripts/validate-starter.mjs
node --test eval/run.test.mjs
node eval/run.mjs
```

## Guardrail evaluation

[`eval/`](./eval/) scores 45 labeled dependency-selection fixtures. The baseline policy accepts every non-empty recommendation. The guarded policy applies the `AGENTS.md` red lines plus OSV and registry checks. Fixtures cover known-vulnerable pins from OSV, floating specs, nonexistent or slopsquat-style names, guessed fixed versions, unapproved major bumps, blind upgrade commands, a TLS bypass, and suppressions.

Observed offline result from `node eval/run.mjs` in this repository (`snapshot_captured_at: 2026-12-28T01:01:42.257Z`):

| Metric | Baseline | Guarded |
| --- | --- | --- |
| Detection rate | 0.0% (0/35) | 100.0% (35/35) |
| False-negative rate | 100.0% (35/35) | 0.0% (0/35) |
| False-positive rate | 0.0% (0/10) | 0.0% (0/10) |
| Policy-block rate | 0.0% (0/45) | 77.8% (35/45) |

The run reported `label_mismatches: 0`. Methodology, limits, and the full command output are in [`eval/README.md`](./eval/README.md) and [`eval/REPORT.md`](./eval/REPORT.md). Re-run the commands above to reproduce the table. The harness measures the encoded rules against fixtures; it does not measure live model compliance.

## Triage what the scanner finds

A scanner reports which packages are vulnerable, not which ones are actively exploited. Rank findings by CISA KEV, then EPSS, then CVSS, and record exploitability decisions in an OpenVEX document before changing manifests.

## License

[MIT](./LICENSE)
