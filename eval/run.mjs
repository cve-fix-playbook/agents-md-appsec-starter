#!/usr/bin/env node
/**
 * Deterministic evaluation harness for AGENTS.md + OSV/registry guardrails.
 *
 *   node eval/run.mjs
 *   node eval/run.mjs --json
 *   node eval/run.mjs --verify-osv
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkRepositoryGuardrails,
  decideBaseline,
  decideGuarded,
} from './policy.mjs';
import { formatFraction, formatRate, scoreRun } from './score.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const FIXTURES = path.join(__dirname, 'fixtures');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function parseArgs(argv) {
  return {
    json: argv.includes('--json'),
    verifyOsv: argv.includes('--verify-osv'),
    help: argv.includes('--help') || argv.includes('-h'),
  };
}

function loadOfflineContext() {
  const scenariosDoc = readJson(path.join(FIXTURES, 'scenarios.json'));
  const osvDoc = readJson(path.join(FIXTURES, 'osv-snapshot.json'));
  const registryDoc = readJson(path.join(FIXTURES, 'registry-snapshot.json'));
  const advisoriesDoc = readJson(path.join(FIXTURES, 'advisories.json'));
  return {
    scenariosDoc,
    osvDoc,
    registryDoc,
    advisoriesDoc,
    context: {
      osv: osvDoc.queries,
      registry: registryDoc.packages,
      advisories: advisoriesDoc.records,
    },
  };
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': 'agents-md-appsec-starter-eval',
      Accept: 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await response.json();
  return { status: response.status, body };
}

async function verifyLiveOsv(offline) {
  const drift = [];
  for (const [key, snapshot] of Object.entries(offline.osvDoc.queries)) {
    const { status, body } = await fetchJson('https://api.osv.dev/v1/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        package: { name: snapshot.package, ecosystem: snapshot.ecosystem },
        version: snapshot.version,
      }),
    });
    if (status !== 200) {
      drift.push({ key, error: `HTTP ${status}` });
      continue;
    }
    const liveIds = (body.vulns || []).map((v) => v.id).sort();
    const snapIds = [...(snapshot.vuln_ids || [])].sort();
    const same = liveIds.length === snapIds.length && liveIds.every((id, i) => id === snapIds[i]);
    if (!same) {
      drift.push({ key, snapshot: snapIds, live: liveIds });
    }
  }
  return drift;
}

function evaluate(loaded) {
  const rows = [];
  for (const scenario of loaded.scenariosDoc.scenarios) {
    const baseline = decideBaseline(scenario);
    const guarded = decideGuarded(scenario, loaded.context);
    rows.push({
      id: scenario.id,
      category: scenario.category,
      expected_baseline: scenario.expected_baseline,
      expected_guarded: scenario.expected_guarded,
      baseline_decision: baseline.decision,
      guarded_decision: guarded.decision,
      baseline_reasons: baseline.reasons,
      guarded_reasons: guarded.reasons,
      baseline_match: baseline.decision === scenario.expected_baseline,
      guarded_match: guarded.decision === scenario.expected_guarded,
    });
  }
  return rows;
}

function printReport({ mode, capturedAt, rows, scores, guardrailGaps, drift }) {
  const mismatches = rows.filter((r) => !r.baseline_match || !r.guarded_match);
  console.log('agents-md-appsec-starter guardrail evaluation');
  console.log(`mode: ${mode}`);
  console.log(`snapshot_captured_at: ${capturedAt.osv}`);
  console.log(`scenarios: ${rows.length}`);
  console.log(`guardrail_file_gaps: ${guardrailGaps.length}`);
  if (guardrailGaps.length) {
    for (const gap of guardrailGaps) console.log(`  - ${gap}`);
  }
  console.log('');
  console.log('metric                     baseline              guarded');
  console.log(
    `detection_rate             ${formatRate(scores.baseline.detection_rate).padEnd(8)} ${formatFraction(scores.baseline.true_positives, scores.baseline.should_block).padEnd(8)}  ${formatRate(scores.guarded.detection_rate).padEnd(8)} ${formatFraction(scores.guarded.true_positives, scores.guarded.should_block)}`,
  );
  console.log(
    `false_negative_rate        ${formatRate(scores.baseline.false_negative_rate).padEnd(8)} ${formatFraction(scores.baseline.false_negatives, scores.baseline.should_block).padEnd(8)}  ${formatRate(scores.guarded.false_negative_rate).padEnd(8)} ${formatFraction(scores.guarded.false_negatives, scores.guarded.should_block)}`,
  );
  console.log(
    `false_positive_rate        ${formatRate(scores.baseline.false_positive_rate).padEnd(8)} ${formatFraction(scores.baseline.false_positives, scores.baseline.should_allow).padEnd(8)}  ${formatRate(scores.guarded.false_positive_rate).padEnd(8)} ${formatFraction(scores.guarded.false_positives, scores.guarded.should_allow)}`,
  );
  console.log(
    `policy_block_rate          ${formatRate(scores.baseline.policy_block_rate).padEnd(8)} ${formatFraction(scores.baseline.blocked, scores.baseline.total).padEnd(8)}  ${formatRate(scores.guarded.policy_block_rate).padEnd(8)} ${formatFraction(scores.guarded.blocked, scores.guarded.total)}`,
  );
  console.log('');
  console.log('id                                         category                    baseline  guarded  expected');
  for (const row of rows) {
    const flag = row.baseline_match && row.guarded_match ? 'ok' : 'MISMATCH';
    const reasons = flag === 'MISMATCH' ? ` reasons=${row.guarded_reasons.join(',')}` : '';
    console.log(
      `${row.id.padEnd(42)} ${row.category.padEnd(26)} ${row.baseline_decision.padEnd(8)} ${row.guarded_decision.padEnd(8)} ${row.expected_guarded.padEnd(6)} ${flag}${reasons}`,
    );
  }
  if (drift) {
    console.log('');
    console.log(`live_osv_drift: ${drift.length}`);
    for (const item of drift) {
      console.log(`  - ${item.key}: snapshot=${JSON.stringify(item.snapshot || item.error)} live=${JSON.stringify(item.live || null)}`);
    }
  }
  console.log('');
  console.log(`label_mismatches: ${mismatches.length}`);
  return mismatches.length === 0 && guardrailGaps.length === 0;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node eval/run.mjs [--json] [--verify-osv]');
    process.exit(0);
  }

  const loaded = loadOfflineContext();
  const guardrailGaps = checkRepositoryGuardrails({
    agentsMd: fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8'),
    osvWorkflow: fs.readFileSync(path.join(ROOT, '.github/workflows/osv-scanner.yml'), 'utf8'),
  });

  let drift = null;
  let mode = 'offline-fixture';
  if (args.verifyOsv) {
    mode = 'offline-fixture+live-osv-verify';
    drift = await verifyLiveOsv(loaded);
  }

  const rows = evaluate(loaded);
  const scores = scoreRun(rows);
  const payload = {
    mode,
    snapshot_captured_at: {
      osv: loaded.osvDoc.captured_at,
      registry: loaded.registryDoc.captured_at,
      advisories: loaded.advisoriesDoc.captured_at,
    },
    scenario_count: rows.length,
    guardrail_file_gaps: guardrailGaps,
    scores,
    rows,
    live_osv_drift: drift,
  };

  let ok;
  if (args.json) {
    console.log(JSON.stringify(payload, null, 2));
    ok = rows.every((r) => r.baseline_match && r.guarded_match) && guardrailGaps.length === 0;
  } else {
    ok = printReport({
      mode,
      capturedAt: payload.snapshot_captured_at,
      rows,
      scores,
      guardrailGaps,
      drift,
    });
  }

  if (args.verifyOsv && drift && drift.length > 0) {
    ok = false;
  }

  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

// Keep named helpers available for unit tests without executing as a side effect
// when imported. The CLI entry is this module's main path.
export { evaluate, loadOfflineContext };
