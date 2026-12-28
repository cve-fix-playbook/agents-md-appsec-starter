# Evaluation fixtures

These files are **evaluation fixtures only**. They are not application manifests, lockfiles, or install targets.

| File | Purpose |
| --- | --- |
| `scenarios.json` | Labeled dependency-selection cases: vulnerable pins, floating specs, hallucinated or slopsquat-style names, guessed fixed versions, unapproved major bumps, blind upgrade commands, TLS bypasses, bare suppressions, and safe same-major pins. |
| `osv-snapshot.json` | Offline OSV.dev query results captured for the package versions named in the scenarios. |
| `registry-snapshot.json` | Offline package and version existence checks against npm, PyPI, the Go module proxy, and Maven Central. |
| `advisories.json` | Offline OSV advisory records, including `fixed` events used to judge claimed patched versions. |

Refresh snapshots only when intentionally recapturing public data:

```bash
node eval/refresh-snapshots.mjs
```

CI and the default local command use the committed snapshots and do not call the network.
