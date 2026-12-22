# AGENTS.md: Node.js & Next.js Zero-Breakage CVE Remediation Guardrails

These rules extend the root `AGENTS.md` for JavaScript and TypeScript repositories using `npm`, `pnpm`, or `yarn`, including Next.js, React, Express, Fastify, and Vite applications.

## Red lines

1. **Never guess a fixed version.** Use only versions confirmed in this session from OSV-Scanner, Trivy, npm advisories, GHSA, or official release notes. If unverified, write `FIXED VERSION UNVERIFIED: DO NOT UPGRADE` and stop.
2. **Never run blind force-upgrade commands.** Do not run `npm audit fix --force`, `npm update --force`, `pnpm up --latest`, or `yarn upgrade --latest`.
3. **Never cross a major framework boundary without human approval.** Stay on the active major line for Next.js (`12.x`, `13.x`, `14.x`, `15.x`), React (`18.x` vs `19.x`), Vite (`4.x`, `5.x`, `6.x`), and Express (`4.x` vs `5.x`).
4. **Never bypass TLS or strict peer checks blindly.** No `NODE_TLS_REJECT_UNAUTHORIZED=0`, `rejectUnauthorized: false`, or `npm config set strict-ssl false`. Behind a corporate proxy, use `node --use-system-ca` or `NODE_EXTRA_CA_CERTS`.
5. **Never edit lockfiles by hand.** Regenerate `package-lock.json`, `pnpm-lock.yaml`, or `yarn.lock` through the package manager after adding a targeted pin or override.

## Safe override & pinning patterns

### npm (`package.json` `overrides`)

Use `overrides` to pin a vulnerable transitive package without bumping its parent framework:

```json
{
  "overrides": {
    "vite": "6.2.3"
  }
}
```

Refresh only the lockfile cleanly and verify with a clean install:

```bash
npm install --package-lock-only && npm ci
```

### pnpm (`package.json` `pnpm.overrides`)

Scope overrides by SemVer range in monorepos so multiple major branches stay isolated:

```json
{
  "pnpm": {
    "overrides": {
      "vite@^5.0.0": ">=5.4.15",
      "vite@^6.2.0": ">=6.2.3"
    }
  }
}
```

```bash
pnpm install --no-frozen-lockfile && pnpm install --frozen-lockfile
```

### Yarn (`package.json` `resolutions`)

```json
{
  "resolutions": {
    "**/next": "14.2.25"
  }
}
```

## Breaking-change & compatibility checks

- **React & React Server Components**: Keep `react`, `react-dom`, and `react-server-dom-*` on identical patch versions. Never cross React `18 -> 19` as a side effect of patching Next.js.
- **Next.js**: Verify whether the app is self-hosted (`next start` / standalone output) vs static export (`output: 'export'`), and audit `middleware.ts` / `src/middleware.ts` for auth-only checks when triaging middleware CVEs.
- **Dev-only vs production runtime**: Check `npm ls --omit=dev <pkg>` (or `pnpm why --prod <pkg>`). Build tools like Vite, Webpack, and Storybook often do not run in production containers; verify no Dockerfile starts a dev server with `--host`.
- **Nested copies**: A direct version bump in `package.json` often leaves an older transitive copy nested inside another dependency. Always inspect the full tree.

## Reachability & verification commands

```bash
# Confirm every resolved direct and transitive copy meets the safe version
npm ls next
pnpm why vite
yarn why express

# Check whether the package ships in production runtime dependencies
npm ls --omit=dev vite

# Verify production build and tests
npm run build && npm test
```

## Before reporting a fix as done

- Run `npm ls <pkg>` (or `pnpm why` / `yarn why`) and confirm zero vulnerable nested copies remain.
- Re-run OSV-Scanner or Trivy against the lockfile and confirm the CVE is cleared.
- Run `npm run build` and `npm test` (plus `tsc --noEmit` if TypeScript) and report real output.
- Include a one-line rollback command (`git checkout -- package.json package-lock.json`).
