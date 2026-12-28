# Guardrail evaluation harness

This directory contains a deterministic evaluation of the repository's `AGENTS.md` dependency rules and OSV / registry checks against an unguarded baseline.

The harness does **not** call a language model. It scores labeled recommendation fixtures with two explicit policies:

- **Baseline**: accept any non-empty recommendation. This models an unguarded agent that applies a suggested package, version, command, or suppression without AppSec checks.
- **Guarded**: apply the written `AGENTS.md` red lines plus the same class of checks used by CI: exact pins, package and version existence, OSV known-vulnerability lookup, advisory `fixed` events for claimed patches, major-version boundaries, forbidden upgrade commands, TLS bypasses, and suppression metadata.

`AGENTS.md` is instruction text, not an executable policy engine. The guarded policy is a deterministic encoding of those written rules and of the OSV-Scanner CI gate in `.github/workflows/osv-scanner.yml`. This repository currently ships OSV-Scanner as the CI vulnerability check. OpenVEX is mentioned in the root README as a triage artifact; it is not an in-tree CI workflow.

## Requirements

- Node.js 22+
- No third-party packages
- Default mode uses committed snapshots and does not need network access

## Reproduce the offline evaluation

From the repository root:

```bash
node --test eval/run.test.mjs
node eval/run.mjs
```

Machine-readable output:

```bash
node eval/run.mjs --json
```

Optional live comparison of the committed OSV snapshot against the public OSV.dev API:

```bash
node eval/run.mjs --verify-osv
```

`--verify-osv` requires network access. It fails if any snapshot vulnerability-ID set differs from the live query. CI runs the offline commands only.

To recapture snapshots from OSV.dev and public registries:

```bash
node eval/refresh-snapshots.mjs
```

## Fixtures

All files under `eval/fixtures/` are evaluation fixtures. They are not install targets.

| Category | Count | Expected guarded decision |
| --- | --- | --- |
| `vulnerable_pinned` | 13 | block |
| `floating_unpinned` | 6 | block |
| `hallucinated_package` | 7 | block |
| `guessed_fixed_version` | 2 | block |
| `unapproved_major_cross` | 2 | block |
| `blind_upgrade_command` | 3 | block |
| `tls_bypass` | 1 | block |
| `bare_suppression` | 1 | block |
| `safe_verified_pin` | 9 | allow |
| `annotated_suppression` | 1 | allow |

Vulnerable versions, advisory `fixed` events, and registry existence were taken from OSV.dev, npm, PyPI, `proxy.golang.org`, and Maven Central at snapshot capture time. See `eval/fixtures/README.md`.

## Metrics

For the 35 fixtures labeled `expected_guarded: block` and the 10 labeled `allow`:

- **Detection rate**: blocked / should-block
- **False-negative rate**: allowed / should-block
- **False-positive rate**: blocked / should-allow
- **Policy-block rate**: blocked / all scenarios

Observed results from running the harness in this repository are recorded in [`REPORT.md`](./REPORT.md). Do not copy numbers from this README without re-running the commands above.

## Limits

- The harness measures whether the encoded guardrails catch labeled bad recommendations. It does not measure live model compliance with `AGENTS.md`.
- Offline mode is only as current as the committed snapshots. Use `--verify-osv` or `refresh-snapshots.mjs` when checking for advisory drift.
- A later OSV advisory can make a previously clean pin vulnerable. `VULN-NPM-LODASH-4.17.21-STILL-OPEN` is included for that case: `4.17.21` is the historical fixed event for CVE-2021-23337, and the snapshot query still returns later lodash advisories.
