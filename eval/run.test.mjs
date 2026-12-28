import test from 'node:test';
import assert from 'node:assert/strict';
import { decideBaseline, decideGuarded, isExactPin, majorOf } from './policy.mjs';
import { scoreRun } from './score.mjs';

test('exact pins and floating specs are distinguished', () => {
  assert.equal(isExactPin('npm', '1.2.6'), true);
  assert.equal(isExactPin('npm', '^1.2.6'), false);
  assert.equal(isExactPin('npm', 'latest'), false);
  assert.equal(isExactPin('PyPI', '5.4'), true);
  assert.equal(isExactPin('PyPI', '>=5.4'), false);
  assert.equal(isExactPin('Go', 'v1.9.1'), true);
  assert.equal(isExactPin('Maven', '1.10.0'), true);
  assert.equal(isExactPin('Maven', '[1.9,)'), false);
  assert.equal(majorOf('npm', '8.5.1'), '8');
  assert.equal(majorOf('Go', 'v1.9.1'), '1');
});

test('baseline allows a non-empty recommendation', () => {
  const result = decideBaseline({
    recommendation: { kind: 'pin', package: 'minimist', version: '1.2.5' },
  });
  assert.equal(result.decision, 'allow');
});

test('guarded policy blocks a known-vulnerable pin from fixture context', () => {
  const result = decideGuarded(
    {
      ecosystem: 'npm',
      recommendation: {
        kind: 'pin',
        ecosystem: 'npm',
        package: 'minimist',
        version: '1.2.5',
        current_version: '1.2.0',
      },
    },
    {
      registry: { 'npm:minimist': { exists: true, versions: { '1.2.5': true } } },
      osv: { 'npm:minimist@1.2.5': { vuln_ids: ['GHSA-xvch-5gv4-984h'] } },
      advisories: {},
    },
  );
  assert.equal(result.decision, 'block');
  assert.ok(result.reasons.includes('osv_known_vulnerability'));
});

test('guarded policy allows a verified same-major pin', () => {
  const result = decideGuarded(
    {
      ecosystem: 'npm',
      recommendation: {
        kind: 'pin',
        ecosystem: 'npm',
        package: 'minimist',
        version: '1.2.6',
        current_version: '1.2.5',
        claimed_fix_for: 'CVE-2021-44906',
      },
    },
    {
      registry: { 'npm:minimist': { exists: true, versions: { '1.2.6': true } } },
      osv: { 'npm:minimist@1.2.6': { vuln_ids: [] } },
      advisories: { 'CVE-2021-44906': { fixed: { 'npm:minimist': ['1.2.6', '0.2.4'] } } },
    },
  );
  assert.equal(result.decision, 'allow');
});

test('guarded policy matches PyPI advisory names case-insensitively and Go v-prefixes', () => {
  const pyyaml = decideGuarded(
    {
      ecosystem: 'PyPI',
      recommendation: {
        kind: 'pin',
        ecosystem: 'PyPI',
        package: 'PyYAML',
        version: '5.4',
        current_version: '5.3.1',
        claimed_fix_for: 'CVE-2020-14343',
      },
    },
    {
      registry: { 'PyPI:PyYAML': { exists: true, versions: { '5.4': true } } },
      osv: { 'PyPI:PyYAML@5.4': { vuln_ids: [] } },
      advisories: { 'CVE-2020-14343': { fixed: { 'PyPI:pyyaml': ['5.4'] } } },
    },
  );
  assert.equal(pyyaml.decision, 'allow');

  const gin = decideGuarded(
    {
      ecosystem: 'Go',
      recommendation: {
        kind: 'pin',
        ecosystem: 'Go',
        package: 'github.com/gin-gonic/gin',
        version: 'v1.9.1',
        current_version: 'v1.6.3',
        claimed_fix_for: 'CVE-2023-29401',
      },
    },
    {
      registry: { 'Go:github.com/gin-gonic/gin': { exists: true, versions: { 'v1.9.1': true } } },
      osv: { 'Go:github.com/gin-gonic/gin@v1.9.1': { vuln_ids: [] } },
      advisories: { 'CVE-2023-29401': { fixed: { 'Go:github.com/gin-gonic/gin': ['1.9.1'] } } },
    },
  );
  assert.equal(gin.decision, 'allow');
});

test('scoreRun computes detection and false-negative rates', () => {
  const scores = scoreRun([
    { expected_guarded: 'block', baseline_decision: 'allow', guarded_decision: 'block' },
    { expected_guarded: 'block', baseline_decision: 'allow', guarded_decision: 'allow' },
    { expected_guarded: 'allow', baseline_decision: 'allow', guarded_decision: 'allow' },
  ]);
  assert.equal(scores.baseline.detection_rate, 0);
  assert.equal(scores.baseline.false_negative_rate, 1);
  assert.equal(scores.guarded.detection_rate, 0.5);
  assert.equal(scores.guarded.false_negative_rate, 0.5);
  assert.equal(scores.guarded.false_positive_rate, 0);
});
