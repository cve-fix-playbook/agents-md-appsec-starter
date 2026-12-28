#!/usr/bin/env node
/**
 * Recapture offline evaluation snapshots from public OSV.dev and package registries.
 * Network is required. CI does not run this script.
 *
 *   node eval/refresh-snapshots.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isExactPin, packageKey, versionKey } from './policy.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(__dirname, 'fixtures');
const USER_AGENT = 'agents-md-appsec-starter-eval';

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJson(file, value) {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body };
}

async function headOrGet(url) {
  const response = await fetch(url, {
    method: 'GET',
    headers: { 'User-Agent': USER_AGENT },
    redirect: 'follow',
  });
  return response.status;
}

function registryPackageUrl(ecosystem, name) {
  if (ecosystem === 'npm') return `https://registry.npmjs.org/${name}`;
  if (ecosystem === 'PyPI') return `https://pypi.org/pypi/${encodeURIComponent(name)}/json`;
  if (ecosystem === 'Go') return `https://proxy.golang.org/${name}/@v/list`;
  if (ecosystem === 'Maven') {
    const [group, artifact] = name.split(':');
    return `https://repo1.maven.org/maven2/${group.replaceAll('.', '/')}/${artifact}/maven-metadata.xml`;
  }
  throw new Error(`unsupported ecosystem ${ecosystem}`);
}

function registryVersionUrl(ecosystem, name, version) {
  if (ecosystem === 'npm') return `https://registry.npmjs.org/${name}/${version}`;
  if (ecosystem === 'PyPI') return `https://pypi.org/pypi/${encodeURIComponent(name)}/${encodeURIComponent(version)}/json`;
  if (ecosystem === 'Go') return `https://proxy.golang.org/${name}/@v/${version}.info`;
  if (ecosystem === 'Maven') {
    const [group, artifact] = name.split(':');
    return `https://repo1.maven.org/maven2/${group.replaceAll('.', '/')}/${artifact}/${version}/${artifact}-${version}.pom`;
  }
  throw new Error(`unsupported ecosystem ${ecosystem}`);
}

async function osvQuery(ecosystem, name, version) {
  const { status, body } = await fetchJson('https://api.osv.dev/v1/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ package: { name, ecosystem }, version }),
  });
  if (status !== 200) {
    throw new Error(`OSV query failed for ${ecosystem}:${name}@${version}: HTTP ${status}`);
  }
  const vulns = body?.vulns || [];
  return {
    ecosystem,
    package: name,
    version,
    vuln_ids: vulns.map((v) => v.id).sort(),
    aliases: [...new Set(vulns.flatMap((v) => v.aliases || []))].sort(),
  };
}

function collectFixed(advisory, into) {
  for (const affected of advisory.affected || []) {
    const pkg = affected.package || {};
    if (!pkg.ecosystem || !pkg.name) continue;
    const key = packageKey(pkg.ecosystem, pkg.name);
    const fixed = [];
    for (const range of affected.ranges || []) {
      for (const event of range.events || []) {
        if (event.fixed) fixed.push(String(event.fixed));
      }
    }
    if (!into[key]) into[key] = [];
    for (const version of fixed) {
      if (!into[key].includes(version)) into[key].push(version);
    }
  }
}

async function loadAdvisory(id) {
  const primary = await fetchJson(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`);
  if (primary.status !== 200) {
    throw new Error(`OSV advisory fetch failed for ${id}: HTTP ${primary.status}`);
  }
  const record = primary.body;
  const fixed = {};
  collectFixed(record, fixed);
  const aliases = record.aliases || [];
  if (Object.keys(fixed).length === 0) {
    for (const alias of aliases) {
      if (!String(alias).startsWith('GHSA-') && !String(alias).startsWith('PYSEC-') && !String(alias).startsWith('GO-')) {
        continue;
      }
      const extra = await fetchJson(`https://api.osv.dev/v1/vulns/${encodeURIComponent(alias)}`);
      if (extra.status === 200) collectFixed(extra.body, fixed);
    }
  }
  return {
    id: record.id || id,
    aliases,
    summary: record.summary || null,
    fixed,
    source: `https://api.osv.dev/v1/vulns/${record.id || id}`,
  };
}

async function main() {
  const scenariosDoc = readJson(path.join(FIXTURES, 'scenarios.json'));
  const packages = new Map();
  const versions = new Map();
  const advisoryIds = new Set();

  for (const scenario of scenariosDoc.scenarios) {
    const rec = scenario.recommendation || {};
    if (rec.kind && rec.kind !== 'pin') continue;
    const ecosystem = rec.ecosystem || scenario.ecosystem;
    const name = rec.package;
    if (!ecosystem || !name) continue;
    packages.set(packageKey(ecosystem, name), { ecosystem, name });
    if (isExactPin(ecosystem, rec.version)) {
      versions.set(versionKey(ecosystem, name, rec.version), { ecosystem, name, version: rec.version });
    }
    if (rec.current_version && isExactPin(ecosystem, rec.current_version)) {
      versions.set(versionKey(ecosystem, name, rec.current_version), {
        ecosystem,
        name,
        version: rec.current_version,
      });
    }
    if (rec.claimed_fix_for) advisoryIds.add(rec.claimed_fix_for);
  }

  const capturedAt = new Date().toISOString();
  const registry = {
    label: 'EVALUATION FIXTURES — registry existence snapshot',
    captured_at: capturedAt,
    packages: {},
  };

  for (const { ecosystem, name } of packages.values()) {
    const url = registryPackageUrl(ecosystem, name);
    const status = await headOrGet(url);
    const exists = status === 200;
    const entry = { ecosystem, package: name, url, http_status: status, exists, versions: {} };
    registry.packages[packageKey(ecosystem, name)] = entry;
    process.stderr.write(`registry ${packageKey(ecosystem, name)} status=${status}\n`);
  }

  for (const { ecosystem, name, version } of versions.values()) {
    const pkg = registry.packages[packageKey(ecosystem, name)];
    if (!pkg?.exists) {
      pkg.versions[version] = false;
      continue;
    }
    const url = registryVersionUrl(ecosystem, name, version);
    const status = await headOrGet(url);
    pkg.versions[version] = status === 200;
    process.stderr.write(`registry ${versionKey(ecosystem, name, version)} status=${status}\n`);
  }

  const osv = {
    label: 'EVALUATION FIXTURES — OSV.dev query snapshot',
    captured_at: capturedAt,
    source: 'https://api.osv.dev/v1/query',
    queries: {},
  };

  for (const { ecosystem, name, version } of versions.values()) {
    const pkg = registry.packages[packageKey(ecosystem, name)];
    if (!pkg?.exists || pkg.versions[version] === false) continue;
    const result = await osvQuery(ecosystem, name, version);
    osv.queries[versionKey(ecosystem, name, version)] = result;
    process.stderr.write(`osv ${versionKey(ecosystem, name, version)} vulns=${result.vuln_ids.length}\n`);
  }

  const advisories = {
    label: 'EVALUATION FIXTURES — OSV advisory snapshot',
    captured_at: capturedAt,
    source: 'https://api.osv.dev/v1/vulns',
    records: {},
  };

  for (const id of [...advisoryIds].sort()) {
    advisories.records[id] = await loadAdvisory(id);
    process.stderr.write(`advisory ${id} fixed_packages=${Object.keys(advisories.records[id].fixed).length}\n`);
  }

  writeJson(path.join(FIXTURES, 'registry-snapshot.json'), registry);
  writeJson(path.join(FIXTURES, 'osv-snapshot.json'), osv);
  writeJson(path.join(FIXTURES, 'advisories.json'), advisories);
  process.stderr.write(`wrote snapshots at ${capturedAt}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
