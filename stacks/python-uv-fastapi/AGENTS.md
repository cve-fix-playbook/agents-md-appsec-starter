# AGENTS.md: Python (uv / FastAPI / pip) Zero-Breakage CVE Remediation Guardrails

These rules extend the root `AGENTS.md` for Python services using `uv` (`pyproject.toml` + `uv.lock`), `pip` (`requirements.txt` / `constraints.txt`), or Poetry (`poetry.lock`), including FastAPI, Starlette, Pydantic, Django, and Cryptography workloads.

## Red lines

1. **Never guess a fixed version.** Use only versions confirmed in this session from Trivy, OSV-Scanner, pip-audit, OSV.dev, GHSA, or PyPA advisories. If unverified, write `FIXED VERSION UNVERIFIED: DO NOT UPGRADE` and stop.
2. **Never cross a major compatibility boundary without human sign-off.** Do not silently migrate Pydantic `1.x -> 2.x`, SQLAlchemy `1.4 -> 2.0`, Django major LTS lines, or bump `requires-python` to satisfy a transitive patch.
3. **Never run unbounded upgrades.** Do not run `pip install --upgrade <pkg>` without an exact or upper-bounded pin, `uv lock --upgrade` across all packages, or `poetry update` without scoping to the affected package.
4. **Never disable TLS or hash verification** (`pip install --trusted-host ...`, `verify=False`, `PYTHONHTTPSVERIFY=0`, or removing `--require-hashes`). Behind a corporate proxy, set `SSL_CERT_FILE` or `REQUESTS_CA_BUNDLE` to the trusted corporate bundle.
5. **Never silence an alert without expiry metadata.** Any suppression in `osv-scanner.toml` or `.trivyignore` must document the justification, ticket ID, and `# EXPIRES: YYYY-MM-DD`.

## Safe override & pinning patterns

### uv (`pyproject.toml` + `uv.lock`)

Pin a transitive dependency within its current major line using `constraint-dependencies` (or `override-dependencies` only when an upstream upper cap blocks a safe patch):

```toml
[tool.uv]
constraint-dependencies = [
  "aiohttp>=3.9.2,<4.0.0",
  "starlette>=1.0.1,<2.0.0",
]
```

Then upgrade only the targeted package in `uv.lock`:

```bash
uv lock --upgrade-package aiohttp && uv sync --frozen
```

### pip (`requirements.txt` + `constraints.txt`)

Keep direct dependencies untouched and constrain transitive resolution in `constraints.txt`:

```text
# constraints.txt — same-major security pins
aiohttp>=3.9.2,<4.0.0
urllib3>=2.2.2,<3.0.0
```

```bash
pip install -r requirements.txt -c constraints.txt
```

### Poetry (`pyproject.toml` + `poetry.lock`)

```bash
poetry update aiohttp --lock
```

## Breaking-change & compatibility checks

- **FastAPI ↔ Starlette**: FastAPI pins tight Starlette ranges. Always check `pip check` / `uv lock` resolution so a Starlette bump does not conflict with FastAPI's middleware or lifespan signatures.
- **Pydantic v1 vs v2**: Never allow a transitive update to pull Pydantic `2.x` into a `1.x` codebase (or vice versa); validator decorators and `.dict()` / `.model_dump()` APIs break at import time.
- **Native extensions (`cryptography`, `pillow`, `lxml`)**: Verify prebuilt wheels exist for the container target architecture and libc (`glibc` vs Alpine `musl`). Do not pull in a version that forces Rust/C compilation inside a slim production Dockerfile.
- **Server vs client reachability**: Packages like `aiohttp` or `werkzeug` are frequently pulled in transitively as HTTP clients or test helpers. Grep for server primitives (`aiohttp.web`, `web.static`, `follow_symlinks=True`) before shipping unnecessary churn.

## Reachability & verification commands

```bash
# Inspect exact resolved version and why it is installed
uv tree --package aiohttp
pip show aiohttp && pip check

# Check static reachability in application code
git grep -nE "aiohttp\.web|web\.static|follow_symlinks" -- "*.py"

# Run test suite against the locked environment
uv run pytest
```

## Before reporting a fix as done

- Verify the resolved version with `uv tree --package <pkg>` or `pip show <pkg>` and confirm zero dependency conflicts via `pip check`.
- Re-run OSV-Scanner or Trivy against `uv.lock` / `requirements.txt` and confirm the finding is cleared.
- Run `pytest` (and `mypy` / `ruff` if configured) and report real command output.
- Include a one-line rollback command (`git checkout -- pyproject.toml uv.lock` or `git checkout -- requirements.txt constraints.txt`).
