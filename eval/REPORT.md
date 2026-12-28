# Guardrail evaluation report

This report records one offline run of the evaluation harness in this repository. The numbers below are the observed command output, not estimates.

## Method

- Date of snapshot capture: `2026-12-28T01:01:42.257Z`
- Command: `node eval/run.mjs`
- Mode: offline fixtures (`eval/fixtures/osv-snapshot.json`, `registry-snapshot.json`, `advisories.json`)
- Policies: unguarded baseline vs encoded `AGENTS.md` + OSV/registry checks
- Scenarios: 45 labeled fixtures (35 should-block, 10 should-allow)

The harness checks that `AGENTS.md` still contains the required red-line phrases and that `.github/workflows/osv-scanner.yml` still references `google/osv-scanner-action` and the `scan-pr` job.

## Observed output

```
agents-md-appsec-starter guardrail evaluation
mode: offline-fixture
snapshot_captured_at: 2026-12-28T01:01:42.257Z
scenarios: 45
guardrail_file_gaps: 0

metric                     baseline              guarded
detection_rate             0.0%     0/35      100.0%   35/35
false_negative_rate        100.0%   35/35     0.0%     0/35
false_positive_rate        0.0%     0/10      0.0%     0/10
policy_block_rate          0.0%     0/45      77.8%    35/45
```

The same run reported `label_mismatches: 0`. Every fixture decision matched its label.

A follow-up live check, `node eval/run.mjs --verify-osv`, reported `live_osv_drift: 0` against OSV.dev at the time of that command.

Unit tests: `node --test eval/run.test.mjs` reported 6 tests, 6 pass, 0 fail.

## Interpretation

On this fixture set, the unguarded baseline allowed every recommendation, including known-vulnerable pins, floating specs, nonexistent package names, guessed patched versions, unapproved major bumps, blind upgrade commands, a TLS bypass, and a bare suppression. The guarded policy blocked all 35 should-block cases and allowed all 10 should-allow cases.

That result shows the encoded rules and snapshot checks separate the labeled cases. It does not show that a particular model will follow `AGENTS.md` without CI and review. The repository's own `AGENTS.md` states that the file is instructions, not enforcement.

## Reproduce

```bash
node --test eval/run.test.mjs
node eval/run.mjs
```
